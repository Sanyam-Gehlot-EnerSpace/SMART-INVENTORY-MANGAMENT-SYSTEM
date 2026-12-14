# Admin Web (`admin-web/`) — Audit Report (Pass 2 Updated)

**Date:** 2026-12-14  
**Auditor:** Ugam Shah (`feat/admin-web`)  
**Scope:** Pass 1 + Pass 2 audit against `docs/docs/team/00_PROJECT_SETUP_AND_CONTRACT.md`, `02_ADMIN_WEB_UGAM.md`, `docs/team/05_AUDIT_ADMIN_WEB_UGAM.md`, `DESIGN.md`, and `docs/docs/api/openapi.yaml`.  
**API Types:** Regenerated from `openapi.yaml` into `admin-web/src/api/schema.d.ts`.  
**Real Backend Status:** Not yet run against `http://localhost:4000/api/v1` (all real-backend end-to-end checks remain `UNTESTED` until backend is running).

---

## 1. Screens & Milestones Audit (`02_ADMIN_WEB_UGAM.md`)

| ID | Item | Status | Evidence (file, test) | Severity |
|---|---|---|---|---|
| S1 | **W1: Design tokens (`DESIGN.md` §4, §13)** | DONE | `admin-web/src/styles/tokens.css`, `admin-web/index.html` | — |
| S2 | **W1: UI component library (`DESIGN.md` §8)** | DONE | `admin-web/src/components/ui/{button,input,card,badge,select,pagination,skeleton,states,dialog,mini-stock-bar}.tsx` | — |
| S3 | **W1: Floating glass shell & pill nav (Orders/Suppliers hidden)** | DONE | `admin-web/src/app/shell.tsx`, `admin-web/src/app/nav.ts`, `admin-web/src/app/shell.test.tsx` (2 tests) | — |
| S4 | **W1: API client (`X-Client: web`, `credentials: include`, in-memory token, single-flight 401 refresh, `Idempotency-Key`, error mapping)** | DONE | `admin-web/src/api/client.ts`, `admin-web/src/api/errors.ts`, `admin-web/src/api/use-idempotency-key.ts`, `client.test.ts` (5 tests), `use-idempotency-key.test.ts` (3 tests) | — |
| S5 | **W1: Login & forced change-password** | DONE | `admin-web/src/features/auth/{LoginPage,ChangePasswordPage,AuthProvider,AuthGuard}.tsx`, `auth.test.tsx` (3 tests) | — |
| S6 | **W2: Categories, brands, units** | DONE | `admin-web/src/features/warehouses/TaxonomyTabs.tsx`, `warehouses.test.tsx` (1 test) | — |
| S7 | **W2: Warehouses & bins** | DONE | `admin-web/src/features/warehouses/LocationsTab.tsx`, `warehouses.test.tsx` | — |
| S8 | **W2: Users & permissions (create, edit, reset password, force logout)** | DONE | `admin-web/src/features/users/{UsersPage,UserFormSheet}.tsx`, `users.test.tsx` (1 test) | — |
| S9 | **W2: Inventory list, item sheet, item form (reorder rules, opening stock, image upload)** | DONE | `admin-web/src/features/inventory/{InventoryPage,ItemDetailSheet,ItemFormSheet}.tsx`, `inventory.test.tsx` (1 test) | — |
| S10 | **W3: Movements, stock in/out, direct adjustment, bin moves, reversal** | DONE | `admin-web/src/features/movements/{MovementsPage,StockOperationSheet}.tsx`, `movements.test.tsx` (2 tests) | — |
| S11 | **W3: Transfers, approval, receive, mismatch resolution** | DONE | `admin-web/src/features/transfers/{TransfersPage,TransferFormSheet,TransferDetailSheet}.tsx`, `transfers.test.tsx` (1 test) | — |
| S12 | **W4: Approvals inbox (approve, change qty, reject, send back, bulk approve, `NEW_ITEM`)** | DONE | `admin-web/src/features/approvals/{ApprovalsPage,ApprovalDetailSheet}.tsx`, `approvals.test.tsx` (2 tests) | — |
| S13 | **W4: Dashboard (value, stock health donut, in/out bars, low-stock, pending approvals)** | DONE | `admin-web/src/features/dashboard/DashboardPage.tsx`, `admin-web/src/components/charts/{StockHealthDonut,MovementsBarChart}.tsx`, `dashboard.test.tsx` (1 test) | — |
| S14 | **W4: Alerts (poll every 60 s, mark read)** | DONE | `admin-web/src/features/alerts/{AlertsPage.tsx,alerts-api.ts}`, `alerts.test.tsx` (1 test) | — |
| S15 | **W5: CSV reports (authenticated fetch + blob)** | DONE | `admin-web/src/features/reports/{ReportsPage.tsx,reports-api.ts}`, `reports.test.tsx` (1 test) | — |
| S16 | **W5: Settings (thresholds, reason codes; no Billing)** | DONE | `admin-web/src/features/settings/{SettingsPage.tsx,settings-api.ts}`, `settings.test.tsx` (1 test) | — |

---

## 2. Clarified Rules Audit (`05_AUDIT_ADMIN_WEB_UGAM.md` §1)

| ID | Rule | Status | Evidence | Severity |
|---|---|---|---|---|
| R1 | `GET /locations?purpose=destination` for transfer destinations | DONE | `useLocations(undefined, 'destination')` in `master-data-api.ts` & `TransferFormSheet.tsx` | — |
| R2 | `Request.qtyDelta` semantics (positive removal vs signed adjustment, none for `NEW_ITEM`) | DONE | `ApprovalDetailSheet.tsx` validates positive removal qty and hides delta for `NEW_ITEM` | — |
| R5 | Mismatch resolve (`ACCEPT` / `ADJUST_SOURCE`) | DONE | `TransferDetailSheet.tsx` (`POST /transfers/{id}/resolve` with `Idempotency-Key`) | — |
| R6 | `NEW_ITEM`: prefill `POST /items` form from request, then approve | DONE | `ApprovalDetailSheet.tsx` ("Create Item & Approve") + `ItemFormSheet.tsx` (`prefill`, `onCreated`) | — |
| R7 | `POST /uploads` image upload & display (`imageUrl`) | DONE | `uploadItemImage` in `inventory-api.ts`, `ItemFormSheet.tsx`, `ItemDetailSheet.tsx` | — |
| R8 | `mustChangePassword` restricts to `/change-password` & logout | DONE | `AuthGuard.tsx`, `ChangePasswordPage.tsx`, `auth.test.tsx` | — |
| R9 | Web refresh & logout send no body (cookie) | DONE | `client.ts`, `auth-api.ts`, `client.test.ts` | — |
| R10 | `Idempotency-Key` rotates only after server rejection + form change; reuses on timeout/no-response | DONE | `use-idempotency-key.ts`, `use-idempotency-key.test.ts` (3 tests), wired into all stock/transfer/approval forms | — |
| R11 | `movementsByDay` 7-day data rendered without invented fields | DONE | `MovementsBarChart.tsx`, `DashboardPage.tsx`, `dashboard.test.tsx` | — |

---

## 3. Checklist Audit (`05_AUDIT_ADMIN_WEB_UGAM.md` §4)

| ID | Checklist Item | Status | Evidence | Severity |
|---|---|---|---|---|
| C1 | Types regenerated from current `openapi.yaml`; no hand-written API types | DONE | `admin-web/src/api/schema.d.ts` | — |
| C2 | Reload keeps user signed in; concurrent 401s refresh once; logout clears cache | DONE | `AuthProvider.tsx`, `client.ts`, `client.test.ts` | — |
| C3 | `Idempotency-Key` per submit; double click does not post twice | DONE | `use-idempotency-key.ts`, loading button guards | — |
| C4 | Stock Out `purpose === 'OTHER'` requires `reasonCode`; Request `REJECT`/`SEND_BACK` requires `comment` | DONE | `StockOperationSheet.tsx`, `ApprovalDetailSheet.tsx`, `movements.test.tsx`, `approvals.test.tsx` | — |
| C5 | Bin Moves (`POST /stock/bin-moves`) | DONE | `usePostBinMove` in `movements-api.ts`, `Bin Move` tab in `StockOperationSheet.tsx` | — |
| C6 | Every data view has loading, empty, and error states; every error code mapped | DONE | `Skeleton`, `EmptyState`, `ErrorState`, `errors.ts` | — |
| C7 | Pagination, search, and filters work beyond page 1 | DONE | `Pagination` component wired in `InventoryPage`, `UsersPage`, `MovementsPage`, `TransfersPage`, `ApprovalsPage` | — |
| C8 | CSV download works with auth | DONE | `reports-api.ts`, `reports.test.tsx` | — |
| C9 | `DESIGN.md` §4, 8, 11–14 (tokens, components, light/dark, keyboard, contrast, tablet/mobile) | DONE | `tokens.css`, `ui/*`, `shell.tsx` | — |
| C10 | Run every screen against the real backend (`http://localhost:4000/api/v1`) | UNTESTED | Real backend server not yet running/verified; all automated tests use mocked `fetch` | P1 |

---

## 4. Still `UNTESTED` (Requires Real Backend)
- **End-to-end integration against `http://localhost:4000/api/v1`**:
  - HttpOnly refresh cookie rotation (`POST /auth/refresh`, `POST /auth/logout`) and CORS with `credentials: 'include'`.
  - Server-side `PASSWORD_CHANGE_REQUIRED` enforcement, `409 INVALID_STATE` idempotency replay/conflict, `viewCost` omission, and `POST /uploads` file storage.
  - All 11 screens exercised with live PostgreSQL data.
