# Spec: 합격 스토리 listing type for the marketplace

## Goal
Verified teachers sell their own detailed admissions story (합격 스토리) as text to students and parents. It is a second listing type in the existing marketplace (`/marketplace`), next to the PDF resources. It is the launch type: it matches the admissions-information visitors and has no IB copyright risk. The earlier SPEC (IB resources marketplace) is in git history; its checkout, verification, refund and payout flows are reused unchanged.

## Included
- New `doc_type` value `story` (label "합격 스토리").
- **Story fields (public, all required):** 대학 (free text), 전공 (free text), 과정 (dropdown: IB / SAT / IB+SAT), 점수 (free text, e.g. "IB 43"), 입학년도 (number), plus title, price and a 소개 teaser (up to 300 characters, stored in `description`).
- **Story body (locked until purchase):** plain text with line breaks, 500 to 10,000 characters, written in a form on the site.
- **Seller form:** `ListingForm` gets a type switch. For `story` it shows the fields above and the body textarea, and hides subject, level, PDF upload and preview images.
- **Browse:** `/marketplace` filters add 과정 and 대학 for stories. Story cards show 대학 · 전공, 과정, 점수, 입학년도 and the teaser.
- **Listing page:** shows the same fields, the teaser, the notice "점수와 경력은 판매자가 직접 입력한 정보입니다.", the author card and 인증 badge, buy, 문의하기 and 신고하기. The full body is not on this page.
- **Reading:** the buyer opens the full story from 내 구매. The first open sets `downloaded_at`.
- **Admin review:** the listing queue shows the full story body to admin before approval.
- **Report reasons:** add `false_info` ("허위 정보") to the existing reasons.
- **Emails:** the buyer receipt for a story links to 내 구매 instead of a download link. The other three emails are unchanged.
- **Migration:** one new file in `supabase/migrations/`, run by hand in the Supabase dashboard.

## Not included
- Founding-seller reward (0% commission, free Plus), a fee change, a school-email verification route, and a proof-file retention rule.
- The optional public redacted-document display.
- Watermarking, bundles, ratings, search, a 전형 field, and an auto-generated preview from the body.
- Stories with images or file attachments. Edits to legal pages or the footer. Header or footer links to the marketplace. Sitemap changes. Payment code and prices.

## Rules
- **Permissions:** same as resources. The seller must be an approved teacher with an approved verification, and the `MARKETPLACE_SELLER_MODE` gate applies. Admin approval is required before a story is public. Any edit by the seller sends it back to pending.
- **Seller declaration (required checkbox):** "본인의 실제 경험을 직접 작성했으며, 사실과 다르지 않음을 확인합니다. 실명·학교명 등 타인을 특정할 수 있는 정보는 포함하지 않았습니다."
- **Prices and fee:** ₩3,000 to ₩100,000 whole won, 30% platform fee, set server side at order creation (unchanged).
- **Data and RLS:**
  - The migration extends the `doc_type` check with `story`.
  - It makes `subject`, `page_count`, `file_key` and `file_size_bytes` nullable, with a check that PDF types still require them and `story` requires the story fields and body.
  - New columns: `story_university`, `story_major`, `story_curriculum`, `story_score`, `story_year`, `story_body`. The teaser reuses `description` (max 300 characters for stories), so there is no `teaser` column.
  - `story_body` is private. `marketplace_listings_public` exposes the story fields, never `story_body` or `file_key`.
  - Writes go through API routes with `getUserFromRequest` / `getAdminFromRequest`.
- **Reading access:** a new route returns `story_body` only to the buyer of a `paid` order. It sets `downloaded_at` on first open. The seller can read their own body for editing and admin can read any body. Nobody else can.
- **Edits:** a story with any paid or refunded order cannot be edited (the buyer paid for the reviewed text). The seller unpublishes it and lists a new one. Type cannot be switched between story and PDF.
- **Refunds:** the existing 7-day rule, allowed only while `downloaded_at` is empty. The pre-checkout notice for stories reads "열람 후 환불 불가". The refund policy page is not edited.
- **Buyers and orders:** unchanged. One purchase per buyer per listing, and the author cannot buy their own listing. Order and payment code in `lib/marketplaceOrders.js` and `lib/portone*.js` are not changed beyond handling a listing with no file.
- **Privacy:** no real names in stories (declaration plus admin check). Scores are self-reported, and the listing page says so.
- **UI:** shared kit in `components/ui`, page shell `max-w-3xl mx-auto px-4 py-4`, real buttons for actions. Site text is Korean. Code, comments and names are English.
- **Test data:** keep the `is_test = false` filter on any public teacher query.
- **Ask before changing:** this adds a migration (database area). It is a new file, not run by me.

## Done when
- [x] The migration file adds the `story` type, the new columns and the checks, rebuilds the public view without `story_body` or `file_key`, and keeps RLS enabled on all marketplace tables.
- [ ] A verified seller can create a story listing with all required fields, the body and the declaration. It shows as pending, and admin sees the full body in the review queue. Missing fields or a body under 500 characters are rejected server side.
- [ ] `/marketplace` lists approved stories with the 과정 and 대학 filters and an empty state. Resource listings still work. There is no horizontal scroll on mobile.
- [ ] `/marketplace/[slug]` for a story shows the fields, teaser and notice, and no body. A direct fetch of the public view never returns `story_body` or `file_key`.
- [ ] A logged-in student can buy a story through PortOne test checkout. The order becomes `paid` exactly once. A tampered amount is rejected.
- [ ] The buyer opens the full story from 내 구매. Another user, or the buyer of a different listing, gets 403. The first open sets `downloaded_at`.
- [ ] Admin can refund a paid, unopened story order within 7 days. A refund after opening is refused. The "열람 후 환불 불가" notice shows before checkout.
- [ ] Reporting a story with "허위 정보" appears in the admin queue.
- [x] `npm run build` passes.
