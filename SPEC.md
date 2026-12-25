# Spec: Live payments with sales and drop-off data

## Goal
Take real money safely for 플러스 and premium (card and instant bank transfer), and record every purchase and payment step so sales and drop-off can be analysed.

## Included

### Safe payments
- The server creates every order and sets the price from one price list (`lib/prices.js`). The browser only says what is being bought.
- Methods: card (`CARD`), instant transfer (`TRANSFER`), manual bank deposit. One setting, `PAYMENT_METHODS`, chooses which show (default `card,manual_bank`).
- A database function marks an order paid and turns the product on in one step.
- `PAYMENT_MODE` (`test` default, `live`). In `test`, card and transfer show only to test teachers. In `live`, a test-channel payment unlocks nothing for real teachers.
- The real phone number field returns (`USE_PLACEHOLDER_PHONE = false`) and the "test" button wording is removed.

### One record
- `orders`: one row per purchase attempt, any product, any method.
- `payment_events`: add-only history (pricing viewed, pay clicked, order created, window closed or failed with reason, paid, turned on, refunded).
- Marketplace orders are copied into `orders` by a database trigger. Marketplace code keeps its own table.
- Old records in `payments`, `payment_request` and `successful_payments` are copied into `orders`. The old tables stay as backup and are no longer written.

### Admin page `/admin/sales`
- Sales by month, product, method and subject, and repeat buyers.
- Drop-off by step, with failure reasons.
- Order list: confirm manual deposits (sends the existing upgrade email) and refund.
- The refund button returns the money through PortOne, removes access, and shows whether the request fits the terms.
- Replaces `/admin/payments` and `/admin/plus-payments`. Open deposit requests for both products show under 처리 필요 on `/admin`.

### Other
- Refunds made on PortOne's website are detected and remove access.
- Marketplace buying is refused unless `MARKETPLACE_CHECKOUT=on` (default off).
- Delete the unused NicePay code.
- Update `CLAUDE.md`.

## Not included
- Virtual accounts.
- Marketplace launch, including its failing purchase and email problems.
- New receipt emails for card or transfer purchases (none are sent today).
- Changes to prices or legal pages.
- Tracking outside the payment steps.

## Rules

### Prices and refunds
- 플러스 ₩9,000. Premium per month: 1 subject ₩5,000, 2 ₩10,000, 3 ₩12,000, 4 or more ₩4,000 each. 1 to 12 months, at most ₩60,000 per payment, 5 spots per subject, only the teacher's own subjects. Same as today.
- Terms check: 플러스 is within 7 days and fewer than 3 contacts viewed since payment. Premium is within 7 days. The admin can still refund outside this after a warning.
- A full refund removes only what that order gave (플러스 stays if another paid order covers it). A partial refund is recorded and access stays.
- If the premium spot is gone after payment, refund automatically (as today).

### Data
- No IP address, phone number or card details are stored.
- Teachers can read their own orders. Only admins can read history and all orders.
- Test accounts are left out of the numbers.
- Unpaid orders count as drop-off after 1 day (card, transfer) or 7 days (manual deposit).
- Months are counted in Korea time.

### Site text and approvals
- Button wording: 카드 결제, 실시간 계좌이체, 무통장 입금.
- Marketplace refusal message: 자료 마켓 결제는 준비 중입니다.
- This changes payment code and the database ("Ask before changing"). Approving this spec approves both.
- Claude writes the two migration files and never runs them.

## Go-live order (owner)
1. Run migration 1 in Supabase (new tables, functions, copy of old records).
2. Merge and deploy.
3. Run migration 2 (copies anything recorded in between, stops browser writes to the old tables).
4. In Vercel set the live `PORTONE_CHANNEL_KEY`, `PAYMENT_MODE=live` and `PAYMENT_METHODS`; register the live webhook (`/api/portone/webhook`) in PortOne; redeploy. Add `transfer` only after KG Inicis confirms it, then remove `manual_bank`.
5. Make one real ₩9,000 purchase and refund it.

## Done when

### Money
- [x] An amount sent by the browser is ignored; each order's amount matches the price list.
- [x] A test-channel payment by a real teacher unlocks nothing.
- [x] If turning the product on fails, nothing is half-saved and a retry turns it on.
- [x] The same payment reported twice turns the product on once.
- [x] A refund returns the money and removes only that order's access.

### Data
- [x] Each purchase step appears in the history, and history rows cannot be edited or deleted.
- [x] Copied old records match the old counts and sums.

### Site
- [x] `/admin/sales` shows the numbers and orders, returns nothing to non-admins and fits 375px.
- [x] Marketplace buying is refused by default.
- [x] `npm run build` passes.
