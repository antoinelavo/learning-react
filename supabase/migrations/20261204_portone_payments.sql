-- PortOne migration: the 플러스 `payments` table stored Toss-specific ids.
-- Rename them to provider-neutral names; new rows use provider 'portone'.
-- Existing rows keep provider 'toss' / 'bank_transfer' as history.
--
-- ORDER MATTERS: run this immediately before deploying the PortOne code.
-- The new code reads/writes order_id and provider_payment_id; the old code
-- uses toss_order_id and toss_payment_key.
--
-- Postgres updates the payments_insert_own policy (which mentions
-- toss_payment_key) automatically when the column is renamed.
--
-- payment_request.order_id and successful_payments.payment_id are already
-- provider-neutral and need no change.
--
-- Safe to run twice. Run by hand in the Supabase dashboard.

do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'payments' and column_name = 'toss_order_id') then
    alter table public.payments rename column toss_order_id to order_id;
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'payments' and column_name = 'toss_payment_key') then
    alter table public.payments rename column toss_payment_key to provider_payment_id;
  end if;
end $$;

alter table public.payments alter column provider set default 'portone';
