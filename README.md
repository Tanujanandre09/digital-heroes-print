# Digital Heroes Print

A web-to-print platform for a six-division print house: labels & stickers, race & event numbers, MTB boards,
stamps, trophies and laser-cut work. Customers configure a product, see an instant price, design inside the
printable area (or upload artwork), pay, approve a versioned proof and reorder in one click. Staff run every job
through a production pipeline and download print-ready PDFs, PNGs and per-row CSV merges.

Stack: Next.js 14 (App Router) · React 18 · Tailwind · Supabase (Postgres, Auth, Storage) · Stripe · pdf-lib + resvg for server-side print files.

See **DECISIONS.md** for how ambiguous parts of the brief were resolved, and **supabase/schema.sql** for the documented schema.

---

## 1. Deploy (about 20 minutes)

The brief requires a **new** Supabase project and a **new** Vercel account.

### Supabase
1. Create a new project at supabase.com.
2. SQL editor → run `supabase/schema.sql`, then `supabase/seed.sql`.
3. Authentication → Providers → Email: for test credentials, turn **off** "Confirm email" (or keep it on and confirm via the email link).
4. Authentication → URL configuration: set Site URL to your Vercel URL and add `https://YOUR-APP.vercel.app/auth/callback` to redirect URLs.
5. Project settings → API: copy the project URL, `anon` key and `service_role` key.

### Vercel
1. Push this repo to a new GitHub repository (`.env*` files are git-ignored; never commit keys).
2. Create a new Vercel account, import the repo (framework: Next.js).
3. Add environment variables from `.env.example` (Production + Preview):
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`
   (your Vercel URL), optional `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`.
4. Deploy.

### Stripe (optional)
Without `STRIPE_SECRET_KEY` the app runs a **demo checkout** that marks orders paid immediately, so every flow
is testable. With Stripe test keys: add a webhook endpoint `https://YOUR-APP.vercel.app/api/stripe/webhook`
for `checkout.session.completed` and put its signing secret in `STRIPE_WEBHOOK_SECRET`. Test card `4242 4242 4242 4242`.

### Test credentials
1. Sign up on the live site as the customer, e.g. `customer@yourdomain.test`.
2. Sign up a second account for staff, then in the Supabase SQL editor:
   `update profiles set role = 'admin' where email = 'admin@yourdomain.test';`
3. Put both logins in your submission email.

## 2. Run locally
```bash
npm install
cp .env.example .env.local   # fill in your Supabase keys
npm run dev                  # http://localhost:3000
```
`npx tsx scripts/build-seed.ts` regenerates `supabase/seed.sql` from `scripts/seed-data.ts`.
`node --conditions=react-server --import tsx tests/engine.smoke.ts` renders a sample bib to `/tmp/out` without a database.

## 3. Where things live
| Area | Files |
|---|---|
| Pricing engine (shared client/server) | `lib/pricing.ts` |
| Text fitting (shrink, tracking, min/max) | `lib/fitting.ts` |
| Print-area constraint, CSV merge, resizing | `lib/design.ts` |
| One renderer for designer/proof/PNG | `lib/svg.ts` |
| PDF + PNG print engine | `lib/server/render.ts` |
| Proofs, approval gate, print files, naming | `lib/server/engine.ts` |
| Checkout, Stripe, reorder | `app/api/checkout`, `lib/server/orders.ts`, `app/api/orders/[id]/*` |
| Designer UI | `components/Designer.tsx` |
| Customer dashboard | `app/dashboard` |
| Production console | `app/admin`, `app/api/admin/*` |
| Schema + RLS | `supabase/schema.sql` |

## 4. Order lifecycle
```
quote ──pay──▶ order ──auto proof v1──▶ proof ──approve──▶ production ──staff──▶ completed
                                          │  ▲
                              request changes  revised artwork → proof v2, v3 …
                                          ▼  │
                                        artwork
```
Approving the latest proof is the only way print files are generated (`files_ready`). Staff can move jobs
manually, but the API refuses `production`/`completed` while files are locked.

## 5. Testing checklist (brief §16) and where to check it
| Check | How |
|---|---|
| Signup & login | `/signup`, `/login`; `/dashboard` and `/admin` redirect when signed out |
| Configuration & live pricing | Any product page or the homepage calculator |
| Volume discounts | Race numbers: change quantity across 100 / 500 / 1000 |
| Designer print-area constraints | Drag or resize an element past the dashed line; it stops at the edge. The server re-applies the rule at checkout |
| Proof versioning & approval gate | Order → request changes → revise → v2 → approve. Admin shows files locked until then |
| Print-file & CSV merge | Race numbers → Spreadsheet tab → upload a CSV with `number,name` columns → order → approve → admin downloads `_Merged.pdf`, `_Rows.zip`, per-row PDFs |
| Reorder | Dashboard → Reorder on an approved order (proof auto-approved, logged) |
| Admin pipeline & download | `/admin` → open job → move stage, download files |
| Responsive | All pages built mobile-first; designer has a sticky action bar |
| Errors & edge cases | Invalid sizes, CSV missing columns, too many rows, oversize files, unpaid orders, double approval, other customers' orders (404) |

## 6. Verified before hand-over
The full flow was run end to end against a local Postgres + PostgREST stand-in for Supabase with Playwright:
signup → designer → 12-row CSV → demo checkout → proof v1 → change request → proof v2 → approve →
14 production files (merged PDF, ZIP, per-row PDFs) → invoice PDF → one-click reorder (auto-approved) →
customer blocked from `/admin` → admin job list, file download, stage change, reports, Xero CSV.
Run it once more on your own Supabase project before submitting.

## 7. Payments: Razorpay (test mode)
Stripe onboards Indian businesses by invite only, so Razorpay (PCI-DSS compliant) is the live gateway; the Stripe path remains in the code.
1. Sign up at razorpay.com, stay in **Test Mode**, then Account & Settings → API Keys → Generate Test Key.
2. In Vercel add `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and set `NEXT_PUBLIC_CURRENCY=INR` (and optionally `NEXT_PUBLIC_VAT_RATE=18` for GST), then redeploy.
3. Optional webhook: Razorpay → Webhooks → `https://YOUR-APP.vercel.app/api/payments/razorpay/webhook`, events `payment.captured` and `order.paid`, secret → `RAZORPAY_WEBHOOK_SECRET`.
4. Test with card `4111 1111 1111 1111` (Visa) or `5267 3181 8797 5449` (Mastercard), any future expiry, any CVV, OTP if asked: any; or UPI id `success@razorpay`.

Flow: checkout creates a Razorpay order for the server-computed total → `/dashboard/orders/[id]/pay` opens Razorpay Checkout → `/api/payments/razorpay/verify` checks the HMAC signature and that the Razorpay order id matches ours → order marked paid and proof v1 generated. The webhook is a backup if the tab is closed.
