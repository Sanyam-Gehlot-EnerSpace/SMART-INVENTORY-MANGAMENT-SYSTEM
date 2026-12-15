#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
WEB_DIR="$ROOT_DIR/admin-web"
STAFF_DIR="$ROOT_DIR/staff-app"

RESET_DB=0
SEED_DB=0
for arg in "$@"; do
  case "$arg" in
    --reset) RESET_DB=1 ;;
    --seed) SEED_DB=1 ;;
    *)
      echo "Usage: $0 [--seed] [--reset]"
      exit 1
      ;;
  esac
done

BACKEND_PID=""
WEB_PID=""

cleanup() {
  echo ""
  echo "Stopping Smart Inventory services..."
  if [[ -n "$WEB_PID" ]] && kill -0 "$WEB_PID" 2>/dev/null; then
    kill "$WEB_PID" 2>/dev/null || true
  fi
  if [[ -n "$BACKEND_PID" ]] && kill -0 "$BACKEND_PID" 2>/dev/null; then
    kill "$BACKEND_PID" 2>/dev/null || true
  fi
  wait 2>/dev/null || true
}
trap cleanup INT TERM EXIT

echo "==> 1/5 Checking PostgreSQL..."
if command -v pg_isready >/dev/null 2>&1; then
  if ! pg_isready -q; then
    if command -v brew >/dev/null 2>&1; then
      brew services start postgresql@16 >/dev/null 2>&1 || brew services start postgresql >/dev/null 2>&1 || true
      sleep 2
    fi
  fi
  if ! pg_isready -q; then
    echo "ERROR: PostgreSQL is not accepting connections. Start Postgres and re-run."
    exit 1
  fi
else
  echo "WARNING: pg_isready not found; assuming PostgreSQL is already running."
fi

if [[ ! -f "$BACKEND_DIR/.env" ]]; then
  echo "ERROR: $BACKEND_DIR/.env not found. Create it before starting."
  exit 1
fi

echo "==> 2/5 Running backend migrations & building..."
cd "$BACKEND_DIR"
if [[ "$RESET_DB" -eq 1 ]]; then
  npx prisma migrate reset --force
  npm run db:seed
else
  npx prisma migrate deploy
  USER_COUNT=$(node -e "import { PrismaClient } from '@prisma/client'; const p = new PrismaClient(); p.user.count().then(c => { console.log(c); return p.\$disconnect(); }).catch(() => process.exit(1));" 2>/dev/null || echo "0")
  if [[ "$SEED_DB" -eq 1 || "$USER_COUNT" == "0" ]]; then
    echo "Seeding initial database records..."
    npm run db:seed
  fi
fi
npm run build

echo "==> 3/5 Starting backend on http://127.0.0.1:4000..."
node dist/server.js &
BACKEND_PID=$!

for _ in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:4000/api/v1/health >/dev/null 2>&1; then
    break
  fi
  sleep 0.5
done

if ! curl -fsS http://127.0.0.1:4000/api/v1/health >/dev/null 2>&1; then
  echo "ERROR: Backend failed health check at http://127.0.0.1:4000/api/v1/health"
  exit 1
fi
echo "Backend healthy: http://127.0.0.1:4000/api/v1/health"

echo "==> 4/5 Starting admin-web on http://localhost:5173..."
cd "$WEB_DIR"
npm run dev -- --port 5173 &
WEB_PID=$!

echo "==> 5/5 Configuring Android ADB reverse tunnel (if connected)..."
if command -v adb >/dev/null 2>&1; then
  FOUND_ADB=0
  while IFS= read -r serial; do
    [[ -z "$serial" ]] && continue
    FOUND_ADB=1
    adb -s "$serial" reverse tcp:4000 tcp:4000 >/dev/null
    echo "ADB reverse active on $serial: phone 127.0.0.1:4000 -> Mac :4000"
  done < <(adb devices | awk 'NR>1 && $2=="device" {print $1}')
  if [[ "$FOUND_ADB" -eq 1 ]]; then
    if [[ -f "$STAFF_DIR/build/app/outputs/flutter-apk/app-profile.apk" ]]; then
      echo "Staff app profile APK is ready at: $STAFF_DIR/build/app/outputs/flutter-apk/app-profile.apk"
    fi
  else
    echo "No USB Android device detected; skipping adb reverse."
  fi
fi

echo ""
echo "=================================================="
echo "Smart Inventory System is running:"
echo "  Backend API : http://127.0.0.1:4000/api/v1"
echo "  Admin Web   : http://localhost:5173"
echo "  Staff Phone : launch Smart Inventory Staff app"
echo "Press Ctrl+C to stop both servers."
echo "=================================================="

wait "$BACKEND_PID" "$WEB_PID"
