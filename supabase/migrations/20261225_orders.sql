-- Orders and payment history for live payments (SPEC.md).
-- Run by hand in the Supabase dashboard BEFORE deploying the code that uses it.
-- Then deploy, then run 20261226_orders_cutover.sql.
--
-- orders          one row per purchase attempt, any product and method
-- payment_events  add-only history of each payment step
--
-- Only the server (service role) writes. Teachers read their own orders;
-- admins read everything. The old tables (payments, payment_request,
-- successful_payments) are copied in and kept as a backup.

begin;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_id text not null unique,              -- also the PortOne paymentId
  product text not null check (product in ('plus', 'premium', 'marketplace')),
  method text not null check (method in ('card', 'transfer', 'manual_bank')),
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'failed', 'refunded')),
  amount integer not null check (amount >= 0),
  currency text not null default 'KRW',
  -- Plain ids (no foreign keys): the records outlive a deleted account.
  user_id uuid,
  teacher_id integer,
  buyer_name text,
  subjects text[],
  months integer,
  -- Test teacher or test-channel payment: left out of the sales numbers.
  is_test boolean not null default false,
  channel_type text,                          -- PortOne 'LIVE' | 'TEST'
  pg_tx_id text,
  receipt_url text,
  paid_at timestamptz,
  confirmed_by uuid,                          -- admin who confirmed a deposit
  refunded_amount integer not null default 0 check (refunded_amount >= 0),
  refunded_at timestamptz,
  refund_reason text,
  refunded_by uuid,
  source text not null default 'site'
    check (source in ('site', 'marketplace', 'legacy_payments', 'legacy_payment_request')),
  source_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, source_id)
);
create index orders_status_idx on public.orders (status, method, created_at desc);
create index orders_teacher_idx on public.orders (teacher_id, product, status);
create index orders_user_idx on public.orders (user_id, created_at desc);

create table public.payment_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  event text not null check (event in (
    'pricing_viewed', 'pay_clicked', 'order_created', 'checkout_failed',
    'paid', 'fulfilled', 'fulfil_failed', 'refunded', 'partial_refund'
  )),
  order_ref uuid,
  teacher_id integer,
  user_id uuid,
  product text,
  method text,
  amount integer,
  reason text check (char_length(reason) <= 300),
  is_test boolean not null default false
);
create index payment_events_time_idx on public.payment_events (created_at desc);
create index payment_events_user_idx on public.payment_events (user_id, created_at desc);
-- One-off steps are recorded once even if a payment is reported twice.
create unique index payment_events_once_idx on public.payment_events (order_ref, event)
  where event in ('order_created', 'paid', 'fulfilled', 'refunded');

alter table public.orders enable row level security;
revoke all on public.orders from anon, authenticated;
grant select on public.orders to authenticated;
create policy orders_select_own on public.orders
  for select to authenticated
  using (public.is_admin() or user_id = auth.uid());

alter table public.payment_events enable row level security;
revoke all on public.payment_events from anon, authenticated;
grant select on public.payment_events to authenticated;
create policy payment_events_select_admin on public.payment_events
  for select to authenticated using (public.is_admin());

-- The history can't be changed or removed, by the server either.
create or replace function public.forbid_payment_event_change()
returns trigger language plpgsql as $$
begin
  raise exception 'payment_events is add-only';
end;
$$;
create trigger payment_events_no_change
  before update or delete on public.payment_events
  for each row execute function public.forbid_payment_event_change();
create trigger payment_events_no_truncate
  before truncate on public.payment_events
  for each statement execute function public.forbid_payment_event_change();
revoke update, delete, truncate on public.payment_events from service_role;

-- Which order gave a premium period, so a refund removes only that one.
alter table public.teacher_premium add column if not exists order_ref uuid;

-- ---------------------------------------------------------------------------
-- History written by the database itself
-- ---------------------------------------------------------------------------

create or replace function public.log_order_event(p_order public.orders, p_event text, p_at timestamptz default now(), p_reason text default null)
returns void language sql security definer set search_path = public as $$
  insert into public.payment_events (created_at, event, order_ref, teacher_id, user_id, product, method, amount, reason, is_test)
  values (p_at, p_event, p_order.id, p_order.teacher_id, p_order.user_id, p_order.product, p_order.method,
          p_order.amount, left(p_reason, 300), p_order.is_test)
  on conflict (order_ref, event) where event in ('order_created', 'paid', 'fulfilled', 'refunded') do nothing;
$$;

create or replace function public.orders_after_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.source in ('site', 'marketplace') then
      perform public.log_order_event(new, 'order_created', new.created_at);
    end if;
    return new;
  end if;

  if new.status is distinct from old.status then
    if new.status = 'paid' then
      perform public.log_order_event(new, 'paid');
    elsif new.status = 'refunded' and new.source <> 'marketplace' then
      -- (A marketplace refund is marked before PortOne confirms it and can be
      -- undone, so lib/portoneActivation.js records those instead.)
      perform public.log_order_event(new, 'refunded', now(), new.refund_reason);
    end if;
  end if;
  return new;
end;
$$;
create trigger orders_after_change
  after insert or update on public.orders
  for each row execute function public.orders_after_change();

-- ---------------------------------------------------------------------------
-- Turn a paid order on. One transaction: the order is marked paid and the
-- product granted together, or neither happens. Safe to call twice.
-- Returns: fulfilled | already | not_found | not_payable | teacher_missing
--          | spots_unavailable
-- ---------------------------------------------------------------------------
create or replace function public.fulfil_order(
  p_order_id text,
  p_channel_type text default null,
  p_pg_tx_id text default null,
  p_receipt_url text default null,
  p_actor uuid default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
  v_subject text;
  v_taken integer;
  v_today date := (now() at time zone 'utc')::date;
begin
  select * into v_order from public.orders where order_id = p_order_id for update;
  if not found then return 'not_found'; end if;
  if v_order.status = 'paid' then return 'already'; end if;
  if v_order.status <> 'pending' or v_order.product = 'marketplace' then return 'not_payable'; end if;

  perform 1 from public.teachers where id = v_order.teacher_id;
  if not found then return 'teacher_missing'; end if;

  if v_order.product = 'plus' then
    update public.teachers set tier = 'premium' where id = v_order.teacher_id;
  else
    -- One buyer at a time, so two people can't both take the last spot.
    perform pg_advisory_xact_lock(hashtext('premium_spots'));
    foreach v_subject in array v_order.subjects loop
      select count(distinct tp.teacher_id) into v_taken
      from public.teacher_premium tp
      join public.teachers t on t.id = tp.teacher_id
      where tp.end_date > v_today
        and v_subject = any (tp.subject)
        and tp.teacher_id <> v_order.teacher_id
        and not t.is_test;
      if v_taken >= 5 then return 'spots_unavailable'; end if;
    end loop;

    insert into public.teacher_premium (teacher_id, start_date, end_date, subject, order_ref, payment_request_id)
    values (
      v_order.teacher_id,
      v_today,
      (v_today + make_interval(months => v_order.months))::date,
      v_order.subjects,
      v_order.id,
      case when v_order.source = 'legacy_payment_request' then v_order.source_id::integer end
    );
  end if;

  update public.orders set
    status = 'paid',
    paid_at = now(),
    channel_type = coalesce(p_channel_type, channel_type),
    pg_tx_id = coalesce(p_pg_tx_id, pg_tx_id),
    receipt_url = coalesce(p_receipt_url, receipt_url),
    is_test = is_test or coalesce(p_channel_type, 'LIVE') <> 'LIVE',
    confirmed_by = p_actor,
    updated_at = now()
  where id = v_order.id
  returning * into v_order;

  perform public.log_order_event(v_order, 'fulfilled');
  return 'fulfilled';
end;
$$;

-- ---------------------------------------------------------------------------
-- Record money given back. p_total is the total refunded so far for this
-- order, so reporting the same refund twice changes nothing. A full refund
-- removes what this order gave; a partial one leaves access in place.
-- Returns: refunded | partial | already | not_found
-- ---------------------------------------------------------------------------
create or replace function public.record_refund(
  p_order_id text,
  p_total integer,
  p_reason text default null,
  p_actor uuid default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
  v_was_on boolean;
begin
  select * into v_order from public.orders where order_id = p_order_id for update;
  if not found then return 'not_found'; end if;
  if v_order.status = 'refunded' or p_total <= v_order.refunded_amount then return 'already'; end if;
  v_was_on := v_order.status = 'paid';

  if p_total < v_order.amount then
    update public.orders set
      refunded_amount = p_total, refunded_at = now(), refund_reason = left(p_reason, 300),
      refunded_by = p_actor, updated_at = now()
    where id = v_order.id
    returning * into v_order;
    perform public.log_order_event(v_order, 'partial_refund', now(), p_reason);
    return 'partial';
  end if;

  update public.orders set
    status = 'refunded', refunded_amount = v_order.amount, refunded_at = now(),
    refund_reason = left(p_reason, 300), refunded_by = p_actor, updated_at = now()
  where id = v_order.id
  returning * into v_order;

  -- An order that never turned anything on has nothing to take away.
  if not v_was_on then return 'refunded'; end if;

  if v_order.product = 'premium' then
    delete from public.teacher_premium
    where order_ref = v_order.id
       or (v_order.source = 'legacy_payment_request' and payment_request_id = v_order.source_id::integer);
  elsif v_order.product = 'plus' then
    -- Another paid 플러스 order still backs the membership.
    if not exists (
      select 1 from public.orders
      where teacher_id = v_order.teacher_id and product = 'plus' and status = 'paid' and id <> v_order.id
    ) then
      update public.teachers set tier = 'free' where id = v_order.teacher_id;
    end if;
  end if;

  return 'refunded';
end;
$$;

-- ---------------------------------------------------------------------------
-- Marketplace orders keep their own table; each change is copied here.
-- ---------------------------------------------------------------------------
create or replace function public.copy_marketplace_order(m public.marketplace_orders)
returns void language sql security definer set search_path = public as $$
  insert into public.orders (
    order_id, product, method, status, amount, user_id, teacher_id, buyer_name, is_test,
    paid_at, refunded_amount, refunded_at, source, source_id, created_at
  )
  values (
    m.order_id, 'marketplace', 'card', m.status, m.price_krw, m.buyer_id, null,
    (select username from public.users where id = m.buyer_id),
    coalesce((select is_test from public.teachers where id = m.seller_teacher_id), false),
    m.paid_at, case when m.status = 'refunded' then m.price_krw else 0 end, m.refunded_at,
    'marketplace', m.id::text, m.created_at
  )
  on conflict (source, source_id) do update set
    status = excluded.status,
    paid_at = excluded.paid_at,
    refunded_amount = excluded.refunded_amount,
    refunded_at = excluded.refunded_at,
    updated_at = now();
$$;

create or replace function public.mirror_marketplace_order()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.copy_marketplace_order(new);
  return new;
exception when others then
  -- The copy must never break a marketplace purchase.
  raise warning 'mirror_marketplace_order failed for %: %', new.order_id, sqlerrm;
  return new;
end;
$$;
create trigger mirror_marketplace_order
  after insert or update on public.marketplace_orders
  for each row execute function public.mirror_marketplace_order();

-- ---------------------------------------------------------------------------
-- Copy the old payment records. Safe to run again (the cutover file does).
-- Every card payment before this change ran on a test channel, so old card
-- records are marked as tests. Unpaid ones are copied as 'failed': their
-- amount was set by the browser, so they must never be payable.
-- successful_payments needs no copy of its own: each row belongs to a
-- payment_request row, which says whether it is confirmed.
-- ---------------------------------------------------------------------------
create or replace function public.copy_legacy_payments()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.orders (
    order_id, product, method, status, amount, currency, user_id, teacher_id, buyer_name,
    is_test, paid_at, refunded_amount, source, source_id, created_at
  )
  select
    coalesce(p.order_id, 'legacy-pay-' || p.id),
    'plus',
    case when p.provider = 'bank_transfer' then 'manual_bank' else 'card' end,
    case when p.status = 'pending' and p.provider <> 'bank_transfer' then 'failed' else p.status end,
    p.amount,
    p.currency,
    u.id,
    p.teacher_id,
    t.name,
    coalesce(t.is_test, false) or p.provider <> 'bank_transfer',
    case when p.status in ('paid', 'refunded') then p.created_at end,
    case when p.status = 'refunded' then p.amount else 0 end,
    'legacy_payments',
    p.id::text,
    p.created_at
  from public.payments p
  left join public.teachers t on t.id = p.teacher_id
  left join public.users u on u.id::text = t.user_id
  on conflict (source, source_id) do update set
    status = excluded.status, paid_at = excluded.paid_at, updated_at = now()
  where orders.status in ('pending', 'failed') and excluded.status in ('paid', 'refunded');

  insert into public.orders (
    order_id, product, method, status, amount, user_id, teacher_id, buyer_name, subjects, months,
    is_test, paid_at, refunded_amount, refunded_at, source, source_id, created_at
  )
  select
    coalesce(r.order_id, 'legacy-req-' || r.id),
    'premium',
    case when r.order_id is null then 'manual_bank' else 'card' end,
    case
      when r.refunded_at is not null then 'refunded'
      when r.admin_confirmed then 'paid'
      when r.order_id is not null then 'failed'
      else 'pending'
    end,
    coalesce(r.amount, 0)::integer,
    u.id,
    r.teacher_id,
    coalesce(r.name, t.name),
    array(select jsonb_array_elements_text(coalesce(r.subjects, '[]'::jsonb))),
    r.duration_months,
    coalesce(t.is_test, false) or r.order_id is not null,
    case when r.admin_confirmed or r.refunded_at is not null then coalesce(r.confirmed_at, r.requested_at) end,
    case when r.refunded_at is not null then coalesce(r.amount, 0)::integer else 0 end,
    r.refunded_at,
    'legacy_payment_request',
    r.id::text,
    coalesce(r.requested_at, now())
  from public.payment_request r
  left join public.teachers t on t.id = r.teacher_id
  left join public.users u on u.id::text = t.user_id
  on conflict (source, source_id) do update set
    status = excluded.status, paid_at = excluded.paid_at, updated_at = now()
  where orders.status in ('pending', 'failed') and excluded.status in ('paid', 'refunded');

  update public.teacher_premium tp set order_ref = o.id
  from public.orders o
  where tp.order_ref is null
    and o.source = 'legacy_payment_request'
    and o.source_id = tp.payment_request_id::text;
end;
$$;

-- Server only. Supabase grants new functions to anon and authenticated by
-- default, so take that away explicitly.
revoke all on function public.log_order_event(public.orders, text, timestamptz, text) from public, anon, authenticated;
revoke all on function public.orders_after_change() from public, anon, authenticated;
revoke all on function public.forbid_payment_event_change() from public, anon, authenticated;
revoke all on function public.fulfil_order(text, text, text, text, uuid) from public, anon, authenticated;
revoke all on function public.record_refund(text, integer, text, uuid) from public, anon, authenticated;
revoke all on function public.copy_marketplace_order(public.marketplace_orders) from public, anon, authenticated;
revoke all on function public.mirror_marketplace_order() from public, anon, authenticated;
revoke all on function public.copy_legacy_payments() from public, anon, authenticated;
grant execute on function public.fulfil_order(text, text, text, text, uuid) to service_role;
grant execute on function public.record_refund(text, integer, text, uuid) to service_role;

select public.copy_legacy_payments();
select public.copy_marketplace_order(m) from public.marketplace_orders m;

commit;
