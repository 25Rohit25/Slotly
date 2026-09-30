# Booking correctness

## Invariants

1. At most one booking whose status is not `CANCELLED` can reference a slot. PostgreSQL enforces this through `Booking_one_active_per_slot`, a partial unique index.
2. A slot moves from `AVAILABLE` to `BOOKED` in the same transaction that creates its booking.
3. A cancelled booking is retained for history; the slot returns to `AVAILABLE` in the cancellation transaction.
4. An idempotency key identifies one customer's intention for one slot. A replay returns that booking. Reuse for another customer or slot receives `409`.

## Booking path

`POST /bookings` authenticates the customer, checks the rate limit, and starts a Prisma interactive transaction. It first looks for a booking with the request key, then executes:

```sql
SELECT id FROM "Slot" WHERE id = $1::uuid FOR UPDATE;
```

The lock serializes all booking attempts for this slot. After acquiring it, the transaction checks the idempotency key again, reads the slot and its service, verifies availability and a future time, creates the booking, and marks the slot `BOOKED`. A competing transaction waits at the row lock, observes `BOOKED`, and returns `409 SLOT_ALREADY_BOOKED`. If the process crashes, PostgreSQL rolls the transaction back.

The partial unique index is a final safeguard if another code path bypasses the normal lock. Provider slots also have a GiST exclusion constraint, so one provider cannot publish overlapping time intervals.

## Cancellation

Cancellation locks the same slot row before changing either record. The customer or owning provider can cancel a confirmed appointment at least two hours before it starts. The booking becomes `CANCELLED`; the slot becomes `AVAILABLE`. A new booking can then use the slot because the partial index excludes cancelled rows.

## Redis failure

Provider detail cache reads fall back to PostgreSQL. Rate limits fall back to an in-process counter, which protects a single API instance but does not provide a shared limit across replicas during a Redis outage. Booking correctness does not depend on Redis.

## Test

`apps/api/test/concurrency.test.mjs` creates 100 customer accounts, then sends 100 HTTP booking requests simultaneously to a real PostgreSQL-backed Nest app. It expects one `201` and 99 `409` responses, verifies the persisted booking and slot status, replays the winning idempotency key, cancels, and books again. The test is gated to a dedicated `slotly_test` database and runs in CI.
