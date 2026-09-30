# Slotly

Slotly is a service scheduling platform built as a modular NestJS API and a Next.js web app. Its main engineering exercise is the booking race: when 100 customers request one appointment at once, PostgreSQL must commit **one** active booking.

The first demo is for clinics and healthcare. All seed providers are fictional. Slotly does not provide medical advice, real appointments, payments, or clinical compliance features.

## What is implemented

- Customer and provider accounts with bcrypt password hashing, 15-minute JWT access tokens, rotating refresh tokens in HttpOnly cookies, and role guards.
- Provider profiles, services, weekly working hours, timezone-aware slot generation, public provider search, and customer/provider dashboards.
- Transactional booking with a PostgreSQL row lock, an active-booking unique index, idempotency keys, and cancellation that reopens a slot.
- Redis provider-detail caching and login/booking rate limits. The API falls back to database reads and local rate limits if Redis is unavailable.
- Swagger at `/api/docs`, health at `/health`, Docker Compose, GitHub Actions, and a PostgreSQL-backed 100-request concurrency test.

## Start locally

Requirements: Node.js 20.19+ (or a newer supported LTS), npm, Docker Compose.

1. Copy `.env.example` to `.env` and replace both JWT secrets with different random values of at least 32 characters.
2. Run `npm ci` and `npm run db:generate`.
3. Start PostgreSQL and Redis with `docker compose up -d postgres redis`.
4. Run `npm run db:migrate`.
5. Start the API with `npm run dev -w @slotly/api` and the web app with `npm run dev -w @slotly/web` in separate terminals.
6. Open `http://localhost:3000`.

To use containers for the full stack, run `docker compose up --build` after configuring `.env`.

The provider directory starts empty. To add clearly labelled fictional records, set `SEED_DEMO=true` and `DEMO_PASSWORD` (12+ characters), then run `npm run db:seed`. This creates three fictional provider accounts and future slots. Do not seed a production database.

## Core API

| Route | Purpose |
| --- | --- |
| `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout` | Account and token lifecycle |
| `GET /providers`, `GET /providers/:id` | Search and view published providers |
| `POST /providers`, `PATCH /providers/mine` | Manage a provider profile |
| `POST /services`, `PATCH /services/:id` | Manage services |
| `POST /availability`, `GET /availability/provider/:id` | Weekly working hours |
| `POST /slots/generate`, `GET /slots`, `POST /slots/:id/block` | Publish and browse appointment times |
| `POST /bookings`, `GET /bookings/mine`, `GET /bookings/provider`, `PATCH /bookings/:id/cancel` | Book and manage appointments |

`POST /bookings` requires `Authorization: Bearer <accessToken>`, an `Idempotency-Key` UUID header, and `{ "slotId": "<uuid>" }`. Reuse the same key on a network retry. A key reused for a different customer or slot receives `409`.

## Verification

Run `npm run typecheck`, `npm test`, and `npm run build`. The concurrency test runs only when `DATABASE_URL` points to a database named `slotly_test`; it is exercised in CI after migrations. It issues 100 simultaneous HTTP requests with distinct customers and idempotency keys, then checks one success, 99 conflicts, retry replay, cancellation, and rebooking.

The database schema is in `apps/api/prisma/schema.prisma`; the initial SQL migration adds the partial unique booking index and provider time-overlap exclusion constraint that Prisma cannot express in the schema.

## Architecture notes

Read [docs/concurrency.md](docs/concurrency.md) for the booking protocol, failure cases, and test design. PostgreSQL is the source of truth. Redis does not decide booking ownership.

## Current scope

This is a working scheduling MVP. Payments, reviews, email delivery, temporary checkout holds, a clinical verification process, and production hosting are future work; the interface and README do not claim they exist.
