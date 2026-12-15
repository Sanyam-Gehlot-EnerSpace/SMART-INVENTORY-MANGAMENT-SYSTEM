# Live Device & Browser Test Report

**Branch:** `integration/device-test` (`HEAD` after final fixes)  
**Mac Backend:** `http://127.0.0.1:4000/api/v1` (`PUBLIC_URL=http://127.0.0.1:4000`, PostgreSQL `localhost:5432`)  
**Admin Web:** `http://localhost:5173` (Vite dev server)  
**Phone:** Vivo `V2321` (`10BDB504UQ0009Q`, Android 15, arm64, `360x800` logical dp @ 3.0x) running **profile APK** via `adb reverse tcp:4000 tcp:4000`

---

## Summary of Fixes Committed

1. **`db74a04` — Backend Stock Ledger Double-Deduction on Damage Write-Off Approval (`P1` Data Integrity)**  
   - **Cause:** `backend/src/modules/requests/service.ts` recorded `qty: -c.qty` alongside `onHandDelta: 0, damagedDelta: -c.qty` when approving `DAMAGE` / `EXPIRED` requests even though `applyDamageHold()` had already deducted `-c.qty` from `onHand` when creating/resubmitting the request. This caused `stock_balances.onHand` to diverge from `SUM(stock_movements.qty)`.  
   - **Fix:** Write `qty: 0` on damage approval write-off movement; added ledger-sum assertion in `backend/src/modules/requests/requests.test.ts`. Verified via full PostgreSQL ledger reconciliation (`e2e.ts` Checks 0–10).

2. **`a2d33a9` — Staff App Navigation Pill Clipping, Category Chip Highlight & Local Preference Persistence (`P2`)**  
   - **Nav Bar Clipping (`app_shell.dart`):** At `360dp` width (`V2321`), wrapping all 4 `FloatingPillNavBar` slots in `Flexible(flex: 1)` capped the selected tab width at ~59dp and truncated active labels (`"Ho"`, `"Tas"`, `"Inv"`, `"Pro"`). Grouped left/right tab pairs inside `Expanded` rows, unwrapped inactive slots (`44dp` min touch target), gave selected tabs full remaining half-width with `FittedBox(fit: BoxFit.scaleDown)`, and adjusted tight `< 390dp` spacing. Verified full unclipped labels (`Home`, `Tasks`, `Inventory`, `Profile`) on phone screenshots and 360dp widget test.  
   - **Inventory Filter Highlight (`inventory_screen.dart`):** Removed duplicate default dark `"All Categories"` selection next to `"All"` (stock health); added a hairline divider and toggleable category chips (`setCategory(queryState.categoryId == cat.id ? null : cat.id)`).  
   - **Local Settings Persistence (`settings_controller.dart`, `main.dart`):** Persisted `ThemeMode`, `palette`, `gloveMode`, and `hapticsEnabled` locally via `DraftRepository` (`settingsDraftRepositoryProvider` wired in `main.dart`) while preserving unit-test isolation and adding a regression test with in-memory Drift DB. Verified `Dark + Teal` persisted cleanly across `am force-stop` and cold relaunch on `V2321`.

3. **`a86ecea` — ChoiceChip Checkmark Contrast (`app_theme.dart`) (`P2`)**  
   - **Cause:** `ChipThemeData` did not set `checkmarkColor`, causing low-contrast checkmarks on selected `ChoiceChip` pills (e.g. faint white checkmark on white `[Dark]` chip in Dark mode).  
   - **Fix:** Set `checkmarkColor: tokens.primaryPillFg` in `AppTheme`. Visually verified dark high-contrast checkmark on `[✓ Dark]` on `V2321`.

---

## Automated Verification Suites (Ran After Final Code Edits)

| Component | Command | Result |
|---|---|---|
| **Backend** | `npm run lint && npm run typecheck && npm test && npm run build` | **PASS** — 0 lint/TS errors, **15/15 test files, 51/51 tests passed**, `tsc -p tsconfig.json` built cleanly |
| **Backend E2E & `00 §8`** | `npx tsx scripts/e2e.ts` against live `:4000` + Postgres | **PASS** — Checks 0–10 all passed (health, login/refresh cookie, forced password change, scan, stock in/out, idempotency replay & 409 conflict, photo upload & static GET, damage hold/reject restore, transfer mismatch resolution, concurrency & negative stock block, staff cost masking & location isolation, lockout 423 & force-logout, `22/22` balance-to-ledger reconciliation) |
| **Admin Web** | `npm run lint && npm run typecheck && npm test && npm run build` | **PASS** — 0 lint/TS errors, **18/18 test files, 38/38 tests passed** (Vitest + MSW), `vite build` clean |
| **Staff App** | `flutter analyze && flutter test` | **PASS** — `No issues found!`, **56/56 tests passed** |

---

## Phone Feel & Real Hardware Verification (`V2321`, Profile Mode, Impeller Vulkan)

- **Profile Scroll Frame Timings (`InventoryScreen`, 55 frames during fast fling scroll via Dart VM Service `getVMTimeline`):**
  - UI Thread (`Animator::BeginFrame`): `p50 = 0.77 ms`, `p90 = 1.44 ms`, `p95 = 1.79 ms`, `max = 2.80 ms`
  - Raster/GPU (`GPURasterizer::Draw`): `p50 = 3.63 ms`, `p90 = 4.85 ms`, `p95 = 5.22 ms`, `max = 8.82 ms`
  - Zero jank; all percentiles stay well under the `16.67 ms` (60fps) and `8.33 ms` (120fps) frame budgets.

### Staff App (`staff-app`) Screen-by-Screen Status

| Screen / Flow | Status | Evidence / Notes |
|---|---|---|
| Startup / Connection (`GET /api/v1/health`) | **PASS** | App connects over `adb reverse tcp:4000 tcp:4000`; cold-boot `LoginScreen` verified after `pm clear` |
| `LoginScreen` (empty, invalid, keyboard, valid) | **PASS** | Empty form validation shown, keyboard avoids overlap, invalid login returns 401 message, valid staff login routes to `LocationSelectScreen` |
| `LocationSelectScreen` | **PASS** | Lists assigned `WH-MAIN`; tap loads `HomeScreen` |
| `HomeScreen` & Navigation Shell | **PASS** | Live tasks/alerts rendered; unclipped active pill labels (`Home`, `Tasks`, `Inventory`, `Profile`) verified on 360dp device after `a2d33a9` |
| `TasksScreen` | **PASS** | Live tasks & filters (`All`, `Transfers`, `Requests`) render cleanly |
| `InventoryScreen` & `ItemSheet` | **PASS** | Live paginated stock, single active `"All"` health pill + category chips fixed (`a2d33a9`), item sheet opens cleanly |
| `ScanScreen` (Manual entry, Continuous mode, Recently Scanned) | **PASS** | Manual lookup `SKU-001` in Continuous mode updates `"1 scanned"`, toast, and `"Recently scanned"` list |
| `ReceiveScreen` + Review + 10s Undo + DB sync | **PASS** | `+2` receipt of `SKU-001` updated PostgreSQL `25 -> 27`; offline Drift cache fallback + `"Item not found"` + draft restoration verified |
| `IssueScreen` | **PASS** | Displays live `Avail: 27` after prior receipt, purpose chips (`SALE` etc.), touch targets clear above keyboard |
| `TransfersScreen` & `ReceiveTransfer` (Offline Error) | **PASS** | Live list + `"Receive Transfer TRF-2026-0008"` offline/backend-stopped test (`adb reverse --remove tcp:4000`) showed `"Cannot reach the server. Check your connection and try again."` + `[Retry]` without crashing |
| `RequestFormScreen` (Damage / Adjustment / New Item) | **PASS** | Empty submit shows validation errors cleanly |
| `MyRequestsScreen`, `ActivityScreen`, `AlertsScreen` | **PASS** | All three render live server history and notification badges cleanly |
| `ProfileShellScreen`, Dark Mode, Color Themes, Kill/Reopen | **PASS** | All 6 themes synced via `PATCH /auth/me/preferences`; `Dark` + `Teal` retained across `am force-stop` + relaunch (`a2d33a9`); crisp `[✓ Dark]` checkmark (`a86ecea`) |
| Camera Barcode Scanning (`MobileScanner` lens) | **UNTESTED** | Requires physical barcode / camera interaction by user |
| Camera / Gallery Photo Upload on Phone (`image_picker`) | **UNTESTED** | Requires user gallery/camera interaction (upload API verified via `e2e.ts` Check 4) |

---

## Admin Web (`admin-web`) Status

| Area | Status | Notes |
|---|---|---|
| Automated Component, Routing, Validation, CSV, Label, Search & 2FA Tests | **PASS** | `18/18` test files (`38/38` tests) + `tsc -b` + `eslint` + `vite build` passed against contract schema |
| Cross-App API & PostgreSQL Contract | **PASS** | Admin Web endpoints verified end-to-end against real PostgreSQL via `e2e.ts` Checks 0–10 |
| Live Google Chrome Interactive Session (`http://localhost:5173`) | **UNTESTED** | Chrome remote debugging (`DevToolsActivePort`) is disabled on the Mac; manual browser spot-check listed below |

---

## Single Start Script

Run `./start-all.sh` from the repository root (`--seed` to seed explicitly, `--reset` for clean reset + re-seed):
1. Verifies/starts PostgreSQL.
2. Applies Prisma migrations (`npx prisma migrate deploy`, auto-seeding if DB has 0 users).
3. Builds and starts `backend` (`http://127.0.0.1:4000/api/v1`, waits for `/health`).
4. Starts `admin-web` (`http://localhost:5173`).
5. Runs `adb reverse tcp:4000 tcp:4000` for any connected USB Android device.
