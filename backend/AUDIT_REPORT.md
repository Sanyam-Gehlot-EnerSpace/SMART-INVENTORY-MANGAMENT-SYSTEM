# Backend Audit Report (Pass 2 Complete)

**Scope:** `backend/` audited and verified against `docs/team/00_PROJECT_SETUP_AND_CONTRACT.md`, `01_BACKEND_PRANJAL.md` (provided in prompt), `docs/FEATURES and WORKFLOW.md`, `docs/api/openapi.yaml`, and `04_AUDIT_BACKEND_PRANJAL.md`.
**Audit Mode:** Pass 1 + Pass 2 complete (P1, P2, and P3 fixes implemented with tests and local commits inside `backend/`).

## Note on Contract / Docs Alignment
- `docs/FEATURES and WORKFLOW.md` is now present and all Phase 1 rules in §10 (and §2, §4.5, §4.9, §5.7, §5.8, §9, §11, §13) were verified.
- `docs/api/openapi.yaml` was not modified (strictly editing `backend/` only). Two contract-issue notes for Repo Lead:
  1. `GET /locations` in `openapi.yaml` does not yet list `purpose` query parameter (`R1`); backend handles `?purpose=destination` via pre-OpenAPI-validator middleware in `src/app.ts` so strict query validation remains intact elsewhere.
  2. `POST /stock/in` in `openapi.yaml` omits `"409"` in `responses:`, so `OpenApiValidator` response validation treats `409` on `/stock/in` as an undocumented status (`R10` same-endpoint mismatch is verified on `POST /stock/out`, which declares `409`).

---

## Audit Matrix

| ID | Item | Status | Evidence (file, test) | Severity |
|---|---|---|---|---|
| **R1** | `GET /locations?purpose=destination` returns all active locations to any signed-in user; without it staff see assigned only; sender assigned to source, receiver to destination | DONE | `src/app.ts`, `src/modules/master-data/{repo,service,routes}.ts`, `src/modules/master-data/master-data.test.ts` (verifies active-only destination list for staff, 400 on invalid purpose, and assigned-only without `purpose`), `src/modules/transfers/transfers.test.ts`. | - |
| **R2** | `Request.qtyDelta`: DAMAGE/EXPIRED/WRITE_OFF send positive qty to remove; ADJUSTMENT sends signed diff; NEW_ITEM sends none | DONE | `src/modules/requests/service.ts`, `prisma/migrations/20261214130000_fix_request_qty_delta_r2/migration.sql` (normalizes existing rows; `seed.ts` seeds no requests), `src/modules/requests/requests.test.ts`. | - |
| **R3** | DAMAGE/EXPIRED stay held in `damaged` until decided; cancel releases to available; resubmit replaces held qty | DONE | `src/modules/requests/service.ts`, `src/modules/requests/requests.test.ts` (verifies hold on submit, keep on `SEND_BACK`, changed-qty resubmit `4 -> 2`, release on `REJECT` and `CANCEL`, write-off on `APPROVE`). | - |
| **R4** | `PENDING_APPROVAL` transfer reserves source stock; approve moves to in-transit; reject releases it | DONE | `src/modules/transfers/service.ts`, `src/modules/transfers/transfers.test.ts`. | - |
| **R5** | Mismatch resolve: `ACCEPT` closes as `RECEIVED` recording loss/gain; `ADJUST_SOURCE` returns diff to source and closes as `RECEIVED` | DONE | `src/modules/transfers/service.ts`, `src/modules/transfers/transfers.test.ts`. | - |
| **R6** | `NEW_ITEM`: admin creates item with `POST /items`, then approves request | DONE | `src/modules/requests/service.ts` (links matching admin-created item by barcode or name/category/unit without duplicate creation), `src/modules/requests/requests.test.ts`. | - |
| **R7** | `POST /uploads` returns absolute URL built from `PUBLIC_URL`; random file names; image GETs need no token | DONE | `src/config/env.ts`, `.env.example`, `src/modules/uploads/service.ts`, `src/app.ts`, `src/modules/uploads/uploads.test.ts`. | - |
| **R8** | With `mustChangePassword`, only `/auth/me`, change-password, refresh, and logout work | DONE | `src/middleware/auth.ts`, `src/modules/auth/auth.test.ts` (tests `/auth/me`, `/auth/refresh`, `/auth/logout`, `/auth/change-password`, and `403 PASSWORD_CHANGE_REQUIRED` on other routes). | - |
| **R9** | Web refresh and logout send no body (cookie); mobile sends `{refreshToken}` | DONE | `src/modules/auth/routes.ts`, `src/modules/auth/auth.test.ts`, `src/contract.test.ts` (web cookie refresh + empty-body cookie logout + mobile body tokens). | - |
| **R10** | Same `Idempotency-Key` with different body returns 409 `INVALID_STATE` | DONE | `src/middleware/idempotency.ts`, `src/modules/stock/stock.test.ts` (verifies both same-endpoint `POST /stock/out` body mismatch and cross-endpoint mismatch return `409 INVALID_STATE`). | - |
| **R11** | `movementsByDay` covers last 7 days including today, grouped by company timezone if set, else UTC | DONE | `src/config/env.ts` (`COMPANY_TIMEZONE`), `.env.example`, `src/modules/dashboard/service.ts` (`formatDateInTimeZone`, `getDashboardSummary`), `src/modules/dashboard/dashboard-reports.test.ts`. | - |
| **C4.1** | Every method and path in `00` §6.3 exists with right role/permission; responses pass OpenAPI validation | DONE | `src/contract.test.ts` verifies all `openapi.yaml` routes exist; all 14 test suites run with `OpenApiValidator` request/response validation active. | - |
| **C4.2** | `imageUrl`, `unitSymbol`, `locationName` on `StockLevel` and `?categoryId` on `/stock` | DONE | `src/modules/items/serializer.ts`, `src/modules/stock/service.ts`, `src/modules/stock/stock.test.ts`. | - |
| **C4.3** | Rules R1–R11 and `00` §6.4, each with a test | DONE | Verified across `master-data.test.ts`, `requests.test.ts`, `transfers.test.ts`, `uploads.test.ts`, `auth.test.ts`, `stock.test.ts`, `dashboard-reports.test.ts`. | - |
| **C4.4** | `FEATURES §10`: all Phase 1 business rules | DONE | Checked all 15 rules in `docs/FEATURES and WORKFLOW.md` §10: Phase 1 rules (negative stock block + per-location `allowNegative`, user/device/time/location tracking, append-only ledger + reversal/request corrections, approval limits, no self-approval, archive-only items, mandatory reason codes & photo thresholds, admin-only `systemQty`, cost masking, location scope, immediate lockout/deactivation) implemented and tested; §10.6–10.8 (batch/expiry, serial, PO tolerance) are Phase 2 per §16. | - |
| **C4.5** | Concurrent stock-out, transfer, and approval never go negative or post twice | DONE | `FOR UPDATE` locks on `stock_balances`, `requests`, and `transfers` in `stock/service.ts`, `requests/service.ts`, `transfers/service.ts`; tested in `stock.test.ts`, `transfers.test.ts`, `requests.test.ts`. | - |
| **C4.6** | Ledger cannot be updated or deleted; `available` excludes reserved and damaged | DONE | `stock_movements_no_update_delete` trigger in `20261214120000_init/migration.sql`, `src/middleware/rbac-location.test.ts`, `requests.test.ts`, `transfers.test.ts`. | - |
| **C4.7** | Staff cannot reach other locations or see costs (raw JSON, CSV, movements) | DONE | `items.test.ts`, `stock.test.ts`, `master-data.test.ts`, `dashboard-reports.test.ts` (verifies `stock.csv`, `movements.csv`, `low-stock.csv` location scoping and no cost leakage). | - |
| **C4.8** | Lockout, rate limit, token rotation, force logout, upload type and size limits | DONE | `auth.test.ts`, `users.test.ts`, `uploads.test.ts`. | - |
| **C4.9** | Every create, update, delete, and approval writes an audit log | DONE | `writeAuditLog` in `auth`, `users`, `master-data`, `items`, `settings`, `stock`, `requests`, `transfers`, `uploads`; verified via DB assertions in `users.test.ts`, `stock.test.ts`, `requests.test.ts`, `transfers.test.ts`, `uploads.test.ts`. | - |
| **C4.10** | Fresh database migrate & seed succeed; reachable from phone; web CORS & cookie work | PARTIAL | Migrate, seed, CORS, web cookie refresh, and `0.0.0.0` loopback TCP tested (`global-setup.ts`, `contract.test.ts`); **physical phone over Wi-Fi LAN is UNTESTED** in this environment. | P2 |
| **S5.1** | No TODOs, placeholders, mock data, secrets, or debug logins in shipped code | DONE | Zero TODOs/placeholders/mocks in `src/` and `prisma/`; `src/config/env.ts` fails fast if `NODE_ENV=production` lacks a real `JWT_SECRET`. | - |
| **S5.2** | `git status` shows nothing outside `backend/`, and everything is committed | DONE | All `backend/` changes committed locally in per-group commits; nothing outside `backend/` touched by backend work. | - |

---

## Still UNTESTED and Why
1. **Physical phone reachability over Wi-Fi LAN (`C4.10`)**: `server.ts` binds to `0.0.0.0:4000` and `src/contract.test.ts` verified an HTTP server bound to `0.0.0.0` over loopback TCP (`127.0.0.1`) with `X-Client: mobile`, but no separate physical phone on the local Wi-Fi network was available to test live device-to-PC LAN routing or Windows Firewall port `4000` rules.
