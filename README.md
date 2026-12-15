# Smart Inventory Management System

A **multi-location, real-time inventory management system** connecting **warehouse/store floor staff** (on mobile phones) and **administrators/managers** (on a desktop web portal) around a single, tamper-resistant PostgreSQL database.

Whether you are a **business stakeholder, store manager, QA tester, or software engineer**, this document explains **what the project is, why every rule exists, how every screen works, and how to build, run, inspect, and test the entire system from scratch.**

| Component | Folder | Who Uses It | Purpose |
|---|---|---|---|
| **Backend API & Database** | `backend/` | Runs on server or laptop (`:4000`) | Single source of truth for stock counts, immutable ledger, user authentication, 2FA, validations, approvals, notifications, and photo uploads |
| **Admin Web Portal** | `admin-web/` | Store & Warehouse Managers (`:5173`, Desktop Browser) | Manage items, bulk CSV imports, barcode labels, warehouses/bins, users, approval queues, transfers, live alerts, analytics, and CSV reports |
| **Staff Mobile App** | `staff-app/` | Warehouse & Store Floor Staff (Android / iOS) | Scan barcodes (single or continuous), receive/issue stock with 10-second undo, move bins, send/receive transfers, and submit damage/adjustment/new-item requests with photos |

---

## Table of Contents

1. [Project Definition & Business Purpose (Non-Technical Overview)](#1-project-definition--business-purpose-non-technical-overview)
2. [Roles, Permissions & Security Boundaries](#2-roles-permissions--security-boundaries)
3. [Plain-English Glossary of Inventory Concepts](#3-plain-english-glossary-of-inventory-concepts)
4. [Complete Feature & Screen Breakdown](#4-complete-feature--screen-breakdown)
5. [Built-in Business Rules, Safety Checks & Validations](#5-built-in-business-rules-safety-checks--validations)
6. [System Architecture & Repository Structure](#6-system-architecture--repository-structure)
7. [Technical Prerequisites & Toolchain Versions](#7-technical-prerequisites--toolchain-versions)
8. [Quick Start (`./start-all.sh`) & Manual Step-by-Step Build Guide](#8-quick-start-start-allsh--manual-step-by-step-build-guide)
9. [Seeded Demo Accounts & Sample Data](#9-seeded-demo-accounts--sample-data)
10. [Simultaneous End-to-End Testing Guide (Web + Phone + Database)](#10-simultaneous-end-to-end-testing-guide-web--phone--database)
11. [Database Visibility, Viewer Setup & Team Sync](#11-database-visibility-viewer-setup--team-sync)
12. [Automated Quality Checks & CI Verification](#12-automated-quality-checks--ci-verification)
13. [Troubleshooting Common Issues](#13-troubleshooting-common-issues)
14. [Implemented Scope vs. Future Roadmap (Phases 2–4)](#14-implemented-scope-vs-future-roadmap-phases-24)

---

## 1. Project Definition & Business Purpose (Non-Technical Overview)

### What Problem Does This System Solve?
Many growing retail stores and warehouses track inventory using spreadsheets, paper registers, or disconnected apps. That creates five everyday problems:
1. **Ghost Stock & Silent Edits:** Anyone can overwrite a number in a spreadsheet without leaving a trail of *who* changed it, *when*, or *why*.
2. **Negative Stock & Double Counting:** Without strict locking, two staff members tapping "Submit" at the same time—or tapping twice on slow Wi-Fi—can deduct stock twice or push inventory below zero.
3. **Zero Accountability for Damage or Adjustments:** Floor staff might throw away damaged goods or change counts without manager sign-off or photo evidence.
4. **Blind Spots Across Locations:** Head office cannot see what is in **Main Warehouse (`WH-MAIN`)** versus **Store A (`ST-A`)**, or track goods currently sitting on a truck between sites (**In-Transit**).
5. **No Real-Time Alerts:** Managers only find out an item ran out *after* a customer tries to buy it.

### How Smart Inventory Solves It
- **One Ledger, Never Overwritten:** Every stock change writes an **immutable movement row** (`+10`, `-5`, etc.) enforced at the PostgreSQL database level. Current stock must always equal the sum of all recorded movements.
- **Role-Separated Workflow:**
  - **Staff** work fast on mobile: scan a barcode, receive or issue stock, move items between shelf bins, transfer goods between warehouses, or snap a photo to request a write-off/new item.
  - **Admins** control master data on desktop: create items (individually or via bulk CSV), print barcode labels, manage warehouses and staff permissions, review photo-backed requests (**Approve / Reject / Send Back**), resolve transfer mismatches, and export audit reports.
- **Shared Personalization & Live Sync:** Theme preference (`Classic`, `Ocean`, `Teal`, `Lavender`, `Sand`, `Slate`, plus Light/Dark mode) is saved per user in the database so Web and Mobile stay in sync, and live notifications alert the right people within 30 seconds.

---

## 2. Roles, Permissions & Security Boundaries

There are two core roles (**`ADMIN`** and **`STAFF`**), enhanced by granular per-user permission flags:

| Capability | Admin (`ADMIN`) | Staff (`STAFF`) |
|---|---|---|
| **Login Portal** | Admin Web Portal (`admin-web`) *(and optional mobile access)* | Staff Mobile App (`staff-app`) *(blocked from Admin Web routes)* |
| **Two-Factor Authentication (2FA)** | Optional TOTP / recovery-code 2FA setup & challenge on login | Standard login (`identifier + password`) + forced password change on first login |
| **Locations Visible** | **All** active locations across the company | **Only** assigned locations (`UserLocation` mapping) |
| **Cost & Valuation (`costPrice`, `stockValue`)** | Visible by default | **Hidden** by default (`viewCost: false` strips cost fields from API & CSV responses) |
| **Create / Edit / Archive Items & Warehouses** | Full CRUD + Bulk CSV Import + Barcode Label Printing | View catalog & submit **New Item Requests** for Admin approval |
| **Receive / Issue / Bin Move Stock** | Direct ledger entry + Reversal entry | Mobile workflow with 10-second Undo & negative-stock protection |
| **Damage / Expiry / Stock Adjustments** | Direct adjustment or Approve/Reject/Send Back staff requests | Submit request with **mandatory photo proof** (above configurable threshold) |
| **Transfers Between Locations** | Create, Approve (above threshold), Send, Receive, Resolve Mismatches | Send from assigned location, Receive incoming transfers, Flag Mismatches |
| **User Management** | Create users, assign locations/permissions, force password reset, lock/deactivate, force logout | Manage own profile, theme preference, and password |

---

## 3. Plain-English Glossary of Inventory Concepts

- **Location (`WH-MAIN`, `ST-A`):** A physical warehouse or retail store. Stock balances are isolated per location.
- **Bin (`A-01-01`, `S-01-01`):** A specific aisle, rack, or shelf inside a location.
- **SKU (Stock Keeping Unit):** The unique item identifier (for example `SKU-001` for *Cordless Drill 18V*). Duplicates are rejected (`409 DUPLICATE_SKU`).
- **Barcode (`8901234567890`):** Scannable product code. Staff can scan continuously with the phone camera or enter it manually.
- **Stock States (`On Hand`, `Available`, `Reserved`, `In-Transit`, `Damaged`):**
  - *Available:* Ready to sell, issue, or transfer.
  - *Reserved:* Held for a pending transfer or approval so it cannot be double-allocated.
  - *In-Transit:* Sent from a source warehouse and awaiting physical receipt at the destination.
  - *Damaged:* Quarantined stock awaiting write-off/disposal approval.
- **Stock Movement (Ledger):** Permanent audit history (`OPENING`, `IN`, `OUT`, `ADJUSTMENT`, `TRANSFER_OUT`, `TRANSFER_IN`, `BIN_MOVE`, `REVERSAL`) recording who moved how much, when, and why.
- **10-Second Undo (`staff-app`):** After tapping *Receive*, *Issue*, *Move Bin*, or *Transfer Send*, a 10-second countdown gives staff time to cancel accidental taps *before* the request leaves the phone.
- **Idempotency (`Idempotency-Key`):** Prevents accidental double-submits on slow networks—if the same request key is sent twice, the server returns the original result instead of repeating the stock change.

---

## 4. Complete Feature & Screen Breakdown

### Admin Web Portal (`admin-web/`)
1. **Dashboard (`/`)** — Total stock value, active SKU count, stock health breakdown (Healthy / Low / Critical), pending approval queue count, 7-day timezone-aware movement chart, and low-stock table.
2. **Global Search (`Cmd+K` / `Ctrl+K`)** — Instant command-palette lookup across items, SKUs, and barcodes from anywhere in the portal.
3. **Inventory (`/inventory`)** — Searchable catalog with pagination, item create/edit/archive, opening stock, reorder/min/max rules, **Bulk CSV Import** (with live preview & row-level error reporting), and **Barcode Label Printing** (printable SVG label sheets).
4. **Movements (`/movements`)** — Full stock ledger filterable by item, location, and movement type, plus admin direct stock adjustments and ledger-safe reversals.
5. **Approvals (`/approvals`)** — Review staff **Damage / Expiry**, **Adjustment**, and **New Item** requests with uploaded photo inspection; **Approve** (with optional quantity override), **Reject** (comment required), or **Send Back** for correction.
6. **Transfers (`/transfers`)** — Create, approve, track `IN_TRANSIT` shipments, confirm receipt, and resolve `MISMATCH` quantities (`ACCEPT` or `ADJUST_SOURCE`).
7. **Warehouses (`/warehouses`)** — Create/edit warehouses and stores, toggle `allowNegative` stock rules, and manage shelf bins.
8. **Users (`/users`)** — Create Admin/Staff accounts with strict inline validation, assign locations and permission flags, reset passwords, lock/deactivate accounts, and trigger force-logout.
9. **Alerts (`/alerts`) + Header Notification Bell** — Real-time unread badge, dropdown list, mark-read, toast alerts for new arrivals, 30s + window-focus polling, and click-gated browser desktop notifications.
10. **Reports (`/reports`)** — Download location-scoped CSV exports (`stock.csv`, `movements.csv`, `low-stock.csv`) respecting cost-masking permissions.
11. **Settings (`/settings`)** — Organization thresholds (`photoRequiredAboveQty`, `transferApprovalQty`, reason codes), **Admin 2FA setup**, and **6-theme Color Picker** (`Classic`, `Ocean`, `Teal`, `Lavender`, `Sand`, `Slate`) + Dark/Light toggle synced to the user's account.

### Staff Mobile App (`staff-app/`)
1. **Auth & Onboarding** — Login via email, 10-digit Indian mobile number (accepts `+91`, `0`, or bare 10 digits), or username; forced password change on temporary passwords; location selector scoped to assigned sites.
2. **Floating Dock Navigation Bar** — Icons-only floating pill bar with macOS-style finger-drag magnification (`1.4x` active, `1.15x` neighbour), spring animation, tactile haptics, accessible `Semantics` & tooltips, and raised center **Scan** button.
3. **Home (`/home`)** — Active location header, unread **Notification Bell** badge (30s + app-resume polling + live top in-app alert banner), quick shortcuts, low-stock visibility, and recent activity.
4. **Tasks (`/tasks`)** — Pending incoming transfers to receive and open requests needing attention.
5. **Scan (`/scan`)** — Camera barcode/QR scanner with **Continuous Scan Mode**, **Recently Scanned** history strip, flashlight toggle, duplicate-read cooldown, camera permission handling, and manual SKU lookup fallback (plus direct shortcut to *New Item Request* on 404).
6. **Inventory (`/inventory`)** — Paginated, category-filterable, offline-cached stock list opening a slide-up **Item Sheet** with one-tap **Receive**, **Issue**, **Move Bin**, **Transfer Send**, and **Damage / Adjustment Request**.
7. **Profile (`/profile`)** — Role & permission summary, **Switch Location**, **My Requests** (view status, **Resubmit** sent-back requests, **Cancel** pending ones), **My Activity**, **Alerts**, **6-theme Color Picker + Dark Mode**, haptics toggle, **Change Password**, and **Sign Out**.

---

## 5. Built-in Business Rules, Safety Checks & Validations

All critical validations are enforced on the **Backend (`backend/src/lib/validators.ts` & OpenAPI)** as the single source of truth, with matching inline error feedback in **Admin Web** and **Staff App**:

### User & Auth Validation Rules
- **Name:** Letters `A–Z`/`a–z` and single spaces only, trimmed, **2–50 characters**.
- **Phone (Indian Mobile):** Automatically strips spaces, `+91`, or leading `0` before validation; must be **exactly 10 digits** starting with `6–9`; rejects all-same-digit numbers (e.g. `9999999999`); stored as the normalized 10-digit string.
- **Email:** Valid format, normalized to **lowercase**, max **254 characters**.
- **Password:** **8–64 characters** containing at least **1 uppercase letter, 1 lowercase letter, 1 digit, and 1 special character**.
- **Assignments & Duplicates:** `role` and non-empty `locationIds` required; duplicate email or phone returns **`409 Conflict`** (`DUPLICATE_EMAIL` / `DUPLICATE_PHONE`) with clear field-level messages; unknown JSON keys are rejected (`additionalProperties: false`).

### Stock & Form Integrity Rules
- **Negative Stock Protection:** Locations with `allowNegative: false` block any issue/transfer/adjustment that would drop available stock below `0`.
- **Self-Approval Block:** A user cannot approve their own submitted request.
- **Mandatory Reasons & Photo Evidence:** Issuing stock with `OTHER` requires a reason note; damage/write-off/adjustment requests above `photoRequiredAboveQty` require an uploaded image (validated up to `4 MB`).
- **Rate Limiting & Account Lockout:** Auth routes enforce rate limits and brute-force lockout protection; rotating HttpOnly refresh cookies (Web) and secure storage tokens (Mobile) handle session renewal safely.

---

## 6. System Architecture & Repository Structure

```text
+--------------------------+        HTTP / REST + Cookie         +----------------------------------+
|   Admin Web Portal       | <---------------------------------> |   Backend API (Express + TS)     |
|   http://localhost:5173  |     /api/v1/* + Refresh Cookie      |   http://<HOST>:4000/api/v1      |
+--------------------------+                                     |   OpenAPI Validation + Auth      |
                                                                 +-----------------+----------------+
+--------------------------+        HTTP / REST + JWT                              |
|   Staff Mobile App       | <--------------------------------->                   | Prisma ORM
|   (Android / iOS Phone)  |     /api/v1/* + Bearer Token                          v
+--------------------------+                                     +----------------------------------+
                                                                 |   PostgreSQL 16 Database         |
                                                                 |   (Balances, Ledger, Users, etc.)|
                                                                 +----------------------------------+
```

### Repository Layout
- `backend/` — Express + TypeScript API, Prisma schema & 6 migrations (`backend/prisma/`), Vitest suite, `scripts/e2e.ts`, and `prisma/status.ts`.
- `admin-web/` — React 19 + Vite 6 + Tailwind CSS 4 + TanStack Query/Table + Recharts + Vitest/MSW test suite.
- `staff-app/` — Flutter 3.47 + Riverpod 3 + GoRouter 18 + Dio 5 + Drift SQLite offline cache + `mobile_scanner` + offline-bundled `Plus Jakarta Sans` & `JetBrains Mono` fonts.
- `docs/` — OpenAPI 3.0.3 contract ([docs/api/openapi.yaml](docs/api/openapi.yaml)), [VERSIONS.md](docs/VERSIONS.md), [FEATURES_and_WORKFLOW.md](docs/FEATURES_and_WORKFLOW.md), [FEATURE_MATRIX.md](docs/FEATURE_MATRIX.md), and verification reports.
- `start-all.sh` — One-command macOS/Linux startup script for Postgres, migrations, build, Backend, Admin Web, and Android ADB tunnel.

---

## 7. Technical Prerequisites & Toolchain Versions

Recorded in [docs/VERSIONS.md](docs/VERSIONS.md) and enforced by CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)):

| Tool | Expected Version | Used By |
|---|---|---|
| **Node.js** | `v24.18.0` (`.nvmrc` = `24`) | `backend/`, `admin-web/` |
| **npm** | `11.16.0` | `backend/`, `admin-web/` |
| **PostgreSQL** | `16` (Homebrew/native service **or** Docker Compose on port `5432`) | `backend/` |
| **Flutter SDK** | `3.47.5` (`stable`, Dart `3.13.4`) | `staff-app/` |
| **Android Platform Tools (`adb`)** | Required for installing/debugging on Android phones or emulators | `staff-app/` |

> **Wi-Fi Testing Note:** For a physical phone on the same Wi-Fi network, check your computer's LAN IP:
> - **macOS:** `ipconfig getifaddr en0` (e.g. `192.168.1.14`)
> - **Windows:** `ipconfig` → `IPv4 Address` under Wi-Fi adapter
> - **Linux:** `hostname -I`

---

## 8. Quick Start (`./start-all.sh`) & Manual Step-by-Step Build Guide

### Option 1 — One-Command Startup (macOS / Linux)
Once `backend/.env` and `admin-web/.env` exist (see manual steps below), start PostgreSQL, run migrations, seed if empty, build & launch Backend (`:4000`), start Admin Web (`:5173`), and configure `adb reverse` automatically:
```bash
./start-all.sh           # Normal start (seeds automatically only if DB has 0 users)
./start-all.sh --seed    # Force run seed script
./start-all.sh --reset   # Reset database, re-run all migrations & seed cleanly
```

---

### Option 2 — Manual Step-by-Step Build & Run

> **Security rule:** `.env` and `env.json` files are gitignored—never commit secrets or local IPs.

#### 8.1 Start & Prepare PostgreSQL (`:5432`)
Choose **either** Docker Compose **or** local PostgreSQL 16 (never run both on port `5432` at the same time):

- **Docker Compose:**
  ```bash
  docker compose up -d
  ```
- **Local PostgreSQL 16 (e.g. Homebrew `postgresql@16`):**
  ```sql
  CREATE ROLE inventory WITH LOGIN PASSWORD 'inventory';
  CREATE DATABASE inventory OWNER inventory;
  CREATE DATABASE inventory_test OWNER inventory;
  ```

#### 8.2 Build, Migrate, Seed & Start Backend (`:4000`)
1. Create `backend/.env` (from `backend/.env.example`):
   ```dotenv
   DATABASE_URL=postgresql://inventory:inventory@localhost:5432/inventory
   JWT_SECRET=replace-with-a-long-random-secret
   PORT=4000
   CORS_ORIGIN=http://localhost:5173
   UPLOAD_DIR=uploads
   # Use http://localhost:4000 (web only), http://127.0.0.1:4000 (USB adb reverse),
   # http://10.0.2.2:4000 (Android emulator), or http://<YOUR-LAN-IP>:4000 (Wi-Fi phone)
   PUBLIC_URL=http://<YOUR-LAN-IP>:4000
   COMPANY_TIMEZONE=UTC
   ```
2. Install, migrate, seed, build, and start:
   ```bash
   cd backend
   npm ci
   npx prisma migrate deploy
   npm run db:seed
   npm run build
   node dist/server.js
   ```
   *(Use `npm run dev` for hot-reload development.)*
3. Verify health:
   ```bash
   curl -sS http://127.0.0.1:4000/api/v1/health
   # Expected: {"data":{"status":"ok"}}
   ```

#### 8.3 Build & Start Admin Web (`http://localhost:5173`)
1. Create `admin-web/.env` (**include `/api/v1`**):
   ```dotenv
   VITE_API_URL=http://localhost:4000/api/v1
   ```
2. Install, verify production build, and run:
   ```bash
   cd admin-web
   npm ci
   npm run build
   npm run dev
   ```
3. Open **`http://localhost:5173`** in Chrome.

#### 8.4 Build, Install & Run Staff Mobile App (`staff-app/`)
1. Create `staff-app/env.json` (**include `/api/v1`**):
   - **Physical Phone over Wi-Fi:**
     ```json
     {
       "API_URL": "http://<YOUR-LAN-IP>:4000/api/v1"
     }
     ```
   - **Physical Phone over USB (`adb reverse tcp:4000 tcp:4000`):**
     ```json
     {
       "API_URL": "http://127.0.0.1:4000/api/v1"
     }
     ```
   - **Android Emulator:**
     ```json
     {
       "API_URL": "http://10.0.2.2:4000/api/v1"
     }
     ```
2. Check phone connectivity before building:
   ```bash
   adb devices
   adb shell "curl -sS http://<YOUR-LAN-IP>:4000/api/v1/health"
   # Expected: {"data":{"status":"ok"}}
   ```
3. Generate Drift database code and build/install the APK:
   ```bash
   cd staff-app
   flutter pub get
   dart run build_runner build --delete-conflicting-outputs

   # Profile APK (recommended for 60fps UI/UX testing on device):
   flutter build apk --profile --dart-define-from-file=env.json
   adb install -r build/app/outputs/flutter-apk/app-profile.apk

   # Or debug APK for active code iteration:
   flutter build apk --debug --dart-define-from-file=env.json
   adb install -r build/app/outputs/flutter-apk/app-debug.apk
   ```

> **Cleartext HTTP Note:** `debug` and `profile` Android builds allow local HTTP LAN traffic for development/testing, whereas `release` builds require HTTPS.

---

## 9. Seeded Demo Accounts & Sample Data

Running `npm run db:seed` loads deterministic data from [backend/prisma/seed.ts](backend/prisma/seed.ts):

### Default Accounts
| Role | Name | Email | Phone | Password | Assigned Access |
|---|---|---|---|---|---|
| **Admin** | `Pranjal Shah` | `admin@smartinventory.local` | `9800000001` *(or `+919800000001`)* | `Admin@1234` | Full company access (`WH-MAIN` + `ST-A`, approvals, costs, user admin) |
| **Staff** | `Sanyam Gehlot` | `staff@smartinventory.local` | `9876543210` *(or `+919876543210`)* | `Staff@1234` | `WH-MAIN` only (`approvalLimitQty: 5`, `viewCost: false`) |

### Seeded Locations, Bins & Items
- **Locations:** `Main Warehouse (WH-MAIN)` (Bins `A-01-01`, `A-01-02`) and `Store A (ST-A)` (Bin `S-01-01`), both with `allowNegative: false`.
- **20 Catalog Items (`SKU-001` – `SKU-020`):** Includes healthy stock (`SKU-001` *Cordless Drill 18V*, Qty `25`) and pre-seeded low-stock items (`SKU-002` *Safety Helmet*, Qty `3`; `SKU-003` *Insulated Copper Cable 10m*, Qty `2`).

---

## 10. Simultaneous End-to-End Testing Guide (Web + Phone + Database)

Open **`http://localhost:5173`** in Chrome and **`staff-app`** on your phone side-by-side:

1. **Auth, Session Reload & Scoped Permissions:**
   - Log into **Admin Web** (`admin@smartinventory.local` / `Admin@1234`) and press `Cmd+R` / `F5` → session stays logged in via HttpOnly refresh cookie.
   - Log into **Staff App** using phone `9876543210` / `Staff@1234` → only `WH-MAIN` appears (`ST-A` is hidden).
2. **User Validation & Theme Sync:**
   - On **Web → Users → Add User**, verify invalid names (`123`), invalid phone (`1234567890`), weak password, or duplicate email/phone show inline validation / `409` errors.
   - Change theme in **Web → Settings** (e.g. `Ocean`), then refresh **Phone → Profile** → user theme stays synchronized.
3. **Item Creation, CSV Import & Barcode Scan (Web → Phone):**
   - Create `SKU-TEST-100` (Barcode `8909999000100`, Opening Qty `15` at `WH-MAIN`) on Web (or test **CSV Import** & **Print Barcode Label**).
   - Pull-to-refresh **Phone → Inventory** or use **Scan** (camera or manual entry) → verify count is **`15`**.
4. **Receive, 10s Undo, Issue & Negative Stock Lock (Phone → Web):**
   - Tap **Receive `10`**, tap **Undo** during the 10-second countdown → balance remains `15`.
   - Submit **Receive `10`** again and let countdown complete → balance becomes **`25`**.
   - Tap **Issue `5`** → balance becomes **`20`**. Try **Issue `999`** → backend blocks negative stock.
   - Verify **Web → Movements** shows `OPENING (+15)`, `IN (+10)`, and `OUT (-5)`.
5. **Photo Request, Send Back, Approve & Live Notifications (Phone → Web → Phone):**
   - Submit a **Damage / Expiry** request for Qty `2` on Phone with a photo attached.
   - Within 30 seconds, check the **Web Header Notification Bell** for the unread alert; open **Approvals**, verify the photo loads, test **Send Back** → resubmit on Phone → click **Approve** on Web.
   - Within 30 seconds (or on app resume), verify the Phone shows the live **top in-app banner** and unread Home badge, and `SKU-TEST-100` drops to **`18`**.
6. **Bin Move & Inter-Location Transfer:**
   - Move `5` units between `A-01-01` and `A-01-02` (location total stays `18`).
   - Send `4` units from `WH-MAIN` → `ST-A`, receive at `ST-A` on Web → `WH-MAIN` = `14`, `ST-A` = `4` (`18` total).
7. **Database Ledger Reconciliation Check:**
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
   # Expected: (0 rows)
   ```

---

## 11. Database Visibility, Viewer Setup & Team Sync

### Inspect Database Connection, Migrations & Row Counts
```bash
cd backend
npm run db:status
```
This prints the masked `DATABASE_URL` (`host`, `port`, `database`), PostgreSQL server version, local vs. applied Prisma migrations, and live row counts across all tables (`users`, `locations`, `bins`, `items`, `stock_balances`, `stock_movements`, `requests`, `transfers`, `notifications`, `audit_logs`).

### Visual Database Viewers
- **Prisma Studio (built-in):**
  ```bash
  cd backend
  npm run db:studio
  # Opens at http://localhost:5555
  ```
- **TablePlus / DBeaver / pgAdmin:**
  - **Host:** `localhost` | **Port:** `5432` | **Database:** `inventory` | **User:** `inventory` | **Password:** value from `backend/.env` (default `inventory`)

### Important: Each Machine Has Its Own Local Database
`git pull` syncs **source code and Prisma migration files**, **not** live PostgreSQL data rows. Whenever a teammate pulls new commits:
```bash
git pull
cd backend
npx prisma migrate deploy
npm run db:seed   # optional, only for fresh/empty local databases
```

---

## 12. Automated Quality Checks & CI Verification

Run the full test and build suites locally:

### Backend (`backend/`)
```bash
cd backend
npm run lint
npm run typecheck
npm test        # Uses isolated inventory_test DB configured in test setup
npm run build
```
*(With live backend running on `:4000`, run `npx tsx scripts/e2e.ts` for full API-to-PostgreSQL E2E verification.)*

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

## 13. Troubleshooting Common Issues

| Symptom | Likely Cause | Fix |
|---|---|---|
| Phone shows `NETWORK_ERROR` | Wrong LAN IP in `env.json`, missing `/api/v1`, firewall blocking `:4000`, or release APK over HTTP | Verify `staff-app/env.json` ends with `/api/v1`, test `adb shell curl http://<LAN-IP>:4000/api/v1/health`, and use `--debug` or `--profile` locally |
| Photos uploaded from phone are broken on Web | Wrong `PUBLIC_URL` in `backend/.env` | Set `PUBLIC_URL=http://<YOUR-LAN-IP>:4000` (or `http://127.0.0.1:4000` over USB ADB) and restart backend |
| Admin Web logs out on page refresh | `CORS_ORIGIN` or `VITE_API_URL` mismatch | Match `CORS_ORIGIN=http://localhost:5173` in `backend/.env` and `VITE_API_URL=http://localhost:4000/api/v1` in `admin-web/.env` |
| `migrate deploy` / `db:seed` fails | PostgreSQL 16 not running on `:5432` or duplicate Postgres instances | Start either Docker (`docker compose up -d`) or local Postgres (`brew services start postgresql@16`), not both |
| TypeScript error after changing OpenAPI spec | `admin-web/src/api/schema.d.ts` out of sync | Run `cd admin-web && npm run api:types` |
| Notifications work while app is open, not when terminated | Firebase Cloud Messaging (FCM) is not configured | Phase 1 uses 30s + resume polling; add `google-services.json` / `GoogleService-Info.plist` + Firebase Admin credentials to enable closed-app push |

---

## 14. Implemented Scope vs. Future Roadmap (Phases 2–4)

- **Implemented Now (Phase 1 + Enhancements):**
  - Multi-location inventory & immutable PostgreSQL stock ledger
  - Admin Web Portal & Staff Mobile App (Android/iOS)
  - Role-based + location-scoped permissions & cost masking
  - Bulk CSV item import, printable SVG barcode labels, Global Search (`Cmd/Ctrl+K`)
  - Continuous barcode scan mode & recent scans history
  - Admin Two-Factor Authentication (2FA)
  - Synchronized 6-theme Color Picker + Light/Dark mode
  - Real-time polled notifications (Web bell + toasts + click-gated browser alerts; Mobile badge + top banner + resume poll)
  - Strict backend + inline frontend validations & `db:status` / `db:studio` tooling
- **Planned Future Phases (Phases 2–4):**
  - Purchase Orders / RFQ / GRN receiving & supplier portal
  - Sales Order picking, packing, dispatch & customer/supplier returns
  - Blind cycle counting, batch/serial/expiry lot enforcement & FIFO costing
  - Closed-app FCM push notifications & offline background mutation sync queue
  - AI demand forecasting & smart reorder automation

---

## Related Documentation
- [OpenAPI 3.0.3 Contract](docs/api/openapi.yaml)
- [Toolchain Versions](docs/VERSIONS.md)
- [Features & Workflows](docs/FEATURES_and_WORKFLOW.md)
- [Feature Matrix](docs/FEATURE_MATRIX.md)
- [Project Setup & Contract](docs/team/00_PROJECT_SETUP_AND_CONTRACT.md)
- [Device Fix & Performance Log](docs/FIX_LOG.md)
- [Deep-Test Bug Report](docs/BUG_REPORT.md)
- [Final Merge & Verification Report](docs/FINAL_REPORT.md)
