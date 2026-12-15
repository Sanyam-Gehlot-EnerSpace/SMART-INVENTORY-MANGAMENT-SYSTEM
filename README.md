# Smart Inventory Management System

A multi-location inventory management system connecting warehouse floor staff and office administrators in real time across three components:

| Component | Folder | Who Uses It | Purpose |
|---|---|---|---|
| **Backend API & Database** | `backend/` | Runs on server / laptop | Single source of truth for inventory counts, user security, validations, approvals, and photo uploads |
| **Admin Web Portal** | `admin-web/` | Store & Warehouse Managers (Desktop Browser) | Create items/users/warehouses, approve staff requests, monitor alerts, view analytics & audit logs |
| **Staff Mobile App** | `staff-app/` | Warehouse & Store Staff (Android / iOS Phone) | Scan barcodes, receive/issue stock, move bins, transfer between sites, and submit damage/adjustment requests |

---

## Table of Contents

1. [Plain-English Guide (For Non-Technical Readers)](#1-plain-english-guide-for-non-technical-readers)
2. [How Every Part Works Together (System Architecture)](#2-how-every-part-works-together-system-architecture)
3. [What Is Included in Both Apps](#3-what-is-included-in-both-apps)
4. [Technical Prerequisites & Toolchain Versions](#4-technical-prerequisites--toolchain-versions)
5. [Step-by-Step Build & Run Guide (Full Local Stack)](#5-step-by-step-build--run-guide-full-local-stack)
6. [Seeded Test Accounts & Sample Data](#6-seeded-test-accounts--sample-data)
7. [Step-by-Step Simultaneous Testing Guide (Web + Phone + Backend Validations)](#7-step-by-step-simultaneous-testing-guide-web--phone--backend-validations)
8. [Automated Quality Checks & End-to-End Verification](#8-automated-quality-checks--end-to-end-verification)
9. [Database Visibility, Viewer Setup & Team Sync](#9-database-visibility-viewer-setup--team-sync)
10. [Troubleshooting Common Setup Issues](#10-troubleshooting-common-setup-issues)
11. [Known Phase 1 Scope Limits](#11-known-phase-1-scope-limits)

---

## 1. Plain-English Guide (For Non-Technical Readers)

If you are reviewing, managing, or testing this product without a coding background, here is what the terms in the app mean:

- **Location (`WH-MAIN`, `ST-A`):** A physical warehouse or retail store. Stock is tracked separately at each location.
- **Bin (`A-01-01`, `S-01-01`):** A specific shelf, aisle, or rack inside a location.
- **SKU (Stock Keeping Unit):** The unique item code (for example `SKU-001` for *Cordless Drill 18V*). Two items cannot share the same SKU.
- **Barcode (`8901234567890`):** The scannable number on a product label. Staff can scan it with the phone camera or type it manually.
- **Stock Movement (Ledger):** Every time stock enters, leaves, moves bins, or transfers, the backend records an immutable history entry (`+10`, `-5`, etc.) instead of silently overwriting numbers. Current stock must always equal the sum of all recorded movements.
- **Receive Stock (`Stock In`):** Adding newly arrived goods to a warehouse.
- **Issue Stock (`Stock Out`):** Taking goods out of a warehouse for use, sale, or dispatch.
- **Negative Stock Protection:** Warehouses are configured (`allowNegative: false`) so staff cannot issue more units than are actually in stock. The backend automatically blocks invalid deductions.
- **10-Second Undo (Staff App):** When a staff member taps *Receive*, *Issue*, *Bin Move*, or *Transfer Send*, a 10-second countdown appears so accidental taps can be cancelled before reaching the server.
- **Idempotency (Double-Tap Protection):** Even if someone taps *Submit* or *Approve* twice on slow Wi-Fi, the server uses a unique request key (`Idempotency-Key`) to ensure the stock change happens **only once**.
- **Approval Request:** Staff cannot silently delete damaged stock or invent new items on their own. They submit a *Damage / Expiry*, *Adjustment*, or *New Item* request (with photo proof where required), and an Admin approves, rejects, or sends it back for edits on the Web Portal.

---

## 2. How Every Part Works Together (System Architecture)

```text
+--------------------------+          HTTP / REST + Cookie          +---------------------------------+
|   Admin Web Portal       | <------------------------------------> |   Backend API (Express + TS)    |
|   http://localhost:5173  |     /api/v1/* + Refresh Cookie        |   http://<HOST>:4000/api/v1     |
+--------------------------+                                        |   OpenAPI Validation + Auth     |
                                                                    +----------------+----------------+
+--------------------------+          HTTP / REST + JWT                              |
|   Staff Mobile App       | <------------------------------------>                  | Prisma ORM
|   (Android / iOS Phone)  |     /api/v1/* + Bearer Token                            v
+--------------------------+                                        +---------------------------------+
                                                                    |   PostgreSQL 16 Database        |
                                                                    |   (Balances, Ledger, Users)     |
                                                                    +---------------------------------+
```

### Core Technologies
- **`backend/`:** Node.js `v24.18.0`, TypeScript `5.8`, Express `4`, Prisma `6`, PostgreSQL `16`, OpenAPI `3.0.3` request/response validator (`express-openapi-validator`), Argon2 password hashing, JWT access + HttpOnly refresh tokens, Multer image uploads.
- **`admin-web/`:** React `19`, TypeScript `5.8`, Vite `6`, Tailwind CSS `4`, TanStack Query `5`, TanStack Table `8`, React Hook Form + Zod, Recharts.
- **`staff-app/`:** Flutter `3.47.5` / Dart `3.13.4`, Riverpod `3`, GoRouter `18`, Dio `5`, Drift local SQLite cache & drafts, `mobile_scanner` barcode/QR scanner, `image_picker`, offline-bundled `Plus Jakarta Sans` & `JetBrains Mono` fonts.
- **Contract (`docs/api/openapi.yaml`):** Shared API specification validated on both backend requests and frontend generated types (`admin-web/src/api/schema.d.ts`).

---

## 3. What Is Included in Both Apps

### Admin Web Portal (`admin-web/`)
All top-level screens available in the web sidebar:
1. **Dashboard (`/`)** — Real-time overview metrics, low-stock highlights, and activity snapshots.
2. **Inventory (`/inventory`)** — Full item catalog, SKU/barcode search, opening stock setup, reorder/min/max thresholds, and item creation/editing.
3. **Movements (`/movements`)** — Audit trail ledger of every stock change (`OPENING`, `IN`, `OUT`, adjustments, transfers) plus admin stock operations.
4. **Approvals (`/approvals`)** — Review staff **Damage/Expiry**, **Adjustment**, and **New Item** requests (including attached photos) and **Approve**, **Reject**, or **Send Back**.
5. **Transfers (`/transfers`)** — Create, monitor, approve, or receive inter-location stock transfers.
6. **Warehouses (`/warehouses`)** — Manage warehouses, stores, active status, negative-stock policy, and shelf bins.
7. **Users (`/users`)** — Create Admin/Staff accounts, assign locations, set approval/cost permissions, reset passwords, or unlock/deactivate users.
8. **Alerts (`/alerts`)** — System and low-stock notifications.
9. **Reports (`/reports`)** — Inventory valuation, stock movement summaries, and CSV exports.
10. **Settings (`/settings`)** — Organization settings and defaults.

### Staff Mobile App (`staff-app/`)
Bottom navigation bar (5 tabs) plus task workflows:
- **Home (`/home`)** — Selected location summary, quick shortcuts, low-stock and alert visibility, recent activity.
- **Tasks (`/tasks`)** — Pending transfers to receive, open requests needing attention, and quick operational entry points.
- **Scan (`/scan`)** — Raised center scan button with live camera barcode/QR scanning, duplicate-read cooldown, flashlight/manual SKU fallback, and instant lookup.
- **Inventory (`/inventory`)** — Searchable, category-filterable stock list for the active warehouse with slide-up **Item Sheet** actions (*Receive*, *Issue*, *Move Bin*, *Damage/Adjust*).
- **Profile (`/profile`)** — User role & permissions, **Switch Location**, **My Requests** (resubmit/cancel), **Activity** log, **Alerts**, dark/light theme & haptics settings, and **Sign Out**.

---

## 4. Technical Prerequisites & Toolchain Versions

Recorded in [docs/VERSIONS.md](docs/VERSIONS.md) and enforced by CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)):

| Tool | Expected Version | Used By |
|---|---|---|
| **Node.js** | `v24.18.0` (`.nvmrc` = `24`) | `backend/`, `admin-web/` |
| **npm** | `11.16.0` | `backend/`, `admin-web/` |
| **PostgreSQL** | `16` (Docker Compose or local install on port `5432`) | `backend/` |
| **Flutter SDK** | `3.47.5` (`stable` channel, Dart `3.13.4`) | `staff-app/` |
| **Android Platform Tools (`adb`)** | Required if installing/testing on a physical Android phone or emulator | `staff-app/` |

> **Important:** Make sure your laptop and your physical Android phone are connected to the **same Wi-Fi network**, and note your laptop's local LAN IP address:
> - **macOS:** `ipconfig getifaddr en0` (example: `192.168.1.14`)
> - **Windows:** `ipconfig` → look for `IPv4 Address` under Wireless LAN adapter Wi-Fi
> - **Linux:** `hostname -I`

---

## 5. Step-by-Step Build & Run Guide (Full Local Stack)

> Follow steps **5.1 → 5.4** in order. Every `.env` and `env.json` file is gitignored—never commit secrets or local IPs.

### 5.1 Start & Prepare PostgreSQL (`:5432`)

**Option A — Using Docker (Recommended):**
```bash
docker compose up -d
```
This runs `postgres:16` with user `inventory`, password `inventory`, and database `inventory` on port `5432`.

**Option B — Local PostgreSQL 16 (No Docker):**
Ensure PostgreSQL 16 is running on `localhost:5432` and create the `inventory` role plus both databases (one for runtime, one isolated database for automated tests):
```sql
CREATE ROLE inventory WITH LOGIN PASSWORD 'inventory';
CREATE DATABASE inventory OWNER inventory;
CREATE DATABASE inventory_test OWNER inventory;
```

---

### 5.2 Build, Migrate, Seed & Start the Backend (`:4000`)

1. Create `backend/.env` (copy from `backend/.env.example` and adjust `PUBLIC_URL`):
   ```dotenv
   DATABASE_URL=postgresql://inventory:inventory@localhost:5432/inventory
   JWT_SECRET=replace-with-a-long-random-secret
   PORT=4000
   CORS_ORIGIN=http://localhost:5173
   UPLOAD_DIR=uploads
   # Use http://localhost:4000 for web-only, http://10.0.2.2:4000 for Android emulator,
   # or http://<YOUR-LAN-IP>:4000 (e.g. http://192.168.1.14:4000) so the phone can load uploaded photos:
   PUBLIC_URL=http://<YOUR-LAN-IP>:4000
   COMPANY_TIMEZONE=UTC
   ```

2. Install dependencies, apply database migrations, load initial seed data, build TypeScript, and start the server:
   ```bash
   cd backend
   npm ci
   npx prisma migrate deploy
   npm run db:seed
   npm run build
   node dist/server.js
   ```
   *(For hot-reload development instead of `npm run build && node dist/server.js`, run `npm run dev`.)*

3. **Verify backend health:**
   ```bash
   curl -sS http://localhost:4000/api/v1/health
   # Expected: {"data":{"status":"ok"}}
   ```

---

### 5.3 Build & Start Admin Web (`http://localhost:5173`)

1. Create `admin-web/.env` (**note the `/api/v1` suffix**):
   ```dotenv
   VITE_API_URL=http://localhost:4000/api/v1
   ```

2. Install dependencies, verify production build, and start the dev server:
   ```bash
   cd admin-web
   npm ci
   npm run build
   npm run dev
   ```

3. Open **`http://localhost:5173`** in your desktop browser (Chrome recommended).

---

### 5.4 Build, Install & Run Staff Mobile App (`staff-app/`)

1. Create `staff-app/env.json` (**note the `/api/v1` suffix**):
   - **Physical Android phone on same Wi-Fi:**
     ```json
     {
       "API_URL": "http://<YOUR-LAN-IP>:4000/api/v1"
     }
     ```
     *(Example: `"http://192.168.1.14:4000/api/v1"`)*
   - **Android Emulator:**
     ```json
     {
       "API_URL": "http://10.0.2.2:4000/api/v1"
     }
     ```

2. Verify your phone can reach the backend before building the app:
   ```bash
   adb devices
   adb shell "curl -sS http://<YOUR-LAN-IP>:4000/api/v1/health"
   # Expected: {"data":{"status":"ok"}}
   ```
   *(If this times out on Wi-Fi, allow incoming TCP port `4000` in your macOS/Windows firewall or confirm both devices are on the same network without AP isolation.)*

3. Install Flutter packages, generate Drift database code, and build + install the APK:
   ```bash
   cd staff-app
   flutter pub get
   dart run build_runner build --delete-conflicting-outputs
   ```
   - **Debug build (fast iteration):**
     ```bash
     flutter build apk --debug --dart-define-from-file=env.json
     adb install -r build/app/outputs/flutter-apk/app-debug.apk
     ```
   - **Profile build (recommended for testing real UI smoothness & scroll FPS):**
     ```bash
     flutter build apk --profile --dart-define-from-file=env.json
     adb install -r build/app/outputs/flutter-apk/app-profile.apk
     ```
   - **Launch directly:**
     ```bash
     flutter run --profile --dart-define-from-file=env.json
     ```

> **Android Cleartext HTTP Security Note:** Both `debug` and `profile` Android manifests allow local HTTP LAN calls (`http://192.168.x.x:4000`) for testing, while `release` builds strictly require `https://`.

---

## 6. Seeded Test Accounts & Sample Data

Running `npm run db:seed` loads deterministic data from [backend/prisma/seed.ts](backend/prisma/seed.ts):

### Default Login Credentials
| Role | Email | Phone | Password | Assigned Locations |
|---|---|---|---|---|
| **Admin** (`Pranjal Shah`) | `admin@smartinventory.local` | `+919800000001` | `Admin@1234` | Full access (all locations, approvals, costs, user admin) |
| **Staff** (`Sanyam Gehlot`) | `staff@smartinventory.local` | `+919876543210` | `Staff@1234` | `WH-MAIN` (Main Warehouse only, `approvalLimitQty: 5`, `viewCost: false`) |

### Seeded Locations & Bins
- **Main Warehouse (`WH-MAIN`)** — Type: `WAREHOUSE`, `allowNegative: false`, Bins: `A-01-01`, `A-01-02`
- **Store A (`ST-A`)** — Type: `STORE`, `allowNegative: false`, Bin: `S-01-01`

### Sample Catalog Items (20 Seeded Items: `SKU-001` to `SKU-020`)
- `SKU-001` — *Cordless Drill 18V* (Barcode `8901234567890`, Opening Qty `25`, Reorder `10`)
- `SKU-002` — *Safety Helmet* (Barcode `8901234567891`, Opening Qty `3`, **already Low Stock** `< 10`)
- `SKU-003` — *Insulated Copper Cable 10m* (Barcode `8901234567892`, Opening Qty `2`, **already Low Stock** `< 10`)

---

## 7. Step-by-Step Simultaneous Testing Guide (Web + Phone + Backend Validations)

Open **`http://localhost:5173`** on your computer and **`staff-app`** on your phone side-by-side. Follow this end-to-end checklist in order to prove both UIs, backend business rules, and PostgreSQL integrity work together.

### Test 1 — Login, Browser Reload & Security Boundaries
1. **Admin Web:** Sign in with `admin@smartinventory.local` / `Admin@1234`, then press **`Cmd+R` / `F5`** to reload the browser.
   - **Pass Criteria:** You remain logged in (verified HttpOnly refresh cookie).
2. **Staff App:** Sign in with `staff@smartinventory.local` / `Staff@1234`.
   - **Pass Criteria:** Only **Main Warehouse (`WH-MAIN`)** appears in location selection; **Store A (`ST-A`)** is restricted by backend permissions.
3. **Forced Password Change (Web → App):**
   - On **Web → Users → Add User**, create a new `STAFF` account (e.g. `staff2@smartinventory.local`), assign `WH-MAIN`, and set a temporary password.
   - On **Phone**, sign out (**Profile → Sign Out**) and sign in as `staff2@smartinventory.local`.
   - **Pass Criteria:** Backend enforces `403 PASSWORD_CHANGE_REQUIRED` until a new password is saved; weak passwords are rejected.
4. **Offline Token Preservation:**
   - Enable Airplane Mode on the phone, close & reopen `staff-app`, then turn Wi-Fi back on.
   - **Pass Criteria:** The app displays an offline banner without erasing your login session.

---

### Test 2 — Item Creation, Opening Stock & Duplicate SKU Validation (Web → App)
1. **Web → Inventory → Add Item:**
   - SKU: `SKU-TEST-100`
   - Barcode: `8909999000100`
   - Name: `Test Safety Valve`
   - Location: **Main Warehouse (`WH-MAIN`)**, Opening Quantity: `15`
   - Save.
2. **Duplicate SKU Validation:**
   - Click **Add Item** again and try creating another item with SKU `SKU-TEST-100`.
   - **Pass Criteria:** Backend rejects with `409 DUPLICATE_SKU`; only one `SKU-TEST-100` exists.
3. **Verify on Phone:**
   - Open **Inventory** and pull down to refresh -> search `SKU-TEST-100` -> confirm count is **`15`**.
   - Open **Scan** -> tap manual SKU entry -> verify keyboard does not get covered by the bottom bar -> look up `SKU-TEST-100` (or scan printed barcode `8909999000100`).

---

### Test 3 — Stock Receive, 10s Undo, Issue & Negative-Stock Lock (App → Web)
1. **Receive Stock (`+10`) + Test 10s Undo:**
   - On **Phone**, open `SKU-TEST-100` → **Receive**, enter `10`, tap Submit, then tap **Undo** within 10 seconds -> confirm balance remains `15`.
   - Submit **Receive `10`** again and let the 10s timer complete.
   - **Pass Criteria:** Balance becomes **`25`**.
2. **Issue Stock (`-5`):**
   - Open `SKU-TEST-100` → **Issue**, submit quantity `5`, wait for commit.
   - **Pass Criteria:** Balance becomes **`20`**.
3. **Negative Stock Validation (`allowNegative: false`):**
   - Try to **Issue `999`** on `SKU-TEST-100`.
   - **Pass Criteria:** Backend blocks the operation (insufficient stock error) and balance stays **`20`**.
4. **Cross-Check on Web:**
   - Open **Web → Inventory** and **Web → Movements**.
   - **Pass Criteria:** `SKU-TEST-100` shows **`20`** and ledger rows show `OPENING (+15)`, `IN (+10)`, and `OUT (-5)`.

---

### Test 4 — Photo Upload, Approval Request, Send Back & Approve (App → Web → App)
1. **Photo Requirement Validation:**
   - On **Phone → Profile / Tasks / Item Sheet → Damage / Expiry Request**, select `SKU-TEST-100`, enter damaged quantity `2`, leave photo empty, and try to submit.
   - **Pass Criteria:** App validation blocks submission until a photo is attached.
2. **Submit with Photo:**
   - Attach a camera/gallery photo and submit Damage Qty `2`.
   - **Pass Criteria:** Appears in **Profile → My Requests** as **`PENDING`** (`WH-MAIN` stock stays `20` until approved).
3. **Send Back & Resubmit Flow:**
   - On **Web → Approvals**, open the request, confirm the uploaded photo loads cleanly (tests `PUBLIC_URL`), click **Send Back** with a reason.
   - On **Phone → Profile → My Requests**, open the returned request → **Resubmit**, adjust note, and submit again.
4. **Approve on Web:**
   - Back on **Web → Approvals**, open the resubmitted request and click **Approve**.
   - **Pass Criteria:** Status turns **`APPROVED`** and `SKU-TEST-100` drops from `20` to **`18`**.
5. **Confirm Sync on Phone:**
   - Pull to refresh **My Requests**, **Alerts** (tap unread alert to mark read), and **Inventory** -> `SKU-TEST-100` now displays **`18`**.

---

### Test 5 — Bin Move & Inter-Location Transfer (Phone ↔ Web)
1. **Bin Move:**
   - On **Phone**, open `SKU-TEST-100` → **Move Bin**, move `5` units from `A-01-01` to `A-01-02`.
   - **Pass Criteria:** Location total stays `18`; bin breakdown updates.
2. **Inter-Location Transfer (`WH-MAIN` → `ST-A`):**
   - On **Phone** (or **Web → Transfers**), send Qty `4` of `SKU-TEST-100` from **Main Warehouse (`WH-MAIN`)** to **Store A (`ST-A`)**.
   - On **Web → Transfers** (or in the app signed in as Admin on `ST-A`), receive/complete the transfer at `ST-A`.
   - **Pass Criteria:** `WH-MAIN` drops from `18` to **`14`**, and `ST-A` gains **`4`** (`14 + 4 = 18` total company stock preserved).

---

### Test 6 — Verify Database Ledger Reconciliation (Zero Balance Drift)
Run this SQL query against PostgreSQL after finishing manual testing. Every single balance row must equal the exact sum of its movement ledger entries:

```bash
psql postgresql://inventory:inventory@localhost:5432/inventory -c "
SELECT i.sku, l.code AS location, sb.quantity AS balance,
       COALESCE(SUM(sm.\"qtyDelta\"), 0) AS ledger_sum,
       (sb.quantity - COALESCE(SUM(sm.\"qtyDelta\"), 0)) AS diff
FROM stock_balances sb
JOIN items i ON i.id = sb.\"itemId\"
JOIN locations l ON l.id = sb.\"locationId\"
LEFT JOIN stock_movements sm ON sm.\"itemId\" = sb.\"itemId\" AND sm.\"locationId\" = sb.\"locationId\"
GROUP BY i.sku, l.code, sb.quantity
HAVING sb.quantity <> COALESCE(SUM(sm.\"qtyDelta\"), 0);
"
```
**Pass Criteria:** Query returns **`(0 rows)`**.

---

## 8. Automated Quality Checks & End-to-End Verification

Run all local CI and integration checks cleanly across all three workspaces:

### Backend (`backend/`)
> Always run backend tests against the separate `inventory_test` database so local runtime data in `inventory` is untouched.
```bash
cd backend
npm run lint
npm run typecheck
DATABASE_URL="postgresql://inventory:inventory@localhost:5432/inventory_test" \
JWT_SECRET="ci-test-secret" \
NODE_ENV="test" \
npm test
npm run build
```

With the real backend running on port `4000` and `inventory` migrated/seeded, run the automated live cross-app E2E suite (covers auth, stock operations, idempotency, photo uploads, approvals, transfers, and full DB balance-vs-ledger reconciliation):
```bash
cd backend
npx tsx scripts/e2e.ts
```

### Admin Web (`admin-web/`)
```bash
cd admin-web
npm run api:types && git diff --exit-code src/api/schema.d.ts
npm run lint
npm run typecheck
npm test
npm run build
```

### Staff Mobile App (`staff-app/`)
```bash
cd staff-app
flutter analyze
flutter test
```

---

## 9. Database Visibility, Viewer Setup & Team Sync

### Check Which PostgreSQL Instance & Migration Status Is Active
Run from `backend/`:
```bash
cd backend
npm run db:status
```
This prints the masked `DATABASE_URL` (`host`, `port`, `database`), the connected PostgreSQL server version, local vs. applied Prisma migrations, and live row counts for every core table.

> **Avoid duplicate PostgreSQL servers on port `5432`:** Use **either** local Homebrew PostgreSQL (`brew services start postgresql@16`) **or** Docker Compose (`docker compose up -d`), not both simultaneously on port `5432`.

### Connect with Prisma Studio or TablePlus
- **Prisma Studio (built-in browser viewer):**
  ```bash
  cd backend
  npm run db:studio
  ```
  Opens at `http://localhost:5555` with browse/filter access to every table (`users`, `items`, `stock_balances`, `stock_movements`, `notifications`, etc.).
- **TablePlus / pgAdmin / DBeaver:**
  - **Host:** `localhost`
  - **Port:** `5432`
  - **Database:** `inventory`
  - **User:** `inventory`
  - **Password:** value from your local `backend/.env` (default local dev setup uses `inventory`)

### Important: Each Machine Has Its Own Local Database
`git pull` syncs **source code and Prisma migration files**, **not** live PostgreSQL rows. Each developer laptop runs its own isolated local database:
1. Pull latest code & schema changes:
   ```bash
   git pull
   ```
2. Apply any new migrations and regenerate Prisma Client:
   ```bash
   cd backend
   npx prisma migrate deploy
   ```
3. *(Optional, for fresh/empty local DBs)* Load sample catalog & demo accounts:
   ```bash
   npm run db:seed
   ```

---

## 10. Troubleshooting Common Setup Issues

| Symptom | Likely Cause | Fix |
|---|---|---|
| Phone login hangs or shows `NETWORK_ERROR` | Wrong IP in `staff-app/env.json`, missing `/api/v1`, firewall blocking port `4000`, or release APK over HTTP | Confirm `staff-app/env.json` uses `http://<LAN-IP>:4000/api/v1`, verify `adb shell curl http://<LAN-IP>:4000/api/v1/health`, and use `--debug` or `--profile` locally |
| Photos uploaded from phone show broken image on Web | `backend/.env` has wrong `PUBLIC_URL` or uploads directory not writable | Set `PUBLIC_URL=http://<YOUR-LAN-IP>:4000` (or `http://localhost:4000` for web-only testing) and restart backend |
| Admin Web reloads and logs you out | `CORS_ORIGIN` mismatch or missing `/api/v1` in `VITE_API_URL` | Set `CORS_ORIGIN=http://localhost:5173` in `backend/.env` and `VITE_API_URL=http://localhost:4000/api/v1` in `admin-web/.env` |
| `prisma migrate deploy` / seed fails | PostgreSQL 16 not running on `:5432` or missing `inventory` user/DB | Start `docker compose up -d` or create `inventory` user & DB locally |
| `admin-web` build complains about API types after contract edit | `src/api/schema.d.ts` out of sync with `docs/api/openapi.yaml` | Run `cd admin-web && npm run api:types` |

---

## 11. Known Phase 1 Scope Limits

- **Out of Phase 1 scope (planned Phases 2–4):** Purchase Orders / GRN receiving, Sales Order pick/pack/dispatch, blind cycle counting, supplier/customer returns, batch/serial/expiry lot enforcement, 2FA, background offline sync queue (Drafts + cache work offline, submissions require connectivity), push notifications (alerts poll in Phase 1), and AI demand forecasting.
- **Production Transport Security:** Release mobile builds disallow cleartext HTTP; deploy behind HTTPS before distributing production APKs/IPAs.

---

## Related Documentation
- [OpenAPI 3.0.3 Contract](docs/api/openapi.yaml)
- [Toolchain Versions](docs/VERSIONS.md)
- [Features & Workflows](docs/FEATURES_and_WORKFLOW.md)
- [Feature Matrix](docs/FEATURE_MATRIX.md)
- [Deep-Test Bug Report](docs/BUG_REPORT.md)
- [Final Merge & Verification Report](docs/FINAL_REPORT.md)
