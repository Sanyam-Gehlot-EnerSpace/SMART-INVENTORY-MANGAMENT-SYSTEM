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
