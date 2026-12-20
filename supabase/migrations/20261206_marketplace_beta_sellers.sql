-- Marketplace beta: let test teachers appear as verified sellers.
--
-- Selling is gated in code (MARKETPLACE_SELLER_MODE, default test_only), so
-- during the beta only is_test teachers can list documents. The public views
-- therefore must not hide test sellers any more. Real teachers cannot list
-- until the mode is set to 'all', and test accounts cannot list after that.
create or replace view public.verified_sellers_public as
select v.teacher_id
from public.seller_verifications v
join public.teachers t on t.id = v.teacher_id
where v.status = 'approved'
  and t.status = 'approved';
