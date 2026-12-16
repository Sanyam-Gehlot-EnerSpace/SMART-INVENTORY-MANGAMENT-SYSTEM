# Smart Inventory Management System — Setup, Git Rules, Shared Contract

Read by **all three developers**. This file plus your role file is your brief.
Only the **Repo Lead** (Macbook owner) edits this file.

## 1. Stack, owners, folders

| Folder | Stack | Owner | Branch |
|---|---|---|---|
| `backend/` | Node 24 LTS, TypeScript, Express, Prisma, PostgreSQL 16 | Pranjal Shah | `feat/backend` |
| `admin-web/` | React, TypeScript, Vite, Tailwind | Ugam Shah | `feat/admin-web` |
| `staff-app/` | Flutter | Sanyam Gehlot | `feat/staff-app` |
| `docs/`, `.github/`, root files | shared, frozen after setup | Repo Lead | `main` |

```
smart-inventory/
├─ backend/  admin-web/  staff-app/
├─ docs/
│  ├─ FEATURES_and_WORKFLOW.md
│  ├─ design/DESIGN.md              (ADMIN_UI_UX.md, renamed: the mobile spec refers to DESIGN.md)
│  ├─ design/DESIGN_STAFF_MOBILE.md
│  ├─ team/00..03 *.md
│  └─ api/openapi.yaml              (generated in setup from section 6)
├─ .github/workflows/ci.yml  .github/pull_request_template.md
├─ .gitattributes  .editorconfig  .gitignore  .nvmrc  docker-compose.yml  README.md
```

## 2. Setup on the Macbook (Repo Lead, once)

Install Git, Node 24, Flutter (stable), Docker Desktop. Then:

1. Create `smart-inventory/`, place the documents as shown above, run the Setup Prompt.
2. The setup must produce:
   - `backend/`: package.json with all dependencies from `01`, `GET /api/v1/health`, `.env.example`.
   - `admin-web/`: Vite React-TS app with all dependencies from `02`, `.env.example`.
   - `staff-app/`: `flutter create --org com.smartinventory --project-name staff_app --platforms=android,ios staff-app`, dependencies from `03`, `env.example.json`.
   - `docs/api/openapi.yaml` (**OpenAPI 3.0.3**, not 3.1) covering every endpoint and type in section 6, with examples so the mock server returns realistic data.
   - `docs/VERSIONS.md`: exact output of `node -v`, `npm -v`, `flutter --version`.
   - Committed lockfiles: `package-lock.json` (both), `pubspec.lock`.
3. Root files:

`.gitattributes` (prevents Mac/Windows line-ending conflicts; commit it **first**)
```
* text=auto eol=lf
*.bat text eol=crlf
*.cmd text eol=crlf
*.ps1 text eol=crlf
*.png binary
*.jpg binary
*.ttf binary
*.jar binary
```
`.gitignore`: `node_modules/ dist/ build/ coverage/ .env .env.local env.json .dart_tool/ *.g.dart *.freezed.dart .DS_Store Thumbs.db uploads/`
`.editorconfig`: UTF-8, LF, 2-space indent, final newline.
`.nvmrc`: `24`
`docker-compose.yml`: `postgres:16`, port 5432, user/password/db = `inventory`, named volume.

4. `.github/workflows/ci.yml` must contain these jobs, triggered on `pull_request` and pushes to `main`:
   - `backend`: npm ci, lint, typecheck, test (with a postgres service), build
   - `admin-web`: npm ci, lint, typecheck, test, build
   - `staff-app`: flutter pub get, build_runner, analyze, test (same Flutter version as VERSIONS.md)
   - `ownership` (PRs only, checkout with `fetch-depth: 0`):
```yaml
      - name: Branch may only touch its own folder
        env:
          HEAD: ${{ github.head_ref }}
          BASE: ${{ github.base_ref }}
        run: |
          case "$HEAD" in
            feat/backend*)   DIR=backend/ ;;
            feat/admin-web*) DIR=admin-web/ ;;
            feat/staff-app*) DIR=staff-app/ ;;
            *) echo "Unknown branch name: $HEAD"; exit 1 ;;
          esac
          BAD=$(git diff --name-only "origin/$BASE...HEAD" | grep -v "^$DIR" || true)
          if [ -n "$BAD" ]; then echo "Files outside $DIR:"; echo "$BAD"; exit 1; fi
```

5. Push:
```bash
git init -b main
git add .gitattributes && git commit -m "chore: line endings"
git add . && git commit -m "chore: project foundation"
git remote add origin <repo-url> && git push -u origin main
```
6. On GitHub: add collaborators; in Settings → General allow **only "Create a merge commit"** (squash/rebase merging causes repeat conflicts on long-lived branches). Protect `main` against force pushes if your plan allows it (free private repos do not enforce this).

**Handoff gate:** teammates clone only after CI is green on `main`. After this, the lead never commits inside a folder they do not own.

## 3. Setup on Windows (teammates, once)

```powershell
git config --global core.autocrlf false
git config --global core.longpaths true
git clone <repo-url> C:\dev\smart-inventory     # short path, no spaces
cd C:\dev\smart-inventory
git checkout -b feat/<your-area>
git push -u origin feat/<your-area>
```
Install the versions in `docs/VERSIONS.md`. Flutter developer: enable Windows Developer Mode and use an Android emulator or phone (iOS cannot be built on Windows).

## 4. Git rules (these are what keep the merge clean)

1. Edit **only your folder**. Never docs, root, CI, or another folder.
2. Start of each session: `git fetch` then `git merge origin/main`.
3. Commit small (`feat(backend): stock-in endpoint`), push daily.
4. One PR into `main` per milestone. CI green, then the Repo Lead merges. Keep using the same branch.
5. No force push, no rebase of pushed commits, no `git add -f`.
6. Stray change outside your folder (a tool may do this): `git restore <path>` before committing.
7. Lowercase file names (`kebab-case` in TS, `snake_case` in Dart). Never rename only the letter case.
8. If the Repo Lead is also one of the three developers, they commit their own area directly to `main` (pull first, run checks before push). The folder rule still applies.

### Changing the contract
Never invent or rename a field or endpoint. Open a GitHub issue `contract: ...` with the proposed JSON. The lead updates this file and `openapi.yaml` on `main`, and everyone merges `main`. Additive changes only during a phase.

## 5. Working before the backend is ready

Frontends use a mock built from the contract:
```
npx @stoplight/prism-cli mock docs/api/openapi.yaml -p 4010
```

| Target | Mock base URL | Real backend base URL |
|---|---|---|
| Web | `http://localhost:4010` | `http://localhost:4000/api/v1` |
| Android emulator | `http://10.0.2.2:4010` | `http://10.0.2.2:4000/api/v1` |
| Physical phone | run mock with `-h 0.0.0.0`, use PC's LAN IP | `http://<LAN-IP>:4000/api/v1` |

The base URL comes from env only; never hard-code it.

## 6. API contract (Phase 1)

### 6.1 Conventions
- JSON, `camelCase`. DB is `snake_case`. IDs are UUID strings. Times are ISO 8601 UTC.
- Quantities: number, max 3 decimals. Money: **string** (`"1250.50"`). Enums: `UPPER_SNAKE`.
- Success: `{ "data": ... }`. Lists: `{ "data": [], "meta": { "page":1, "limit":20, "total":0 } }` with `?page&limit(max 100)&q`.
- Error: `{ "error": { "code", "message", "details": [] } }`
- Codes: `VALIDATION_ERROR`(400) `UNAUTHENTICATED` `INVALID_CREDENTIALS`(401) `FORBIDDEN` `LOCATION_FORBIDDEN` `PASSWORD_CHANGE_REQUIRED`(403) `NOT_FOUND`(404) `DUPLICATE_BARCODE` `DUPLICATE_SKU` `DUPLICATE_EMAIL` `DUPLICATE_PHONE` `INVALID_STATE`(409) `INSUFFICIENT_STOCK` `REASON_REQUIRED` `PHOTO_REQUIRED` `SELF_APPROVAL`(422) `ACCOUNT_LOCKED`(423) `RATE_LIMITED`(429)
- User rules: `name` letters A-Z/a-z & single spaces only (trimmed, 2-50 chars); `phone` 10-digit Indian mobile (`[6-9]\d{9}`, stored as 10 digits after stripping spaces/`+91`/leading `0`, rejecting all-same-digit numbers); `email` lowercase valid format (max 254); `password` 8-64 chars (upper, lower, digit, special); `role` and non-empty `locationIds` required on creation; unknown body fields rejected; duplicate email/phone returns `409`.
- Auth: `Authorization: Bearer <accessToken>` (15 min). Refresh token (30 days, rotating). Header `X-Client: web|mobile`: web gets an httpOnly cookie, mobile gets `refreshToken` in the body.
- Every stock-changing POST requires header `Idempotency-Key: <uuid>`. Reusing a key returns the original result; reusing a key with a different body returns 409 `INVALID_STATE`.
- Staff only see assigned locations (except `GET /locations?purpose=destination`). Cost fields are **absent** (not null) without `viewCost`.
- When `mustChangePassword` is true, only `/auth/me`, `/auth/change-password`, `/auth/refresh`, and `/auth/logout` work (403 `PASSWORD_CHANGE_REQUIRED` otherwise).
- CORS: allow `http://localhost:5173` with credentials.

### 6.2 Types (`?` = optional)
```ts
Role = 'ADMIN'|'STAFF'
UserStatus = 'ACTIVE'|'INACTIVE'|'BLOCKED'|'LOCKED'
ThemePreference = 'CLASSIC'|'OCEAN'|'TEAL'|'LAVENDER'|'SAND'|'SLATE'
Permissions { viewCost, editItems, createTransfers, exportData, printLabels, approveSmallAdjustments: boolean; approvalLimitQty: number }
User { id, name, email, phone?, role, status, mustChangePassword, twoFactorEnabled, theme, permissions, locationIds: string[] }
Location { id, name, code, type:'WAREHOUSE'|'STORE'|'DAMAGE'|'QUARANTINE', active, allowNegative }
Bin { id, locationId, code }
Category { id, name, parentId? }   Brand { id, name }   Unit { id, name, symbol }
Item { id, sku, name, barcode?, categoryId, brandId?, unitId, imageUrl?, costPrice?, sellingPrice?, archived }
StockLevel { itemId, itemName, sku, locationId, locationName?, binId?, binCode?, imageUrl?, unitSymbol?, onHand, reserved, available, damaged, inTransit, reorderLevel?, health:'HEALTHY'|'LOW'|'OUT' }
ReorderRule { locationId, min, max, reorderLevel }
Movement { id, type:'OPENING'|'STOCK_IN'|'STOCK_OUT'|'TRANSFER_OUT'|'TRANSFER_IN'|'ADJUSTMENT'|'DAMAGE'|'WRITE_OFF'|'BIN_MOVE'|'REVERSAL',
           itemId, itemName, locationId, binId?, qty /*signed*/, reasonCode?, note?, userId, userName, approvedById?, createdAt, reversalOfId? }
Line { itemId, qty, binId? }
RequestType = 'ADJUSTMENT'|'DAMAGE'|'EXPIRED'|'WRITE_OFF'|'NEW_ITEM'
RequestStatus = 'PENDING'|'APPROVED'|'REJECTED'|'SENT_BACK'|'CANCELLED'
Request { id, type, status, itemId?, locationId, binId?, qtyDelta?, systemQty? /*admin only*/, reasonCode?, note?, photoUrls: string[],
          newItem?: { name, categoryId, unitId, barcode? }, requestedBy:{id,name}, decidedBy?:{id,name}, decisionComment?, createdAt, decidedAt? }
Transfer { id, number, fromLocationId, toLocationId, status:'PENDING_APPROVAL'|'IN_TRANSIT'|'RECEIVED'|'MISMATCH'|'REJECTED'|'CANCELLED',
           lines: { itemId, itemName, sentQty, receivedQty? }[], createdBy:{id,name}, createdAt }
Task { id, type:'RECEIVE_TRANSFER'|'FIX_REQUEST', refId, title, locationId, itemCount, priority:'NORMAL'|'HIGH', createdAt }
Notification { id, type:'LOW_STOCK'|'REQUEST_PENDING'|'REQUEST_DECIDED'|'TRANSFER_INCOMING'|'TRANSFER_MISMATCH'|'MANUAL_RECEIPT', title, body, refType?, refId?, read, createdAt }
ReasonCode { code, label, appliesTo: string[] }
CsvImportRowError { row, sku?, field, message }
CsvImportPreviewRow { row, sku, name, barcode?, categoryId, categoryName, brandId?, brandName?, unitId, unitSymbol, costPrice?, sellingPrice? }
CsvImportPreviewResult { totalRows, validCount, errorCount, validRows: CsvImportPreviewRow[], errors: CsvImportRowError[] }
CsvImportCommitResult { createdCount, items: Item[] }
Settings { transferApprovalQty, adjustmentApprovalQty, photoRequiredAboveQty, reasonCodes: ReasonCode[] }
DashboardSummary { stockValue, skuCount, health:{healthy,low,out}, pendingApprovals, movementsByDay:{date,inQty,outQty}[] /*last 7 days incl. today, company TZ else UTC*/, lowStock: StockLevel[] /*max 10*/ }
```

### 6.3 Endpoints (A = admin, S = staff, P = staff with permission)

| Method and path | Who | Body / query → result |
|---|---|---|
| GET `/health` | public | → `{status:'ok'}` |
| POST `/auth/login` | public | `{identifier /*email or phone*/, password}` → `{accessToken, refreshToken?, user}` or `{requiresTwoFactor:true, challengeToken}` |
| POST `/auth/login/2fa` | public | `{challengeToken, code}` → `{accessToken, refreshToken?, user}` |
| POST `/auth/refresh`, `/auth/logout` | A S | web: no body (cookie); mobile: `{refreshToken}` → tokens / 204 |
| GET `/auth/me` | A S | → `User` |
| POST `/auth/2fa/setup` | A S | → `{secret, otpauthUri}` |
| POST `/auth/2fa/enable` | A S | `{code}` → `{enabled:true, backupCodes:string[]}` |
| POST `/auth/2fa/disable` | A S | `{password, code}` → 204 |
| PATCH `/auth/me/preferences` | A S | `{theme: ThemePreference}` → `User` |
| POST `/auth/change-password` | A S | `{currentPassword,newPassword}` → 204 |
| GET POST `/users`; GET PATCH `/users/{id}` | A | `User` fields; POST adds `tempPassword` |
| POST `/users/{id}/reset-password`, `/users/{id}/force-logout` | A | → `{tempPassword}` / 204 |
| GET `/locations`, `/locations/{id}/bins`, `/categories`, `/brands`, `/units` | A S | lists (`?purpose=destination` on `/locations` returns all active locations) |
| POST PATCH `/locations`, `/locations/{id}/bins`, `/categories`, `/brands`, `/units` (`/{id}` for PATCH) | A | matching type |
| GET `/items`, `/items/{id}` | A S | `?q&categoryId&archived` |
| GET `/items/lookup?code=` | A S | barcode or SKU → `Item & {stock: StockLevel[]}` |
| POST `/items`, PATCH `/items/{id}` | A P(editItems) | `Item` (archive via `archived`) |
| POST `/items/{id}/barcode` | A P(editItems) | → `Item` (assigns generated EAN-13 barcode when absent) |
| POST `/items/import/preview` | A | `{csv}` → `CsvImportPreviewResult` |
| POST `/items/import` | A | `{csv}` (`Idempotency-Key`) → `CsvImportCommitResult` |
| PUT `/items/{id}/reorder-rules` | A | `{rules: ReorderRule[]}` |
| GET `/stock` | A S | `?locationId&itemId&categoryId&health` → `StockLevel[]` |
| GET `/stock/movements` | A S(own) | `?itemId&locationId&type&from&to` → `Movement[]` |
| POST `/stock/opening` | A | `{locationId, lines: Line[]}` → `Movement[]` |
| POST `/stock/in` | A S | `{locationId, lines: Line[], note?}` → `Movement[]`; staff receipt notifies admin |
| POST `/stock/out` | A S | `{locationId, lines: Line[], purpose:'SALE'\|'INTERNAL'\|'SAMPLE'\|'OTHER', reasonCode?, note?}`; reason required for OTHER |
| POST `/stock/adjustments` | A, P within `approvalLimitQty` | `{locationId,itemId,binId?,qtyDelta,reasonCode,note?}` → `Movement` |
| POST `/stock/bin-moves` | A S | `{locationId,itemId,fromBinId,toBinId,qty}` |
| POST `/stock/movements/{id}/reverse` | A | `{note}` → `Movement` |
| POST `/uploads` | A S | multipart `file` (jpg/png, max 5 MB) → absolute `{url}` (`PUBLIC_URL`, public GET) |
| GET `/requests`, `/requests/{id}` | A, S(own) | `?status&type` |
| POST `/requests` | S | `{type,locationId,itemId?,binId?,qtyDelta?,reasonCode?,note?,photoUrls?,newItem?}` |
| PUT `/requests/{id}` | S(own, SENT_BACK) | resubmit, same body → PENDING |
| POST `/requests/{id}/cancel` | S(own) | |
| POST `/requests/{id}/decision` | A | `{decision:'APPROVE'\|'REJECT'\|'SEND_BACK', qtyDelta?, comment?}`; comment required unless APPROVE |
| GET `/transfers`, `/transfers/{id}` | A S | `?status&direction=in\|out&locationId` |
| POST `/transfers` | A P(createTransfers) | `{fromLocationId,toLocationId,lines:{itemId,qty}[]}` |
| POST `/transfers/{id}/decision` | A | `{decision:'APPROVE'\|'REJECT', comment?}` |
| POST `/transfers/{id}/receive` | A S | `{lines:{itemId,receivedQty}[]}` |
| POST `/transfers/{id}/resolve` | A | `{action:'ACCEPT'\|'ADJUST_SOURCE', note}` |
| GET `/tasks/my` | S | → `Task[]` |
| GET `/notifications`; POST `/notifications/{id}/read` | A S | `?unread=true` |
| GET `/dashboard/summary` | A | `?locationId` → `DashboardSummary` |
| GET `/reports/{stock\|movements\|low-stock}.csv` | A P(exportData) | CSV file |
| GET `/settings` · PUT `/settings` | A S · A | `Settings` |

### 6.4 Rules all three follow
- Stock never goes negative unless the location allows it. The ledger is insert-only.
- DAMAGE/EXPIRED: on submit the quantity moves `available → damaged`; approve writes it off; reject moves it back; send-back keeps it held; cancel releases it to available; resubmit replaces the held quantity.
- `Request.qtyDelta`: DAMAGE, EXPIRED, WRITE_OFF send a **positive** quantity to remove; ADJUSTMENT sends a **signed** difference; NEW_ITEM sends none.
- NEW_ITEM: admin creates the item via `POST /items` (prefilled from the request), then approves the request.
- ADJUSTMENT: nothing changes until approval. Nobody approves their own request.
- Transfers above `transferApprovalQty` (default `0`, so all staff transfers start `PENDING_APPROVAL` and reserve source stock; approve moves to `IN_TRANSIT` and notifies destination staff; reject releases reservation and notifies creator) require admin approval; admin-created transfers start `IN_TRANSIT` immediately. Sender must be assigned to source, receiver to destination; destination staff see only approved (`IN_TRANSIT`/`RECEIVED`/`MISMATCH`) transfers; nobody approves their own transfer.
- Mismatch resolve: `ACCEPT` closes as `RECEIVED` and records difference as loss/gain; `ADJUST_SOURCE` returns difference to source and closes as `RECEIVED`.
- "Undo" in the staff app means **delaying the POST 10 s**, never deleting a posted movement.
- Only two roles. The "Supervisor" persona is STAFF with `approveSmallAdjustments` (posts small adjustments directly; no approval inbox in Phase 1).
- Login is identifier + password. PIN and biometrics are later local device unlock only.
- Notifications are polled in Phase 1 (push later).

## 7. Phases

| Phase | Scope |
|---|---|
| 1 (this contract) | Login, users, master data, multi-location stock, in/out, transfers, scanning, requests and approvals, low-stock alerts, basic reports |
| 2 | 2FA, bulk import, labels, unit conversions, purchase orders and GRN, batch/serial/expiry, cycle counts, valuation, audit log screen, offline queue, push |
| 3 | Sales orders, pick/pack, returns, forecasting, smart reorder, anomaly alerts, integrations |
| 4 | Supplier portal, RFID/IoT, advanced analytics, natural-language search |

Admin mobile app is out of scope (admin is web only). For each new phase the lead adds its contract to section 6 **before** anyone codes.

## 8. Final integration (Repo Lead)

Merge order: backend → admin-web → staff-app. Then run the real backend with seed data and check:
1. Admin logs in, creates a location, item (with barcode) and staff user, posts opening stock.
2. Staff logs in, changes password, scans the item, receives and issues stock. Admin sees both movements.
3. Staff requests an adjustment; admin approves; staff sees the status and new quantity.
4. Staff reports damage; admin rejects; quantity returns to available.
5. Large transfer: admin approves, staff receives a short quantity, admin resolves the mismatch.
6. Stock falls below reorder level and the alert appears.
7. Staff cannot see cost fields or other locations (check the raw API response).

Fix each failure on the owner's branch, then tag `v1.0.0`.
