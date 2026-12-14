# Smart Inventory Management System

Multi-location inventory management system with a Node/TypeScript backend (`backend/`), React admin web portal (`admin-web/`), and Flutter staff mobile app (`staff-app/`).

## Stack

- `backend/` — Node 24 LTS, TypeScript, Express 4, Prisma 6, PostgreSQL 16
- `admin-web/` — React 19, TypeScript, Vite 6, Tailwind CSS 4
- `staff-app/` — Flutter 3.x (Android & iOS)
- `docs/api/openapi.yaml` — OpenAPI 3.0.3 contract (`docs/team/00_PROJECT_SETUP_AND_CONTRACT.md`)

## Prerequisites

See [docs/VERSIONS.md](docs/VERSIONS.md) for toolchain versions: Node 24 LTS, npm, Docker Desktop / OrbStack (or local PostgreSQL 16), and Flutter stable.

## Local Setup & Run (Real Stack)

### 1. Database (PostgreSQL 16)
```bash
docker compose up -d
```
*(If PostgreSQL 16 is already running locally on port `5432`, ensure role `inventory` with password `inventory` owns database `inventory`.)*

### 2. Backend (`http://localhost:4000/api/v1`)
Create `backend/.env` from `backend/.env.example`:
```dotenv
DATABASE_URL=postgresql://inventory:inventory@localhost:5432/inventory
JWT_SECRET=replace-with-a-long-random-secret
PORT=4000
CORS_ORIGIN=http://localhost:5173
UPLOAD_DIR=uploads
PUBLIC_URL=http://<LAN-IP>:4000   # e.g. http://192.168.1.14:4000 for physical phone, http://10.0.2.2:4000 for emulator
COMPANY_TIMEZONE=UTC
```
Install, migrate, seed, and start:
```bash
cd backend
npm ci
npx prisma migrate deploy
npm run db:seed
npm run dev          # or: npm run build && node dist/server.js
```

### 3. Admin Web (`http://localhost:5173`)
Create `admin-web/.env`:
```dotenv
VITE_API_URL=http://localhost:4000/api/v1
```
Install and start:
```bash
cd admin-web
npm ci
npm run dev
```

### 4. Staff Mobile App (Android Emulator or Physical Phone)
Create `staff-app/env.json`:
- **Android emulator:** `{ "API_URL": "http://10.0.2.2:4000/api/v1" }`
- **Physical phone on Wi-Fi:** `{ "API_URL": "http://<LAN-IP>:4000/api/v1" }`

Build and run debug build:
```bash
cd staff-app
flutter pub get
dart run build_runner build --delete-conflicting-outputs
flutter run --dart-define-from-file=env.json
# Or install debug APK directly via adb:
flutter build apk --debug --dart-define-from-file=env.json
adb install -r build/app/outputs/flutter-apk/app-debug.apk
```

### 5. Running Backend Tests Against a Separate Test Database
Create an empty `inventory_test` database owned by `inventory`, then run:
```bash
cd backend
DATABASE_URL="postgresql://inventory:inventory@localhost:5432/inventory_test" JWT_SECRET="ci-test-secret" NODE_ENV="test" npm test
```

## Development Seed Logins
- **Admin:** `admin@smartinventory.local` (or phone `+919800000001`) / `Admin@1234`
- **Staff:** `staff@smartinventory.local` (or phone `+919876543210`) / `Staff@1234` (assigned to `WH-MAIN` only)

## End-to-End Verification Script
With PostgreSQL migrated/seeded and the backend running on port `4000`:
```bash
cd backend
npx tsx scripts/e2e.ts
```

## Known Limits (Phase 1)
- Phase 2–4 capabilities (PO receiving/GRN, pick/pack/dispatch, blind cycle counts, returns, batch/serial/expiry tracking, 2FA, offline sync queue, push notifications, AI forecasting) are out of Phase 1 scope.
- Notifications are polled in Phase 1 (push delivery is Phase 2).
- Android release builds disable cleartext HTTP (`https://` required in production; debug builds allow local HTTP LAN testing).
