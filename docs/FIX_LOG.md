# Fix Log — Issues 1–5 Device Verification

**Branch:** `integration/device-test`  
**Mac Backend:** `http://127.0.0.1:4000/api/v1` (`PUBLIC_URL=http://192.168.1.14:4000`, PostgreSQL 16.16 Homebrew `localhost:5432/inventory`)  
**Admin Web:** `http://localhost:5173` (Vite dev server)  
**Phone:** Vivo `V2321` (`10BDB504UQ0009Q`, Android 15, arm64) running **profile APK** directly over Wi-Fi (`http://192.168.1.14:4000/api/v1`)

---

## Before & After Measurements

| Metric | Before | After |
|---|---|---|
| **Phone `InventoryScreen` scroll (`Animator::BeginFrame` UI p50 / p95)** | `0.77 ms` / `1.79 ms` | `1.05 ms` / `2.21 ms` (56 frames, `BackdropFilter` removed, `< 16.67 ms`) |
| **Phone `InventoryScreen` scroll (`GPURasterizer::Draw` GPU p50 / p95)** | `3.63 ms` / `5.22 ms` | `3.54 ms` / `6.61 ms` (56 frames) |
| **Phone Dock Magnifier Drag (`FloatingPillNavBar`, 43 frames)** | N/A (new) | UI `p50 = 1.44 ms`, `p95 = 1.74 ms`; GPU `p50 = 3.81 ms`, `p95 = 5.81 ms` (60 fps held) |
| **Web Main Entry Bundle (`dist/assets/index-*.js`)** | `391.61 kB` (`119.02 kB` gzip) + static/dynamic chunk warnings | `297.56 kB` (`92.31 kB` gzip, `-24.0%`), `0` warnings, lazy `LoginPage` (`4.81 kB`) & `ChangePasswordPage` (`3.82 kB`) |
| **Web Lighthouse Audit (`lighthouse` CLI / Chrome remote debugging)** | **UNTESTED** (`lighthouse` CLI not installed; Chrome `DevToolsActivePort` disabled) | **UNTESTED** (same environment block) |
| **Backend API Median Latencies (5 runs):** `/dashboard/summary` | `5.57 ms` | `5.63 ms` |
| `/stock?page=1&limit=50` | `4.93 ms` | `4.54 ms` |
| `/transfers?page=1&limit=50` | `3.08 ms` | `2.39 ms` |
| `/stock/movements?page=1&limit=50` | `2.74 ms` | `2.62 ms` |
| `/tasks/my` | `2.35 ms` | `1.41 ms` |

---

## Per-Issue Verification Summary

### 1. Notifications (`01e1971`) — **PASS (Backend + Phone + Web Tests) / UNTESTED (Live Chrome Browser)**
- **Diagnosis:** Backend created rows for `REQUEST_PENDING`, `REQUEST_DECIDED`, `TRANSFER_INCOMING`, `TRANSFER_MISMATCH`, and `MANUAL_RECEIPT`, plus `LOW_STOCK` on stock movements — **except** reserving source stock on large transfers (`PENDING_APPROVAL`) and setting higher reorder rules did not trigger `LOW_STOCK`. On Web, `AppShell` had no bell/dropdown/toast/desktop alerts and `alerts-api.ts` polled every 60s with `refetchOnWindowFocus: false` globally. On Phone, `HomeScreen` had no unread count badge, no 30s/resume polling, and no in-app banner for newly arrived alerts.
- **Fixes:** Exported `evaluateLowStockAlerts` from `backend/src/modules/stock/service.ts` and wired it into transfer stock reservation and `putReorderRules`. Added `NotificationBell.tsx` to `admin-web/src/app/shell.tsx` (unread badge, dropdown with mark-read, 30s poll, window focus refetch, toast on new items, user-click `Notification.requestPermission()`). Added `AlertsUnreadController` (`30s` polling, `WidgetsBindingObserver` resume refresh, `Badge.count` on Home bell, and auto-dismissing top in-app banner) in `staff-app`.
- **Evidence:** Backend `tasks-notifications.test.ts` verified all 6 event types and location/user isolation; Web `alerts.test.tsx` (`2/2`) passed; Phone `notifications_polling_test.dart` (`1/1`) passed; **Real Phone `V2321`** displayed live `TRF-2026-0001` top in-app banner + `"1"` unread badge automatically within 31s.
- **Closed-App Push (Firebase):** Not built because no Firebase config (`google-services.json` / `GoogleService-Info.plist`) was supplied; 30s + resume polling remains active.

### 2. App Navigation Bar (`f9eacae`) — **PASS**
- **Changes:** Converted `FloatingPillNavBar` in `staff-app/lib/shared/widgets/app_shell.dart` to icons-only while preserving `Semantics` labels, `Tooltip`s, `48dp` touch targets, `SafeArea`, raised Scan button, and zero `BackdropFilter`. Added macOS/dock-style magnifier scaling (`1.4x` touched/selected, `1.15x` neighbour, linear interpolation on continuous finger drag across slots with `Cubic(0.34, 1.56, 0.64, 1.0)` spring curve and `HapticFeedback.selectionClick`).
- **Evidence:** `responsive_design_polish_test.dart` passed; verified visually on `V2321` screenshots (`Light Classic` Home, dragged to Profile, and `Dark` Inventory) at `1.44ms` p50 UI / `3.81ms` p50 GPU during active finger drag.

### 3. User Validation & Forms (`49672b1`) — **PASS**
- **Contract & Migration:** Updated [00_PROJECT_SETUP_AND_CONTRACT.md](team/00_PROJECT_SETUP_AND_CONTRACT.md) and [openapi.yaml](api/openapi.yaml) (`DUPLICATE_EMAIL`, `DUPLICATE_PHONE`, regex patterns, `maxLength`, `minLength`, `additionalProperties: false`), regenerated `admin-web/src/api/schema.d.ts`, and added Prisma migration `20261215120000_normalize_user_fields`.
- **Backend & Frontends:** Enforced strict `name` (A-Z + single spaces, 2–50), Indian mobile `phone` normalization (strips spaces/`+91`/leading `0`, requires 10 digits starting `[6-9]`, rejects all-same digits, stores 10 digits + supports logging in via any format), lowercase `email` (<=254), `password` (8–64 with upper/lower/digit/special), required `role` + `locationIds`, `409` duplicate responses, unknown-field rejection, plus max-length and non-negative guards across item/location/bin forms.
- **Evidence:** `users.test.ts`, `auth.test.ts`, `UserFormSheet.test.tsx`, `backend/scripts/e2e.ts` Checks 0–10 all passed; live phone signed in with 10-digit mobile `9876543210` over Wi-Fi.

### 4. Database Visibility (`4350a7b`) — **PASS**
- **Postgres Audit:** Only one PostgreSQL server (`PostgreSQL 16.16 (Homebrew)` at `localhost:5432/inventory`) is running; Docker/OrbStack is not running, so `docker-compose.yml` (`5432:5432`, `inventory/inventory/inventory`) is inactive and matches credentials. All 6 migrations are applied (`Pending migrations: None`).
- **Scripts & Docs:** Added `backend/prisma/status.ts` (`npm run db:status`), `npm run db:studio`, and README Section 9 covering Prisma Studio, TablePlus connection details, and per-machine sync steps.
- **Proof:** Created user `Rohan Kulkarni` (`rohan.kulkarni@smartinventory.local`, `9823456789`) via `POST /api/v1/users`; `npm run db:status` incremented `users: 2 -> 3` and Prisma query verified the normalized row in `users`.

### 5. Stability, Performance & UI/UX (`4ade07b`) — **PASS (Automated + Phone) / UNTESTED (Lighthouse)**
- **Fixes:** Removed `BackdropFilter` from `GlassCard` (`staff-app/lib/shared/widgets/glass_card.dart`), removed redundant static auth barrel exports in `admin-web/src/features/auth/index.ts` (`391.61 kB -> 297.56 kB` main bundle), and bounded task/report queries (`take: 100` / `take: 10_000`).
- **Final Automated Checks:** `backend` (`53/53` tests, lint, typecheck, build, `e2e.ts` Checks 0–10), `admin-web` (`40/40` tests, lint, typecheck, build), `staff-app` (`57/57` tests, `flutter analyze`) all passed after final edits.

---

# Fix Log — Bugs A1–A3, Deep Audit & Vercel Release Readiness

**Commits (`main`, local only, not pushed):**
- `76b8ae6` — Contract (`00_PROJECT_SETUP_AND_CONTRACT.md` §6.4, `docs/api/openapi.yaml`, `admin-web/src/api/schema.d.ts`)
- `a9cfc5f` — Bug 1: Strict reorder-rule & money validation + web/mobile numeric input guards
- `ece9773` — Bug 2: Admin-only Opening Stock rules (`Adjustment` guidance, atomic lines, live query invalidation)
- `423d389` — Bug 3: Default `transferApprovalQty = 0`, two-session transfer approval gating, and web Approvals Inbox integration
- `d0cfa55` — Deep Audit P1/P2 fixes & Vercel serverless/Blob/PG rate-limit/signed Android readiness

**Live DB & Environment Check:**
- Fixed duplicate `DATABASE_URL=` line in `backend/.env`; verified `backend/.env` points solely at `127.0.0.1:5432/inventory` (PostgreSQL 16.16 Homebrew; Docker/OrbStack daemon inactive).
- Applied all 8 Prisma migrations cleanly (`20261214120000_init` through `20261216140000_rate_limit_store`) on both `inventory` and `inventory_test`; verified `settings.transfer_approval_qty = 0.000`.

## Bug Fixes (A1–A3)

1. **Bug A1 (Reorder Rules & Prices) — PASS (Backend + Web Unit/Integration + Mobile Widget + Live HTTP/PG)**
   - **Root Causes:** `setItemReorderRules` did not enforce `min <= reorderLevel <= max`, silently deduplicated duplicate `locationId` entries instead of rejecting them, and ignored `location.active`. `ItemFormSheet.tsx` used native `<Input type="number">` + `Number(...)` casting (conflating empty string with `0`, allowing `e`/`+`/`-`/scientific notation, hiding per-column inline errors, and keeping submit enabled while invalid).
   - **Fixes:** Added `assertMoneyString` and strict decimal/range checks across `backend/src/lib/validators.ts`, `items/service.ts`, `items/repo.ts`, `items/csv-import.ts`, and `assertNoUnknownKeys` on `items/routes.ts`; added `admin-web/src/components/ui/numeric-input.ts` and string-state validation + non-blocking `sellingPrice < costPrice` warning in `ItemFormSheet.tsx`; added input formatter and Apply-button disable guard to `staff-app/lib/shared/widgets/qty_stepper.dart`.
   - **Evidence:** `items.test.ts` (6/6), `inventory.test.tsx` (4/4), `s3_flows_test.dart` (9/9), and live HTTP/PG verification (`LIVE-QA-STQUL`: 13 boundary/invalid payloads rejected with 400/404/409; valid `costPrice=120.50`, `sellingPrice=99.00`, `5.000 / 15.125 / 1000000.000` persisted in `items` and `reorder_rules`). **Live Chrome UI click-through: UNTESTED** (`DevToolsActivePort` not open).

2. **Bug A2 (Opening Stock — Admin Web) — PASS (Backend + Web Unit/Integration + Live HTTP/PG)**
   - **Root Causes:** `postOpeningStock` checked uniqueness per `(itemId, locationId, binId)` instead of `(itemId, locationId)`, used a generic error message without mentioning Stock Adjustment, and `usePostOpeningStock` skipped `['dashboard']` / `['items']` cache invalidation; `errors.ts` overwrote `INVALID_STATE` messages in the UI; `StockOperationSheet.tsx` lacked an Opening Stock mode.
   - **Fixes:** Scoped `findExistingOpeningMovement` to `(itemId, locationId, 'OPENING')`, added intra-request duplicate-item check and `'Use Stock Adjustment instead'` message, added `'opening'` mode + strict numeric inputs to `StockOperationSheet.tsx`, preserved backend `INVALID_STATE` text in `errors.ts`, and invalidated `['dashboard']`/`['items']` across `inventory-api.ts`, `movements-api.ts`, and `transfers-api.ts`.
   - **Evidence:** `stock.test.ts` (6/6), `admin-web` Vitest (`18/18` files passed), live HTTP/PG check (`403` for staff, `409` mismatched bin, idempotent `201` replay, `409 INVALID_STATE` with Adjustment guidance on 2nd attempt, `OPENING` row in `stock_movements`). **Live Chrome cache refresh visual check: UNTESTED** (`DevToolsActivePort` not open).

3. **Bug A3 (Transfer Approval) — PASS (Backend + Web Unit/Integration + Live Two-Session HTTP/PG)**
   - **Root Causes:** Default `transferApprovalQty` was `20` instead of `0`; `listTransfers` / `getTransferById` leaked `PENDING_APPROVAL`/`REJECTED` transfers to destination-only staff; staff-created transfers failed to notify Admins (`REQUEST_PENDING`); Admin-created transfers weren't auto-approved; `REJECT` didn't notify creators; `ApprovalsPage.tsx` omitted pending transfers.
   - **Fixes:** Migration `20261216120000_default_transfer_approval_zero` + `DEFAULT_SETTINGS.transferApprovalQty = 0`; server-side state/visibility/self-approval enforcement in `transfers/service.ts` + `transfers/routes.ts`; Transfer Approvals section added to `admin-web/src/features/approvals/ApprovalsPage.tsx`.
   - **Evidence:** `transfers.test.ts`, `settings.test.ts`, `tasks-notifications.test.ts` (7/7), `approvals.test.tsx`/`transfers.test.tsx`/`settings.test.tsx` (7/7), and live two-session HTTP+PG check proving destination staff saw `0` incoming transfers, `0` transfer tasks, `0` notifications, `403` on detail, `409 INVALID_STATE` on early `/receive`, then received notification + stock (`WH-MAIN=20.500`, `ST-A=5.000`, `reserved=0.000`) only after Admin `APPROVE`, and reservation release + `REQUEST_DECIDED` notification on `REJECT`. **Live physical phone re-test: UNTESTED** (phone not connected via ADB/wireless in this session).

## Security & Vercel Release Audit Summary (`d0cfa55`)

- **Fixed P1/P2:**
  - `backend`: Switched rate limiting from memory to shared PG `rate_limit_buckets` (`PostgresRateLimitStore` + `validate: { singleCount: false }` eliminating double-count warnings); added `backend/api/index.ts` serverless entry + `backend/vercel.json` + `trust proxy` + `backend/openapi.yaml` sync test; upgraded `multer@^2.0.0`; capped uploads at `4 MB` + added `@vercel/blob` storage when `BLOB_READ_WRITE_TOKEN` is set; added `directUrl` (`prisma@6.19.3`) + global Prisma singleton; added `NODE_ENV=production` block in `seed.ts` + `npm run admin:create`; enforced >=32-char prod `JWT_SECRET`.
  - `admin-web`: Upgraded `zod` `3.x -> 4.x` (`npm audit --omit=dev` now 0 vulnerabilities); added `vercel.json` `/api/v1/*` proxy & SPA rewrite; added client-side `<= 4 MB` image compression (`src/lib/compress-image.ts`).
  - `staff-app`: Enforced HTTPS-only `API_URL` in release builds (`main.dart` / `api_config.dart`); added `4 MB` upload check + `FormatException` banner; configured `key.properties` signing in `android/app/build.gradle.kts` (`AndroidManifest.xml` labeled `Smart Inventory Staff`); gitignored signing files.
- **Residual P3 (`npm audit --omit=dev` in `backend/`):** Reports 8 high transitive advisories inside `@prisma/config` (`deepmerge-ts`, `effect` — Prisma CLI only, not imported at runtime) and `@vercel/blob` (`@vercel/oidc -> @vercel/cli-config -> zod <4.6.6`, where `npm audit fix --force` downgrades `@vercel/blob`). Runtime request validation in Express/OpenAPI does not invoke `zod`.
- **Clean CI & Live Verification Results (on `d0cfa55`):**
  - `backend`: `npm run lint`, `npm run typecheck`, `npm test` (`15/15` files, `56/56` tests), `npm run build`, `npm run vercel-build` — all passed.
  - `admin-web`: `npm run api:types && git diff --exit-code src/api/schema.d.ts`, `npm run lint`, `npm run typecheck`, `npm test` (`18/18` files, `43/43` tests), `npm run build`, `npm audit --omit=dev` (0 vulns) — all passed.
  - `staff-app`: `flutter analyze`, `flutter test` (`57/57` tests) — all passed.
  - `backend/scripts/e2e.ts` live against port `4001` + PG `inventory`: Checks 0–10 passed (`22` item-location pairs reconciled).
  - Secret scan across `git log --all` (`ghp_`, RSA keys, `vercel_blob_rw_` token prefix): clean (only placeholder doc example in `backend/.env.example`).
- **Docs:** Added deployment runbook, dashboard instructions, env var NAMES, release APK/AAB signing & backup guide, and rollback/backup/restore steps in [LAUNCH.md](LAUNCH.md).
