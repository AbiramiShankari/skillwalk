# Skillwalk Frontend (Next.js App Router + TypeScript + Tailwind CSS)

Independently deployable Next.js application providing both the **Skillwalk** public website and the **Skillwalk Admin Portal**.

## Architecture
- **No direct database access** — all data and mutations flow through the Rust REST API (`BACKEND_API_URL`) via `src/services/` and the same-origin BFF proxy `/api/v1/[...path]`.
- **Server-side Admin Protection** — `src/app/admin/(protected)/layout.tsx` validates the HTTP-only session cookie with `/api/v1/auth/me` before rendering any admin screen.
- **Automatic Cache Revalidation** — `/api/revalidate` refreshes Next.js cache tags whenever administrators update courses, batches, trainers, testimonials, or CMS content.

## Quick Start
1. Copy `.env.example` to `.env.local` and set `BACKEND_API_URL` (e.g. `http://localhost:8080`).
2. Install & run:
   ```bash
   npm install
   npm run dev
   ```
3. Build & verify:
   ```bash
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```
