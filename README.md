# Plan vs Actual Tracker

A small budgeting web app: set monthly spending targets per category, log actual
spend, and compare **plan vs actual** with variance — per category, per month,
with a year-to-date report and CSV import/export.

Built with **Next.js 16 (App Router, TypeScript)**, **SQLite** (better-sqlite3 +
Drizzle ORM), **bcrypt** password hashing, and **Zod** validation. All money is
stored as **integer cents (USD)** and formatted with a `$` prefix.

## Features

- **Auth** — register / login / logout. Passwords hashed with bcrypt (cost 12);
  sessions use opaque random tokens stored hashed (SHA-256) server-side with
  30-day expiry and `httpOnly` cookies.
- **Categories** — create / rename / delete. Names are unique per user.
- **Plans** — set a monthly target per category (one per category × month).
- **Actuals** — log spend per category × month with an optional note; bulk
  **CSV import** with per-row validation errors.
- **Locking** — lock a month to freeze all plans/actuals in it. Enforcement is in
  the service layer, so every write path (REST API, CSV import, category delete)
  rejects locked months with `409 MONTH_LOCKED`.
- **Report** — plan vs actual vs variance ($ and %), category × month detail
  table, monthly net chart, CSV export.

## Variance math (documented edge cases)

- `variance = actual − plan`
- `variancePct = (actual − plan) / plan × 100`
- **plan = 0** → `variancePct` is `null` and renders as **N/A** (never a divide
  by zero or `Infinity`).
- **Missing actuals** are treated as **0** for the math; rows with no logged
  actuals carry `hasActual: false` so the UI can mark "no data" distinctly from
  "spent $0".

## Quick start

```bash
npm install
npm run dev          # http://localhost:3000
```

Production:

```bash
npm run build
npm run start        # or: npm run start -- -p 3001
```

Optional: copy `.env.example` to `.env` to override defaults (none required).

Seed a demo user (email `demo@example.com` / password `demo1234`) with sample
Jan–Feb 2026 plans/actuals:

```bash
npm run db:seed
```

## Tests

```bash
npm test             # 22 tests: report math, variance edge cases, locking, CSV
```

## API overview

All endpoints require the session cookie (except signup/login). Money fields are
integer cents (`amountCents`).

| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/auth/signup` | Create account `{email, password}` |
| POST | `/api/auth/login` | Log in `{email, password}` |
| POST | `/api/auth/logout` | End session |
| GET | `/api/auth/me` | Current user |
| GET/POST | `/api/categories` | List / create category |
| DELETE | `/api/categories/[id]` | Delete category (fails if any month locked) |
| GET/POST | `/api/plans` | List / upsert plan `{categoryId, month, amountCents}` |
| DELETE | `/api/plans/[id]` | Delete plan (fails if month locked) |
| GET/POST | `/api/actuals` | List / create actual `{categoryId, month, amountCents, note?}` |
| DELETE | `/api/actuals/[id]` | Delete actual (fails if month locked) |
| POST | `/api/actuals/import` | CSV import `{csv}` — `month,category,amount[,note]` |
| GET | `/api/locks` | List locked months |
| POST/DELETE | `/api/locks` | Lock / unlock a month `{month}` |
| GET | `/api/report?from=YYYY-MM&to=YYYY-MM` | Report |
| GET | `/api/report/export?from=YYYY-MM&to=YYYY-MM` | Report as CSV |

## Data model

- `users` — email (unique), bcrypt password hash
- `categories` — name (unique per user)
- `plans` — one target per (user, category, month); unique index
- `actuals` — many entries per (user, category, month)
- `locks` — one per (user, month)
- `sessions` — hashed session tokens

Every row carries `user_id`; all queries are scoped to the authenticated user.
Foreign keys cascade on delete. Composite indexes `(user_id, month)` on
`plans`/`actuals` keep report range queries fast.

## Assumptions

- **Currency:** USD only; amounts entered in dollars and stored as cents.
- **Locking granularity:** month (not per-entry). Locking a month makes all
  plans and actuals in that month read-only.
- **Report range:** month granularity (`YYYY-MM`), inclusive of both endpoints.
- **Missing actuals** render as $0 with a "no data" marker (see variance math).
- **Time:** UTC is used for "current month" so behavior is deterministic.

## Deployment

The app is fully self-contained: on first boot it creates the SQLite schema
(idempotent DDL, no migration step) at `./data/app.db`. Deploy anywhere Next.js
runs — a single `docker build` with the `data/` directory mounted as a volume is
enough.
