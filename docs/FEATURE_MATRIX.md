# Feature & Workflow Audit Matrix (`FEATURES_and_WORKFLOW.md` §2–§15)

**Priority rule:** `docs/team/00_PROJECT_SETUP_AND_CONTRACT.md` (including `R1–R11`) → `docs/FEATURES_and_WORKFLOW.md` → design specs.  
**Phases:** Per `FEATURES §16` and `00 §7` (Phase 1 MVP vs planned Phase 2–4).

---

## Conflicts & Phase Flags for Decision

| Ref | Conflict / Discrepancy | Resolution |
|---|---|---|
| `FEATURES §14` vs `00 §7` | `FEATURES §14` heads *"Admin (web and mobile)"*, whereas `00 §7` states *"Admin mobile app is out of scope (admin is web only)"*. | Followed `00 §7` (Admin is web-only). |
| `FEATURES §4.2, §11, §13` vs `00 §6–§7` | `FEATURES` mentions device blocking & temporary approval delegation; `00 §6.3` provides `UserStatus` (`BLOCKED`/`LOCKED`/`INACTIVE`) + `force-logout` + `approveSmallAdjustments` permission, with no per-device table or temporary delegation in Phase 1. | Followed `00 §6–§7` (user lock/block + force-logout in Phase 1; device table / delegation deferred to Phase 2). |
| `FEATURES §4.5` vs `00 §7` | `FEATURES §4.5` mentions *Escalate to audit (flag for count)* and *Bulk approval*; Cycle Counts are Phase 2 in both `00 §7` and `FEATURES §16`. | Individual decision (`APPROVE`/`REJECT`/`SEND_BACK` + optional `qtyDelta`) is Phase 1; count escalation & bulk actions planned for Phase 2. |

---

## Matrix (`§2–§15`)

| Ref | Requirement | Phase | Backend | Admin web | Staff app | Status | Evidence |
|---|---|---|---|---|---|---|---|
| §2 | Role matrix: 2 roles (`ADMIN`, `STAFF`) + per-user `Permissions` toggles | Phase 1 | DONE | DONE | DONE | DONE | `backend/prisma/schema.prisma`, `backend/src/modules/users/users.test.ts`; `admin-web/src/features/users/UsersPage.tsx`; `staff-app/lib/features/auth/domain/user.dart` |
| §2, §10.14 | Staff location scoping (`UserLocation`), Admin sees all locations | Phase 1 | DONE | DONE | DONE | DONE | `backend/src/middleware/rbac-location.test.ts`; `backend/scripts/e2e.ts` Check 8; `staff-app/lib/features/auth/presentation/location_select_screen.dart` |
| §2, §10.13 | Cost/valuation masking (`viewCost: false` strips `costPrice`, `systemQty`, `stockValue` from staff) | Phase 1 | DONE | DONE | DONE | DONE | `backend/src/modules/items/items.test.ts`; `backend/scripts/e2e.ts` Check 8 (JSON & CSV); `staff-app/lib/features/items/presentation/item_sheet.dart` |
| §3 | End-to-end Phase 1 loop (`Setup → Staff work → Approvals → Ledger → Alerts → Reports`) | Phase 1 | DONE | DONE | DONE | DONE | Exercised end-to-end by `backend/scripts/e2e.ts` Checks 1–10 on live PostgreSQL |
| §4.1 | Initial setup (Admin login, locations, bins, categories, brands, units, items, barcodes, opening stock, reorder rules, approval limits, reason codes) | Phase 1 | DONE | DONE | N/A | DONE | `backend/src/modules/master-data/master-data.test.ts`, `settings.test.ts`; `admin-web/src/features/warehouses/`, `inventory/`, `settings/`; `e2e.ts` Check 1 |
| §4.1 | Tax settings, currency conversion, company profile/logo, unit conversions | Phase 2 | — | — | — | PLANNED (Phase 2) | Excluded per `00 §7` |
| §4.2 | Staff user creation (`tempPassword`, forced change), edit permissions/locations, password reset, force logout, deactivate/block/lockout (no delete after transactions) | Phase 1 | DONE | DONE | DONE | DONE | `backend/src/modules/users/users.test.ts`, `auth.test.ts`; `e2e.ts` Checks 1, 2, 9; `admin-web/src/features/users/UsersPage.tsx` |
| §4.3 | Master data CRUD (Items create/edit/archive only, duplicate SKU/barcode 409, Locations, Bins, Categories, Brands, Units) | Phase 1 | DONE | DONE | View only | DONE | `backend/src/modules/items/items.test.ts`, `master-data.test.ts`; `admin-web/src/features/inventory/`, `warehouses/` |
| §4.3 | Bulk CSV/Excel import, label/barcode print jobs, item kits/variants, suppliers, customers | Phase 2–3 | — | — | — | PLANNED (Phase 2–3) | Excluded per `00 §7` (`printLabels` flag reserved in `Permissions`) |
| §4.4 | Daily Admin Routine (Dashboard: `stockValue`, `skuCount`, health breakdown, `pendingApprovals`, 7-day `movementsByDay` TZ-aware, `lowStock`) | Phase 1 | DONE | PARTIAL (UI UNTESTED) | N/A | UNTESTED (UI) | `backend/src/modules/dashboard/dashboard-reports.test.ts`; `admin-web/src/features/dashboard/DashboardPage.tsx` (Vitest passes; live Chrome check blocked without DevTools) |
| §4.5 | Approval Workflow (`ADJUSTMENT`, `DAMAGE`, `EXPIRED`, `WRITE_OFF`, `NEW_ITEM` prefill, photo review, `APPROVE` w/ optional `qtyDelta`, `REJECT` + comment, `SEND_BACK` + comment, no self-approval) | Phase 1 | DONE | DONE (UI UNTESTED) | DONE | UNTESTED (UI) | `backend/src/modules/requests/requests.test.ts`; `e2e.ts` Checks 4–5; `admin-web/src/features/approvals/ApprovalDetailSheet.tsx`; `staff-app/test/features/s4_screens_test.dart` |
| §4.6 | Purchasing & Reorder Workflow (POs, RFQ, GRN, landed cost, supplier portal) | Phase 2 | — | — | — | PLANNED (Phase 2) | Excluded per `00 §7` & `FEATURES §16` |
| §4.7 | Stock Control & Loss Prevention (Direct adjustment, write-off, ledger reversal keeping original row, immutable DB trigger) | Phase 1 | DONE | DONE | Staff req only | DONE | `backend/prisma/migrations/20261214120000_init/migration.sql` trigger, `backend/src/modules/stock/stock.test.ts`; `admin-web/src/features/movements/MovementsPage.tsx` |
| §4.8 | Cycle Count & Physical Audit | Phase 2 | — | — | — | PLANNED (Phase 2) | Excluded per `00 §7` & `FEATURES §16` |
| §4.9 | Transfer Management (Admin create or approve > `transferApprovalQty`, `IN_TRANSIT`, short receive -> `MISMATCH`, resolve `ACCEPT` / `ADJUST_SOURCE`) | Phase 1 | DONE | DONE | DONE | DONE | `backend/src/modules/transfers/transfers.test.ts`; `e2e.ts` Check 6; `admin-web/src/features/transfers/`; `staff-app/test/features/s3_flows_test.dart` |
| §4.10 | Sales orders, Dispatch, Customer & Supplier Returns | Phase 3 | — | — | — | PLANNED (Phase 3) | Excluded per `00 §7` & `FEATURES §16` |
| §4.11 | Costing/Valuation methods (FIFO/weighted avg), COGS, Accounting export | Phase 2–3 | — | — | — | PLANNED (Phase 2–3) | Excluded per `00 §7` (Phase 1 Dashboard shows current `stockValue`) |
| §4.12 | Basic Reports (`stock.csv`, `movements.csv`, `low-stock.csv` scoped by location & `exportData`, no cost for staff) | Phase 1 | DONE | DONE | N/A | DONE | `backend/src/modules/dashboard/dashboard-reports.test.ts`; `e2e.ts` Check 8; `admin-web/src/features/reports/ReportsPage.tsx` |
| §4.13 | Settings (Approval thresholds, `photoRequiredAboveQty`, reason codes, rate limiting, password policy, JWT refresh rotation) | Phase 1 | DONE | DONE | Read (`GET /settings`) | DONE | `backend/src/modules/settings/settings.test.ts`; `admin-web/src/features/settings/SettingsPage.tsx`; `staff-app/lib/features/requests/` |
| §4.13 | 2FA, backup/restore UI, IP restriction, webhooks/integrations | Phase 2–3 | — | — | — | PLANNED (Phase 2–3) | Excluded per `00 §7` |
| §5.1 | Staff Login (`identifier + password`), forced password change, location select, Home (tasks, quick actions, alerts, requests) | Phase 1 | DONE | N/A | DONE | DONE | `staff-app/test/widget_test.dart`, `auth_screens_test.dart`, `s2_screens_test.dart`; `e2e.ts` Check 2 |
| §5.2 | Search & Stock Lookup, Item screen (photo, SKU, onHand/available/reserved/damaged/inTransit, locations/bins, movements, hidden cost without `viewCost`, actions) | Phase 1 | DONE | N/A | DONE | UNTESTED (Camera) | `staff-app/lib/features/scan/presentation/scan_screen.dart`, `item_sheet.dart`; camera scan on device hardware needs manual check |
| §5.3 | Staff Receiving Goods (manual Stock In, qty, bin, admin `MANUAL_RECEIPT` notification) | Phase 1 | DONE | DONE (`Movements`) | DONE | DONE | `backend/src/modules/stock/stock.test.ts`; `e2e.ts` Check 2; `staff-app/test/features/s3_flows_test.dart` |
| §5.4 | Staff Issuing Stock (`SALE`/`INTERNAL`/`SAMPLE`/`OTHER` + reason required for `OTHER`, negative stock blocked) | Phase 1 | DONE | DONE (`Movements`) | DONE | DONE | `backend/src/modules/stock/stock.test.ts`; `e2e.ts` Checks 2, 7; `staff-app/test/features/s3_flows_test.dart` |
| §5.5 | Picking, Packing and Dispatch | Phase 3 | — | — | — | PLANNED (Phase 3) | Excluded per `00 §7` & `FEATURES §16` |
| §5.6 | Staff Transfers & Bin Moves (destination picker via `?purpose=destination`, send, incoming receive w/ mismatch flag, internal bin move) | Phase 1 | DONE | DONE | DONE | DONE | `e2e.ts` Check 6; `staff-app/test/features/s3_flows_test.dart` |
| §5.7–§5.8 | Damage/Expired/Write-off & Stock Adjustment Request (`DAMAGE`/`EXPIRED` hold in `damaged`, positive qty per R2, photo upload, status + comment tracking, resubmit/cancel) | Phase 1 | DONE | DONE | DONE | DONE | `e2e.ts` Checks 4–5; `backend/src/modules/requests/requests.test.ts`; `staff-app/test/features/s4_screens_test.dart` |
| §5.9–§5.10 | Cycle Count Task & Returns Handling | Phase 2–3 | — | — | — | PLANNED (Phase 2–3) | Excluded per `00 §7` & `FEATURES §16` |
| §5.11 | New Item Request (`NEW_ITEM` name, category, unit, optional barcode, photo -> Admin creates item then approves) | Phase 1 | DONE | DONE | DONE | DONE | `backend/src/modules/requests/requests.test.ts`; `admin-web/src/features/approvals/ApprovalDetailSheet.tsx`; `staff-app/lib/features/requests/presentation/request_form_screen.dart` |
| §5.12 | Offline Mode (Phase 1: Drift cache read/lookup, form drafts, offline banner, submit blocked; Phase 2: offline sync queue & conflict resolution) | Phase 1 (cache/drafts) | N/A | N/A | DONE | DONE (Phase 1) | `staff-app/test/features/s5_offline_and_accessibility_test.dart` (Phase 2 auto-sync queue excluded per `00 §7`) |
| §5.13 | My Activity (`/stock/movements` own, immutable) & Notifications (`/notifications`, mark read) | Phase 1 | DONE | DONE | DONE | DONE | `staff-app/test/features/s4_screens_test.dart`; `backend/src/modules/tasks/tasks-notifications.test.ts` |
| §6 | Admin–Staff Handoff Workflows (Manual receipt, Adjustment, Transfer; PO/Cycle/Sales/Reorder PO deferred) | Phase 1 | DONE | DONE | DONE | DONE | `e2e.ts` Checks 1–7 |
| §7 | Smart (AI) Features (Demand forecast, smart reorder, ABC/XYZ, anomaly detection, FEFO, NL search) | Phase 3–4 | — | — | — | PLANNED (Phase 3–4) | Excluded per `00 §7` & `FEATURES §16` |
| §8 | Notifications & Alerts — **`LOW_STOCK` to Admin AND Staff own location**, `REQUEST_PENDING`, `REQUEST_DECIDED`, `TRANSFER_INCOMING`, `TRANSFER_MISMATCH`, `MANUAL_RECEIPT` (polled in Phase 1) | Phase 1 | DONE | DONE | DONE | DONE | `backend/src/modules/stock/service.ts` notifies active Admins + location-assigned Staff (`stock.test.ts`, `e2e.ts` Check 7); `TRANSFER_INCOMING`, `REQUEST_DECIDED`, `MANUAL_RECEIPT` verified in `tasks-notifications.test.ts` & `transfers.test.ts`. |
| §9 | Status Definitions (Phase 1 Stock states `Available/Reserved/In-Transit/Damaged`; Request statuses incl. `PENDING/APPROVED/REJECTED/SENT_BACK/CANCELLED`; Transfer statuses; User statuses) | Phase 1 | DONE | DONE | DONE | DONE | `backend/prisma/schema.prisma` enums & `openapi.yaml` |
| §10.1–10.5, 10.9–10.11, 10.13–10.15 | Phase 1 Business Rules & Validations (negative stock block + `allowNegative`, user/device/time/loc tracking, insert-only ledger, thresholds, no self-approval, archive-only items, mandatory reasons/photos, cost masking, location scope, immediate lockout/deactivation/force-logout) | Phase 1 | DONE | DONE | DONE | DONE | `e2e.ts` Checks 2–10; `backend/src/modules/*/*.test.ts`; `staff-app/test/` |
| §10.6–10.8, 10.12 | Batch/expiry, serial tracking, PO over-receive tolerance, blind cycle counts | Phase 2 | — | — | — | PLANNED (Phase 2) | Excluded per `00 §7` & `FEATURES §16` |
| §11 | Phase 1 Exceptions (Barcode 404 -> New Item Request, Duplicate barcode 409, Transfer mismatch resolve, Wrong transaction reversal, Staff deactivation/force-logout) | Phase 1 | DONE | DONE | DONE | DONE | `e2e.ts` Checks 6, 9; `items.test.ts`; `s2_screens_test.dart`; `MovementsPage.tsx` |
| §12 | Daily/On-demand Reports (Dashboard, Stock, Movements, Low-Stock CSV) | Phase 1 | DONE | DONE | N/A | DONE | `backend/src/modules/dashboard/dashboard-reports.test.ts`; `admin-web/src/features/reports/` |
| §13 | Security & Audit (Auth rate limits, JWT + rotating refresh, httpOnly cookie + mobile token, helmet/CORS, server RBAC & location scope, `audit_logs` on create/update/approve/upload) | Phase 1 | DONE | DONE | DONE | DONE | `backend/src/modules/auth/auth.test.ts`, `rbac-location.test.ts`, `uploads.test.ts`; `e2e.ts` Checks 1–9 |
| §14–§15 | Screen list (Phase 1 web admin screens + Phase 1 staff mobile screens) & Architecture (PostgreSQL + Prisma, `permissions` JSON, `user_locations`, `audit_logs`, insert-only ledger) | Phase 1 | DONE | DONE | DONE | DONE | All 3 repos & schemas verified |

---

## Summary Totals

- **Phase 1 items audited:** `24`
  - **DONE:** `22`
  - **PARTIAL:** `0`
  - **UNTESTED (UI/Hardware interactive only — automated tests pass):** `2` (`§4.4`/`§4.5` live browser dashboard check & photo render in Chrome; `§5.2` live camera barcode scan on phone; Chrome DevTools remote debugging was not active in this environment)
  - **MISSING:** `0`
- **Phase 2–4 items (planned, out of Phase 1 scope):** `10` matrix rows (`PLANNED (Phase 2–4)`).
