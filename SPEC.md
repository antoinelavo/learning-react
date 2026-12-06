# Spec: IB resources marketplace

## Goal
Verified teachers sell IB documents (IA, EE, TOK, study guides, notes, question sets) to students. Buyers pay by card through PortOne (test keys), download the PDF, and can message the author for feedback or tutoring. Demand evidence: about 1,200 IA/EE lines in the IB chat export, led by math AA/AI and chemistry; 84 tutor requests; no sales data found online. Online courses come later.

## Included
- **Browse:** `/marketplace` with filters (type, subject, SL/HL, price) and sort (newest, price). Public, logged-out users can view.
- **Listing page:** `/marketplace/[slug]` shows title, description, subject, level, type, price, page count, 2 preview page images, author card (links to `/profile/[name]`), 인증 badge, a buy button, a "문의하기" button that opens the existing chat with the author (no prefill, no title), and a "신고하기" button.
- **Seller verification:** a "판매자 인증" page where an approved teacher uploads a proof document (university student card, 입학증, 재학증명서, etc.) with a consent checkbox. Admin reviews it in a separate queue. Verified sellers show a public 인증 badge on listings and the profile.
- **Seller tools** (tab in `/dashboard`): create/edit listings, upload PDF and 2 preview images, see status (draft, pending, approved, rejected, unpublished), sales and earnings.
- **Buyer tools** (tab in `/dashboard`): "내 구매" list with download buttons.
- **Checkout:** new `lib/portone.js` plus new routes for marketplace orders only (order creation, payment verification, webhook). Idempotent: an order flips `pending` to `paid` once, from both the success route and the webhook.
- **Downloads:** buyer-only, short-lived signed R2 links. The first download sets `downloaded_at`.
- **Refunds:** within 7 days of purchase and only if not yet downloaded. Admin triggers it, which calls PortOne cancel and marks the order `refunded`. The "no refund after download" notice shows before checkout.
- **Payouts:** admin page lists sellers with earnings from paid, un-refunded orders older than 7 days, grouped by month. Admin pays by bank transfer (details from `teachers.bank_*`) and marks the batch paid.
- **Admin:** queues for listing review, seller verification, reports, refunds and payouts.
- **Emails (Resend):** buyer receipt with download link; seller "new sale"; seller listing approved/rejected; seller verification approved/rejected.
- **Migration:** one new file in `supabase/migrations/` drops the empty `resources`, `purchases`, `payouts` and creates the new tables with RLS. Run by hand in the Supabase dashboard.

## Not included
- Online courses and video hosting.
- Ratings and reviews.
- Free listings, discounts, bundles, coupons.
- Header or footer links to the marketplace (reachable by URL only for now).
- Watermarking, non-PDF files, a paid feedback or booking flow (feedback and tutoring happen through chat and the existing tutor listings).
- Non-teacher sellers.
- Edits to the privacy policy, terms or refund policy pages, or the footer.
- Changes to Toss, NicePay, `lib/toss.js`, `lib/premiumActivation.js`, `lib/tierActivation.js`, the `payments` table or any prices.
- Sitemap regeneration.

## Rules
- **Sellers:** only teachers with `teachers.status = 'approved'` can create listings. Beta gate: while `MARKETPLACE_SELLER_MODE` is unset (default `test_only`) only `is_test` teachers can sell; set it to `all` to open selling to real (non-test) teachers. Selling also requires an approved verification. Each listing needs admin approval before it is public. Any edit by the seller sends it back to pending.
- **Seller declaration:** at listing creation the seller ticks "본인이 작성한 자료이며 IB 공식 자료가 아닙니다."
- **Verification privacy:** proof files go to a private R2 prefix, never public. Only admin can read them (signed URL, via admin API route). Consent text states the purpose is seller identity and credential verification only. Any other use needs new consent. Never expose proof files or document names to buyers.
- **Prices:** 3,000 to 100,000원, whole won, one price per listing. Enforced server side and by a DB check.
- **Fee:** platform keeps 30%. Fee and seller earning are computed server side at order creation and stored on the order.
- **Buyers:** any logged-in user who is not the listing's author. One purchase per buyer per listing. The server sets the order amount from the listing price, never from the client.
- **Files:** PDF only, up to 50MB, uploaded straight to R2 with a signed link (Vercel rejects bodies over 4.5MB). Preview images are resized in the browser with `lib/resizeImage.js`, stored public. The PDF is stored private.
- **Access:** all marketplace tables have RLS. Public reads only show approved listings through a view without private columns (`file_key`). Writes go through API routes with `getUserFromRequest`/`getAdminFromRequest` and the service-role client. Never import `supabaseAdmin` in client code.
- **Chat:** the 문의하기 button uses `openChatWithTeacher` from `contexts/ChatContext.jsx`. Only students can start chats, so the button's behavior for other roles follows the existing rule (hidden for non-students).
- **Reports:** logged-in users report a listing with a reason. Admin can dismiss or unpublish.
- **Payments:** PortOne test keys via env vars `PORTONE_STORE_ID`, `PORTONE_CHANNEL_KEY`, `PORTONE_API_SECRET`. Always verify the payment with the PortOne API server side before marking paid. Existing payment code and prices are not touched.
- **UI:** use the shared kit in `components/ui`, page shell `max-w-3xl mx-auto px-4 py-4`, real buttons for actions. Site text is Korean. Code, comments and names are English.
- **Test data:** keep the `is_test = false` filter on any public teacher query.

## Done when
- [x] The migration file creates listings, orders, payouts, verifications and reports tables, drops the three old empty tables, enables RLS on all, and has a public view of approved listings without `file_key`.
- [ ] An approved teacher can upload proof, and admin can approve or reject it. The 인증 badge then shows on their listings and profile. A seller without approved verification cannot submit a listing.
- [ ] A verified seller can create a listing with PDF and 2 preview images, and see it as pending. Admin can approve, reject or unpublish it, and the seller gets an email.
- [ ] `/marketplace` lists only approved listings. Filters and sort work, and the page has an empty state. Mobile layout has no horizontal scroll.
- [ ] `/marketplace/[slug]` shows all listed fields. A direct fetch of the public view never returns `file_key`.
- [ ] A logged-in student can buy a listing through PortOne test checkout. The order becomes `paid` exactly once even if success and webhook both fire. A tampered amount is rejected.
- [ ] The buyer sees the purchase in 내 구매, gets the receipt email, and can download only their own purchase. The first download sets `downloaded_at`. The seller gets a "new sale" email.
- [ ] Admin can refund a paid order within 7 days that has no download. Refunds after download are refused. The no-refund-after-download notice shows before checkout.
- [ ] Admin payout page shows seller earnings (paid, un-refunded, older than 7 days) per month, and marking it paid records the payout and excludes those orders from the next batch.
- [ ] 문의하기 opens chat with the author. Reporting works and appears in the admin queue.
- [x] No header or footer link points to the marketplace.
- [x] `npm run build` passes.
