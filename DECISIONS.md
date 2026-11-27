# Decisions and assumptions

The brief says: where it is silent, make a reasonable decision, document it and defend it. These are mine.

## Product model
- **One parameter-driven product per division.** A product stores size limits (or preset sizes), materials with
  a rate per cm², a base unit cost, a minimum unit price, a setup fee and discount tiers. Six rows replace what
  would otherwise be hundreds of SKUs. A seventh division is two inserts (division + product) and needs no code.
- **Two size modes.** `range` (labels, bibs, boards, signs: any size within limits) and `presets` (stamps and
  trophy plates come in fixed mounts). Orientation swaps width and height rather than being a separate SKU.
- **Templates are stored as fractions of the print area**, so one template works at any size the customer types.

## Pricing
- Unit price = max(minimum, base + area × material rate). The volume tier is the highest tier at or below the
  quantity. Setup is charged once per order line. All money is integer pence.
- **The same `quote()` function runs in the browser (live price) and on the server (checkout).** The server
  ignores any price the browser sends.
- "VAT-inclusive totals at a glance": prices are shown inc. VAT; the VAT rate and currency are environment
  variables (default 20%, GBP, matching the Xero reference).
- The calculator nudges toward the next tier ("order 250 and each drops to £x") because that is how volume
  discounts are usually sold.

## Designer and print-area rule
- The constraint is enforced in geometry, not just visually: every move, resize, rotate and size change runs
  `clampToArea`, which accounts for rotation. **The server runs it again** at checkout and on every proof, so
  unprintable artwork cannot be created even by a modified client.
- Text fitting order: tighten tracking toward the minimum, then shrink toward the minimum size, then flag an
  overflow. The designer warns per CSV row; the engine writes a `_MergeReport.csv` if any row still overflows.
- Text elements are single-line. That covers labels, bibs, plates and signs; multi-line is a later addition.
- Six embedded fonts are used by both the browser and the server so the canvas and the print file match.

## Upload path
- PNG, JPG and SVG uploads become an editable image element, so they go through the same proof and print engine.
- PDF and AI files are preflighted in the browser (page count, page size against the ordered size with and
  without bleed). The proof is a preflight card, and the **original file is passed to production untouched**,
  because re-rendering a customer's PDF risks changing it.
- Files upload straight from the browser to the customer's own Storage folder (RLS-restricted), avoiding
  serverless request-size limits.

## Proofs and approval
- Proof v1 is created automatically when payment lands. Each proof freezes a **snapshot** of the design; the
  approved snapshot, not the editable design, is what the print engine renders. That guarantees "what is
  approved matches what is printed".
- Proof previews are rendered on the server from the same renderer, never screenshotted in the browser.
- Only the latest pending proof can be approved; approval is a conditional update so a double tap cannot
  approve twice. Older pending proofs become `superseded`, and every action is logged in `proof_events`.
- A change request requires a note, so the revision has a brief.

## Payment before proof
- Customers pay at checkout, then approve. This is how most web-to-print shops work and it matches the brief's
  "instant price, no quote forms". The `quote` stage holds unpaid orders; customers can resume payment.
- Without Stripe keys a demo checkout marks orders paid, so assessors can test every flow.

## CSV variable data
- For CSV jobs the quantity is the number of rows (one bib per row) and is locked in the designer.
- CSV headers are matched case-insensitively to placeholder names. Missing columns, empty files and row counts
  outside min/max quantity are rejected before upload.
- Output: one PDF per row, a merged PDF for the press and a ZIP of the per-row files, named
  `DH{order}_{product}_{YYYYMMDD}_{Output}` in a folder of the same base name.

## Reorder
- Reorder creates a new order with the same configuration and the **previously approved artwork at today's
  price**. Its proof is created already approved and logged as `auto_approved` with the source order number, so
  it goes straight to production after payment. Price changes since the original order are honoured.

## Roles and data separation
- Roles live in `profiles.role`. A trigger blocks customers from changing their own role.
- Row-level security: customers can read only their own orders, proofs and designs. All order writes go
  through server routes using the service role after checking ownership, so stages and prices cannot be forged.
- Production files are in a private bucket, have no customer RLS policy, and are only served to admins through
  5-minute signed URLs.

## Interpretations of unclear wording
- "Score / configuration of saved designs" (§10): read as a summary of each saved design's configuration (size,
  material, quantity) with a thumbnail. There is no scoring concept elsewhere in the brief.
- "Quote" pipeline stage: an order created but not yet paid.
- "Archive" (§11): completed and cancelled jobs are hidden from the default queue but kept and searchable.
- "Xero-ready": orders export as Xero's sales-invoice CSV today; `lib/server/xero.ts` maps an order to the Xero
  Invoices API payload for when the live integration is switched on.

## Scalability hooks (§14)
- New divisions/products/templates are data, not code.
- `organisations` table and `organisation_id` on profiles and orders, ready for corporate accounts.
- `order_items` supports several items per order although the UI orders one at a time.
- Business logic lives in `lib/` with no React imports, and the API routes are plain JSON, so a mobile app can
  reuse them.

## Known limits
- Print-file generation runs inside the approval request (60-second function limit). Very large CSV runs
  (thousands of rows) should move to a background job (Supabase Edge Function or a queue).
- Uploaded PDF/AI artwork is passed through rather than rendered on the proof.
- Admins can't edit a customer's artwork in the designer; they move stages and regenerate files.

## Payment gateway choice
- The brief allows "Stripe or an equivalent PCI-compliant provider". Stripe accounts in India are invite-only,
  so Razorpay is integrated as the active gateway (test mode); the Stripe Checkout path is kept and is used if
  Stripe keys are configured instead. With no keys at all, a demo checkout keeps every flow testable.
- The browser never decides that an order is paid: the server verifies Razorpay's HMAC signature
  (order_id|payment_id) and that the Razorpay order belongs to this order before marking it paid. Amounts are
  always the server-computed total.
- Razorpay settles in INR, so the deployment sets NEXT_PUBLIC_CURRENCY=INR. Prices are stored in minor units,
  so the same pricing engine works in any currency.
