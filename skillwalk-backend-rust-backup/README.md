# Skillwalk Backend (Rust + Axum + PostgreSQL)

Independently deployable REST API for the **Skillwalk** EdTech platform (`Learn. Grow. Move Forward.`).

## Features
- **Axum + Tokio + SQLx** with PostgreSQL migrations (`migrations/`)
- **Argon2id** password hashing, **JWT** access & rotating refresh tokens in HTTP-only cookies + CSRF double-submit verification
- **5-Role RBAC** (`super_admin`, `admin`, `course_manager`, `admission_manager`, `trainer`) with granular configurable permissions
- **Authoritative Backend Pricing & ACID Seat Reservation**: All prices, discounts, early-bird offers, coupons, taxes, and batch capacity checks run inside PostgreSQL transactions (`SELECT ... FOR UPDATE`)
- **OpenAPI 3.0 Documentation**: Interactive Swagger UI at `/api/v1/docs` and JSON spec at `/api/v1/openapi.json`
- **Excel (.xlsx) & PDF (.pdf) Report Exports** across 8 administrative analytics reports
- **Secure File Uploads** with magic-byte verification and audit logging

## Quick Start
1. Copy `.env.example` to `.env` and configure `DATABASE_URL` and JWT secrets.
2. Start PostgreSQL and run:
   ```bash
   cargo run
   ```
   SQLx migrations in `migrations/` run automatically on startup, and the initial Super Admin account is bootstrapped from `BOOTSTRAP_ADMIN_EMAIL` / `BOOTSTRAP_ADMIN_PASSWORD` if `admin_users` is empty.
3. Run tests:
   ```bash
   cargo test
   ```
