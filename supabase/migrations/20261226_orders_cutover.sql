-- Run by hand AFTER the code that uses `orders` is deployed
-- (20261225_orders.sql must have run first).
--
-- 1. Copies anything written to the old tables in between.
-- 2. Stops browsers writing to the old tables. They stay as a backup.

begin;

select public.copy_legacy_payments();

drop policy if exists payments_insert_own on public.payments;
drop policy if exists payment_request_insert_own on public.payment_request;

commit;
