-- IB resources marketplace.
--
-- Run by hand in the Supabase dashboard (SQL editor). See SPEC.md.
--
-- Replaces the old, never-used `resources`, `purchases` and `payouts` tables
-- (they came from open PRs and have a different design). The block below
-- refuses to run if any of them holds rows, so nothing real can be lost.
--
-- Access model: every base table has RLS enabled and NO policies, and no
-- grants for anon/authenticated. All reads and writes go through API routes
-- that verify the caller and use the service-role client. Public pages read
-- only the two views at the bottom, which never include file_key or proof_key.

do $$
begin
  if to_regclass('public.purchases') is not null
     and exists (select 1 from public.purchases) then
    raise exception 'public.purchases is not empty; aborting';
  end if;
  if to_regclass('public.payouts') is not null
     and exists (select 1 from public.payouts) then
    raise exception 'public.payouts is not empty; aborting';
  end if;
  if to_regclass('public.resources') is not null
     and exists (select 1 from public.resources) then
    raise exception 'public.resources is not empty; aborting';
  end if;
end $$;

drop table if exists public.purchases;
drop table if exists public.payouts;
drop table if exists public.resources;

-- ---------------------------------------------------------------------------
-- Seller verification (proof of enrolment / admission)
-- ---------------------------------------------------------------------------
create table public.seller_verifications (
  id uuid primary key default gen_random_uuid(),
  teacher_id integer not null unique references public.teachers(id) on delete cascade,
  proof_key text not null,                       -- private R2 object key
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  reject_reason text,
  consented_at timestamptz not null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Listings
-- ---------------------------------------------------------------------------
create table public.marketplace_listings (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  seller_teacher_id integer not null references public.teachers(id),
  title text not null check (char_length(btrim(title)) between 1 and 100),
  description text not null check (char_length(btrim(description)) between 1 and 3000),
  doc_type text not null
    check (doc_type in ('ia', 'ee', 'tok', 'guide', 'notes', 'questions')),
  subject text not null,
  level text check (level in ('SL', 'HL')),      -- null = not level-specific
  price_krw integer not null check (price_krw between 3000 and 100000),
  page_count integer not null check (page_count between 1 and 2000),
  file_key text not null,                        -- private R2 object key (PDF)
  file_size_bytes integer not null check (file_size_bytes > 0),
  preview_urls text[] not null default '{}'
    check (cardinality(preview_urls) <= 2),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'unpublished')),
  reject_reason text,
  declaration_accepted_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approved_at timestamptz
);
create index marketplace_listings_status_idx on public.marketplace_listings (status, created_at desc);
create index marketplace_listings_seller_idx on public.marketplace_listings (seller_teacher_id);

-- ---------------------------------------------------------------------------
-- Payouts (one row per seller per month, written by admin when paid)
-- ---------------------------------------------------------------------------
create table public.marketplace_payouts (
  id uuid primary key default gen_random_uuid(),
  teacher_id integer not null references public.teachers(id),
  period_month date not null,                    -- first day of the sales month (KST)
  total_sales_krw integer not null,
  platform_fee_krw integer not null,
  seller_earning_krw integer not null,
  note text,
  paid_at timestamptz not null default now(),
  paid_by uuid references auth.users(id)
);
-- Not unique: late-month sales only become payable (7 days after payment)
-- in the next month, so one seller can have two payouts for the same month.
create index marketplace_payouts_teacher_idx on public.marketplace_payouts (teacher_id, period_month);

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------
create table public.marketplace_orders (
  id uuid primary key default gen_random_uuid(),
  order_id text not null unique,                 -- also the PortOne paymentId
  listing_id uuid not null references public.marketplace_listings(id),
  buyer_id uuid not null references public.users(id),
  seller_teacher_id integer not null references public.teachers(id),
  price_krw integer not null check (price_krw > 0),
  platform_fee_krw integer not null check (platform_fee_krw >= 0),
  seller_earning_krw integer not null check (seller_earning_krw >= 0),
  portone_payment_id text unique,
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'failed', 'refunded')),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  downloaded_at timestamptz,
  refunded_at timestamptz,
  payout_id uuid references public.marketplace_payouts(id),
  check (platform_fee_krw + seller_earning_krw = price_krw)
);
create index marketplace_orders_buyer_idx on public.marketplace_orders (buyer_id, created_at desc);
create index marketplace_orders_seller_idx on public.marketplace_orders (seller_teacher_id, status, paid_at);
-- One purchase per buyer per listing (a refunded one can be bought again).
create unique index marketplace_orders_one_paid_idx
  on public.marketplace_orders (listing_id, buyer_id) where status = 'paid';

-- ---------------------------------------------------------------------------
-- Reports
-- ---------------------------------------------------------------------------
create table public.marketplace_reports (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason text not null
    check (reason in ('copyright', 'ib_material', 'low_quality', 'other')),
  detail text check (detail is null or char_length(detail) <= 1000),
  status text not null default 'pending'
    check (status in ('pending', 'resolved', 'dismissed')),
  resolved_by uuid references auth.users(id),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (listing_id, reporter_id)
);

alter table public.seller_verifications enable row level security;
alter table public.marketplace_listings enable row level security;
alter table public.marketplace_payouts enable row level security;
alter table public.marketplace_orders enable row level security;
alter table public.marketplace_reports enable row level security;

revoke all on public.seller_verifications from anon, authenticated;
revoke all on public.marketplace_listings from anon, authenticated;
revoke all on public.marketplace_payouts from anon, authenticated;
revoke all on public.marketplace_orders from anon, authenticated;
revoke all on public.marketplace_reports from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Public views (run with the owner's rights, so they bypass the table RLS on
-- purpose; they expose approved listings only and no private columns).
-- ---------------------------------------------------------------------------

-- Teachers with an approved verification: drives the public 인증 badge.
create or replace view public.verified_sellers_public as
select v.teacher_id
from public.seller_verifications v
join public.teachers t on t.id = v.teacher_id
where v.status = 'approved'
  and t.status = 'approved'
  and t.is_test = false;

create or replace view public.marketplace_listings_public as
select
  l.id,
  l.slug,
  l.title,
  l.description,
  l.doc_type,
  l.subject,
  l.level,
  l.price_krw,
  l.page_count,
  l.preview_urls,
  l.created_at,
  l.seller_teacher_id,
  t.name as seller_name,
  t.profile_picture as seller_picture,
  t.user_id as seller_user_id
from public.marketplace_listings l
join public.teachers t on t.id = l.seller_teacher_id
join public.verified_sellers_public vs on vs.teacher_id = l.seller_teacher_id
where l.status = 'approved';

-- Supabase's default privileges also grant writes on new objects: strip them
-- first so the views are select-only.
revoke all on public.verified_sellers_public from anon, authenticated;
revoke all on public.marketplace_listings_public from anon, authenticated;
grant select on public.verified_sellers_public to anon, authenticated;
grant select on public.marketplace_listings_public to anon, authenticated;
