# Skillwalk Digital Platform

**Learn. Grow. Move Forward.**

Two independently deployable applications with strict separation of concerns:

1. **`skillwalk-backend/`** — Rust REST API (Axum, Tokio, SQLx, PostgreSQL, Argon2id, JWT HTTP-only cookies + CSRF, 5-role RBAC, OpenAPI/Swagger UI, Excel & PDF report exports).
2. **`skillwalk-frontend/`** — Next.js App Router + TypeScript + Tailwind CSS public website and administrative portal.

## Running Everything Together (Docker)
```bash
docker compose up --build
```
- Public Website: `http://localhost:3000`
- Admin Portal: `http://localhost:3000/admin/login`
- Rust API Health: `http://localhost:8080/health`
- OpenAPI Swagger UI: `http://localhost:8080/api/v1/docs`

## Running Independently
- Backend setup: see [skillwalk-backend/README.md](./skillwalk-backend/README.md)
- Frontend setup: see [skillwalk-frontend/README.md](./skillwalk-frontend/README.md)
