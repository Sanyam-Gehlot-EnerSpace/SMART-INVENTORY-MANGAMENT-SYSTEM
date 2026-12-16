# Launch Readiness, Vercel Deployment & Operations Runbook

This guide covers everything required to deploy **Smart Inventory Backend** and **Admin Web** to Vercel, configure **Vercel Blob** and **hosted PostgreSQL**, bootstrap the first production admin, build the **signed Android Staff APK/AAB**, and execute **rollback** or **database backup/restore**.

> **Security Rule:** Never print, commit, or share secret values. Enter all environment variables directly inside the **Vercel Dashboard** or your local untracked `.env` / `key.properties` files.

---

## 1. Vercel Deployment Architecture

```text
[ Admin Web Browser ] ──same-origin HTTPS──> [ admin-web (Vercel) ]
                                                 │ rewrite /api/v1/*
                                                 ▼
[ Staff Mobile App ] ────HTTPS Bearer JWT────> [ backend (Vercel Serverless Function) ]
                                                 ├── Pooled Query URL   (DATABASE_URL)
                                                 ├── Direct Migrate URL (DIRECT_URL)
                                                 ├── Shared Rate Limits (rate_limit_buckets)
                                                 └── Image Storage      (Vercel Blob, max 4 MB)
```

- **Why `/api/v1/*` rewrites matter:** `admin-web` relies on an `HttpOnly`, `SameSite=Lax` refresh cookie (`path: /api/v1/auth`). Rewriting `/api/v1/:path*` on the `admin-web` Vercel project to your deployed `backend` Vercel project keeps cookies strictly **same-origin**.

---

## 2. Exact Vercel Dashboard Setup Steps

### Project 1 — Backend (`backend/`)
1. **Vercel Dashboard → Add New → Project** → import this GitHub repository.
2. **Root Directory:** set to `backend`.
3. **Framework Preset:** `Other` (uses [backend/vercel.json](file:///Users/sanyamgehlot/Desktop/SMART%20INVENTORY%20SYSTEM/backend/vercel.json) with `"buildCommand": "npm run vercel-build"` and entrypoint `backend/api/index.ts`).
4. **Provision Storage:**
   - **Hosted PostgreSQL** (Neon / Supabase / Vercel Postgres): obtain **both** a **Pooled** connection string (`pgbouncer=true`) and a **Direct** connection string (`5432` without pooler).
   - **Vercel Blob Store:** attach a public Vercel Blob store to the `backend` project to auto-inject `BLOB_READ_WRITE_TOKEN`.
5. **Environment Variable NAMES (enter values in Vercel Project → Settings → Environment Variables):**
   - `NODE_ENV` *(set to `production`)*
   - `DATABASE_URL` *(pooled Postgres connection string for serverless runtime queries)*
   - `DIRECT_URL` *(direct unpooled Postgres connection string for `prisma migrate deploy`)*
   - `JWT_SECRET` *(strong random secret, minimum 32 characters)*
   - `JWT_ACCESS_TTL` *(optional, default `15m`)*
   - `REFRESH_TOKEN_TTL_DAYS` *(optional, default `30`)*
   - `CORS_ORIGIN` *(exact Admin Web HTTPS origin, e.g. `https://<admin-domain>.vercel.app`)*
   - `PUBLIC_URL` *(exact public URL, e.g. `https://<backend-domain>.vercel.app`)*
   - `BLOB_READ_WRITE_TOKEN` *(Vercel Blob read/write token)*
   - `COMPANY_TIMEZONE` *(e.g. `Asia/Kolkata` or `UTC`)*
6. **Deploy** the `backend` project *(do NOT deploy until ready)*.
7. **Run Migrations & Bootstrap First Admin (once against production `DIRECT_URL`):**
   ```bash
   cd backend
   DATABASE_URL="<DIRECT_URL>" DIRECT_URL="<DIRECT_URL>" npx prisma migrate deploy
   ADMIN_NAME="Primary Admin" \
   ADMIN_EMAIL="admin@yourcompany.com" \
   ADMIN_PHONE="9800000001" \
   ADMIN_PASSWORD="<STRONG-PASSWORD>" \
   DATABASE_URL="<DIRECT_URL>" \
   npm run admin:create
   ```
   > **Note:** Never run `npm run db:seed` in production; `seed.ts` refuses `NODE_ENV=production` by default to prevent demo passwords from entering live systems.

---

### Project 2 — Admin Web (`admin-web/`)
1. Edit [admin-web/vercel.json](file:///Users/sanyamgehlot/Desktop/SMART%20INVENTORY%20SYSTEM/admin-web/vercel.json) and replace `https://YOUR-BACKEND-PROJECT.vercel.app` with your real deployed Backend project domain.
2. **Vercel Dashboard → Add New → Project** → import this GitHub repository a second time.
3. **Root Directory:** set to `admin-web`.
4. **Framework Preset:** `Vite` (`npm run build`, output directory `dist`).
5. **Environment Variable NAMES:**
   - `VITE_API_URL` *(set to `/api/v1` so all browser traffic flows same-origin through `admin-web/vercel.json`)*
6. **Deploy** the `admin-web` project and verify `GET https://<admin-domain>/api/v1/health` returns `{"data":{"status":"ok"}}`.

---

## 3. Staff Mobile App — Signed Release APK / AAB & Keystore Backup

### 3.1 Generate & Back Up the Release Signing Keystore (One-Time)
```bash
keytool -genkeypair -v \
  -keystore ~/smart-inventory-release.jks \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -alias smartinventory
```
Create gitignored `staff-app/android/key.properties` (**never commit**):
```properties
storePassword=<STORE_PASSWORD>
keyPassword=<KEY_PASSWORD>
keyAlias=smartinventory
storeFile=/absolute/path/to/smart-inventory-release.jks
```

> **CRITICAL Keystore Backup:** Back up BOTH `smart-inventory-release.jks` AND its passwords (`key.properties`) in an encrypted password manager / offline vault (minimum 2 independent copies). Losing the signing keystore permanently prevents publishing updates under `com.smartinventory.staff_app`.

### 3.2 Build Signed Release APK & App Bundle (AAB)
Release builds enforce `https://` in [api_config.dart](file:///Users/sanyamgehlot/Desktop/SMART%20INVENTORY%20SYSTEM/staff-app/lib/core/network/api_config.dart). Create production `staff-app/env.prod.json`:
```json
{
  "API_URL": "https://<YOUR-BACKEND-DOMAIN>.vercel.app/api/v1"
}
```
Build signed artifacts:
```bash
cd staff-app
flutter pub get
dart run build_runner build --delete-conflicting-outputs
flutter build apk --release --dart-define-from-file=env.prod.json
flutter build appbundle --release --dart-define-from-file=env.prod.json
```
Verify APK signature:
```bash
apksigner verify --print-certs build/app/outputs/flutter-apk/app-release.apk
```

---

## 4. Launch Verification Checklist

- [x] Prisma `6.19.3` configured with pooled `DATABASE_URL` + unpooled `DIRECT_URL` + global singleton (`backend/src/lib/db.ts`)
- [x] `backend/api/index.ts` exports serverless `app` without `listen()`; `trust proxy` enabled
- [x] `backend/openapi.yaml` bundled and tested to stay identical to `docs/api/openapi.yaml`
- [x] Uploads capped at `4 MB` (`< 4.5 MB` Vercel limit), compressed on web & mobile, backed by Vercel Blob when `BLOB_READ_WRITE_TOKEN` is set
- [x] Rate limiting backed by shared PostgreSQL table `rate_limit_buckets`; lockout backed by PostgreSQL `users` table
- [x] Production `JWT_SECRET` strength guard (`>= 32` chars, rejects defaults); `seed.ts` blocked in `production`; `npm run admin:create` verified
- [x] `admin-web/vercel.json` rewrites `/api/v1/*` + SPA fallback
- [x] `staff-app` release build requires `https://` `API_URL` and reads `android/key.properties`
- [x] CI suites passing across `backend`, `admin-web`, `staff-app` (awaiting user **`GO`** before any Vercel deploy)

---

## 5. Rollback & Database Backup / Restore

### Instant Vercel Rollback
1. Open **Vercel Dashboard → Project (`backend` or `admin-web`) → Deployments**.
2. Click the **`...` menu** on the previous healthy deployment → **Instant Rollback** *(or via CLI: `vercel rollback`)*.
3. If a migration introduced an incompatible schema change, restore DB snapshot before rolling back application code.

### PostgreSQL Backup & Restore
- **Take a logical backup before any production migration:**
  ```bash
  pg_dump --format=custom --no-owner --dbname="$DIRECT_URL" --file="backup_$(date +%Y%m%d_%H%M%S).dump"
  ```
- **Verify backup integrity:**
  ```bash
  pg_restore --list backup_YYYYMMDD_HHMMSS.dump | head -n 30
  ```
- **Restore from backup (creates/restores cleanly into target database):**
  ```bash
  pg_restore --clean --if-exists --no-owner --dbname="$DIRECT_URL" backup_YYYYMMDD_HHMMSS.dump
  ```
