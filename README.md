# Smart Inventory Management System

Multi-location inventory management system with a Node/TypeScript backend, React admin web portal, and Flutter staff mobile app.

## Stack

- `backend/` — Node 24 LTS, TypeScript, Express, Prisma, PostgreSQL 16
- `admin-web/` — React, TypeScript, Vite, Tailwind CSS
- `staff-app/` — Flutter (Android & iOS)
- `docs/api/openapi.yaml` — OpenAPI 3.0.3 contract

## Local Setup

1. Start PostgreSQL:
   ```bash
   docker compose up -d
   ```
2. Run the OpenAPI mock server before backend endpoints are ready:
   ```bash
   npx @stoplight/prism-cli mock docs/api/openapi.yaml -p 4010
   ```
3. See `docs/VERSIONS.md` for required toolchain versions and `docs/team/00_PROJECT_SETUP_AND_CONTRACT.md` for Git and contract rules.
