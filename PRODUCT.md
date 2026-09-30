# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Confirmed in the supplied project brief: Next.js and TypeScript for the web app; NestJS, TypeScript, PostgreSQL, Prisma, and Redis for the API. The repository was empty when work began.

## Users

Patients looking for an appointment are the primary demo audience. Clinic staff and practitioners publish services and availability and manage bookings. The booking model remains useful for other service providers. The user chose clinics and healthcare as the first demo category.

## Product Purpose

Slotly helps a customer find a service, choose a time, and make or cancel a booking. Its central engineering goal is that exactly one request succeeds when many customers try to book the same slot at once.

## Positioning

A scheduling product whose booking path demonstrates transactional correctness under contention, idempotent retries, and database safeguards.

## Operating Context

Customers browse providers and available appointment times, sign in, confirm a slot, and review their appointments. Providers create their profiles, services, and slots and review their schedule.

## Capabilities and Constraints

- Role-based customer and provider accounts, JWT access and rotating refresh tokens.
- PostgreSQL is the source of truth for slots and bookings. Redis may improve performance, but a Redis outage must not permit double booking.
- Booking must use a transaction, a row lock, and a uniqueness constraint. A repeated idempotency key returns the original result.
- Health, API documentation, Docker, CI, and a concurrency test are part of the supplied brief.
- Open decision: real payment, communications provider, production hosting, and clinical compliance requirements are unspecified. The demo must not claim to provide clinical advice or real clinical services.

## Brand Commitments

The product name is Slotly. The user requested a minimalist, professional interface inspired by Apple's restraint and finish.

## Evidence on Hand

The supplied blueprint is at `C:\Users\dell\.codex\attachments\f629d318-4fa9-41a4-b749-3b7e83647c27\Pasted text.txt`. No provider photos, testimonials, customer data, measured performance, or deployed services were supplied. Demo content must be labelled as such.

## Product Principles

1. Make appointment selection and confirmation clear.
2. Treat one-slot-one-booking as a database invariant.
3. Make retries safe and failures explicit.
4. Keep demo data honest and separate from production claims.
