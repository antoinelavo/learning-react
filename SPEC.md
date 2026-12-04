# Spec: PortOne payments (KG이니시스) replace Toss and NicePay

## Goal
Take all card and bank-transfer payments through PortOne V2 using the existing KG이니시스 channel. Remove Toss Payments and NicePay completely.

## Included
- `lib/portone.js`: server helpers. `getPayment(paymentId)` calls `GET https://api.portone.io/payments/{id}` with `Authorization: PortOne <PORTONE_API_SECRET>`. Also a webhook signature verifier and a `cancelPayment` helper for future refund tooling.
- Browser SDK loaded with `next/script` (`https://cdn.portone.io/v2/browser-sdk.js`) in place of the Toss script.
- `components/PremiumListingOffer.js` and `components/TierUpgradeOffer.js` call `PortOne.requestPayment` with `payMethod` `CARD` or `TRANSFER` (instant bank transfer), `currency: 'KRW'`, a `redirectUrl` (needed on mobile), and the pending-row order id as `paymentId`.
- `app/api/portone/return/route.js` (GET). After the payment window closes, the desktop success path and the mobile redirect both land here with `paymentId`. It fetches the payment from PortOne, checks `status === 'PAID'` and that the amount matches the stored pending row, then runs the shared activation and redirects to `/dashboard?payment=success` or `?payment=failed&reason=...`.
- `app/api/portone/webhook/route.js` (POST). Verifies the webhook signature, re-fetches the payment from PortOne (never trusts the body), then runs the same activation. It is the backstop if the browser never returns.
- Migration `supabase/migrations/<date>_portone_payments.sql`, run by hand:
  - `payments`: rename `toss_order_id` to `order_id` and `toss_payment_key` to `provider_payment_id`; change the `provider` default to `'portone'`.
  - `payment_request`: rename its Toss/NicePay order columns the same way, and drop the NicePay-only column if nothing else uses it.
  - Existing rows keep their old `provider` value as history.
- `lib/premiumActivation.js` and `lib/tierActivation.js` updated to the renamed columns. Both keep the `pending` to `paid` guard so they are idempotent.
- `lib/premiumActivation.js` and `lib/tierActivation.js` keep their `db` argument; admin bank-transfer confirm flows are untouched apart from column renames.
- Deleted: `lib/toss.js`, `lib/nicepay.js`, `app/api/toss/*`, `app/api/nicepay/*`, the Toss script tag in `app/dashboard/page.jsx`, the `MAX_SINGLE_PAYMENT` (₩60,000) cap, and Toss/NicePay comments and mentions elsewhere.
- `CLAUDE.md` updated: Stack line, the payments-idempotency bullet (new routes and files), the "Ask before changing" list, and the NicePay legacy note. `content/security/audit-routine-prompt.md` and `content/seo/audit-routine-prompt.md` updated if they mention Toss or NicePay.
- New env vars, documented in `CLAUDE.md`: `NEXT_PUBLIC_PORTONE_STORE_ID`, `NEXT_PUBLIC_PORTONE_CHANNEL_KEY`, `PORTONE_API_SECRET`, `PORTONE_WEBHOOK_SECRET`. Removed: `TOSS_*` and `NICEPAY_*`.

## Not included
- Virtual account (가상계좌), easy-pay wallets, or subscriptions and billing keys.
- Refund or cancel UI. Only the helper function.
- Price changes: 프리미엄 stays ₩5,000 per subject and 플러스 stays ₩9,000.
- Changes to the manual bank-transfer flow that admins confirm by hand.
- Legal pages and the footer's business info.
- Running the migration, or setting env vars in Vercel and PortOne. The user does both by hand.

## Rules
- Touches "Ask before changing" areas: payment code, a DB migration, and `CLAUDE.md`. The user approved all three in this request. The migration is only written as a file.
- Amount is always checked server-side against the stored pending row and the fixed price. Never trust the client or the webhook body.
- The `pending` to `paid` update is the only activation guard and must stay a single conditional update. The return route and the webhook can both run for the same payment.
- Only a payment with PortOne status `PAID` activates anything.
- The return route builds redirects from the request origin, not `NEXT_PUBLIC_SITE_URL`.
- Site text stays Korean. Code, comments and names are English.
- Secrets are only read from env vars on the server. `PORTONE_API_SECRET` and `PORTONE_WEBHOOK_SECRET` are never exposed to client code.

## Done when
- [x] No references to `toss`, `nicepay` (any case) remain in `app/`, `lib/`, `components/`, `CLAUDE.md` or the audit prompt files. Old migration files and old audit reports are exempt.
- [x] `lib/toss.js`, `lib/nicepay.js`, `app/api/toss/` and `app/api/nicepay/` are gone.
- [x] Both offers open the PortOne window with card or instant bank transfer, using the new env vars.
- [x] `/api/portone/return` and `/api/portone/webhook` exist, verify with PortOne, check the amount, and call the shared activation functions.
- [x] A migration file with the renames exists, and the activation code uses the new column names.
- [x] The `MAX_SINGLE_PAYMENT` cap is removed.
- [x] `CLAUDE.md` describes the PortOne flow and env vars.
- [x] `npm run build` passes.
