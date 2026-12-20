# Marketplace to-do

Running list for the IB resources marketplace (spec: `SPEC.md`). Newest context first; tick items off as they ship.

## Open

- [ ] **Purchase fails to start.** Clicking 구매하기 shows "결제를 시작하지 못했습니다". The page now also prints the underlying error in parentheses; use it to find the cause (PortOne SDK, channel key, store ID, or payment method setup for the test channel). Then run one full test purchase: pay, download, check the order flips to `paid` once.
- [ ] **Emails don't send.** The verification-approval email never arrived for `testaccount@example.com` (the approval itself worked). Recheck and test all four marketplace emails (verification decision, listing decision, buyer receipt, seller sale). Check whether Resend rejects the fake `example.com` address, look for `marketplaceEmails: resend error` in the Vercel function logs, and confirm `RESEND_API_KEY` and `RESEND_FROM_EMAIL`. Test with a real inbox.
- [ ] **Show the assessment score on IA, EE and TOK listings.** Buyers and sellers should see the score the work received. Not needed for study guides, notes or question sets. Touches the upload form, listing card, listing page and admin review, plus a new column (migration, run by hand). Decide first: score format (IB 1 to 7 for IA; A to E for EE and TOK), whether it is shown on browse cards, and whether admin checks the score against a document.

## Before real teachers can sell

- [ ] Set `MARKETPLACE_SELLER_MODE=all` in Vercel and redeploy (the default `test_only` lets only `is_test` teachers sell).
- [ ] Switch PortOne from the test channel to a live channel (new `PORTONE_CHANNEL_KEY`) and register the webhook in live mode.
- [ ] Decide how buyers ask for a refund (the 내 구매 tab only says to ask the operators), and add the no-refund-after-download notice to the refund policy page.
- [ ] Add header and footer links to `/marketplace` once it is public.
- [ ] **Bring back the real phone number field.** While Inicis tests in test mode, every card checkout sends the placeholder `010-1234-5678` as the buyer's number. Set `USE_PLACEHOLDER_PHONE = false` in `lib/buyerContact.js` before taking real payments; the field (already built) then returns on the 플러스, 프리미엄 and marketplace checkouts.

## Payments (from the PortOne switch)

- [ ] **Premium listing price is set by the browser.** `payment_request.amount` is inserted by the teacher's browser and the server only checks PortOne's amount against that row, so a teacher can pay less than the real price. This was already true with Toss. Compute the price on the server (`/api/portone/...`) before launch. The 플러스 price is checked against 9000 and is fine.
- [ ] **PortOne webhook URL.** PortOne allows one URL per mode. Point it at `/api/portone/webhook` (handles marketplace, 플러스 and premium). The old `/api/marketplace/portone-webhook` still works but only handles marketplace orders.
