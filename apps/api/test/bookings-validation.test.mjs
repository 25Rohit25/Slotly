import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import controllerModule from '../dist/bookings/bookings.controller.js';
import serviceModule from '../dist/bookings/bookings.service.js';

const { BookingsController } = controllerModule;
const { BookingsService } = serviceModule;

const customer = { id: 'cust-1', role: 'CUSTOMER', email: 'c@slotly.test' };
const provider = { id: 'prov-user-1', role: 'PROVIDER', email: 'p@slotly.test' };

describe('booking validation, idempotency, and rate limiting', () => {
  it('checks per-user rate limit before delegating booking creation', async () => {
    const calls = [];
    const bookings = { create: async (...args) => { calls.push(['create', ...args]); return { id: 'b-1' }; } };
    const cache = { limit: async (key, max, windowSeconds) => { calls.push(['limit', key, max, windowSeconds]); } };
    const controller = new BookingsController(bookings, cache);
    const key = randomUUID();
    const dto = { slotId: randomUUID() };

    const result = await controller.create({ user: customer }, dto, key);
    assert.deepEqual(result, { id: 'b-1' });
    assert.deepEqual(calls[0], ['limit', 'rate:booking:cust-1', 20, 60]);
    assert.equal(calls[1][0], 'create');
  });

  it('rejects non-customer callers and missing or invalid idempotency keys', async () => {
    const service = new BookingsService({});
    await assert.rejects(() => service.create(provider, { slotId: randomUUID() }, randomUUID()), ForbiddenException);
    await assert.rejects(() => service.create(customer, { slotId: randomUUID() }, ''), BadRequestException);
    await assert.rejects(() => service.create(customer, { slotId: randomUUID() }, 'not-a-uuid'), BadRequestException);
  });

  it('replays matching idempotent bookings and rejects reused keys', async () => {
    const slotId = randomUUID();
    const key = randomUUID();
    const existing = { id: 'booking-1', customerId: customer.id, slotId, status: 'CONFIRMED' };
    const tx = {
      booking: { findUnique: async () => existing },
      $queryRaw: async () => [],
    };
    const prisma = { $transaction: async (fn) => fn(tx) };
    const service = new BookingsService(prisma);

    const replay = await service.create(customer, { slotId }, key);
    assert.equal(replay.id, 'booking-1');

    await assert.rejects(
      () => service.create(customer, { slotId: randomUUID() }, key),
      (error) => error instanceof ConflictException && error.getResponse().error === 'IDEMPOTENCY_KEY_REUSED',
    );
    await assert.rejects(
      () => service.create({ id: 'cust-2', role: 'CUSTOMER', email: 'c2@slotly.test' }, { slotId }, key),
      (error) => error instanceof ConflictException && error.getResponse().error === 'IDEMPOTENCY_KEY_REUSED',
    );
  });

  it('blocks unauthorized, already-cancelled, and late cancellations', async () => {
    const baseBooking = { id: 'b-1', customerId: customer.id, providerId: 'prov-1', slotId: randomUUID(), status: 'CONFIRMED' };
    const prisma = {
      booking: { findUnique: async () => baseBooking },
      providerProfile: { findFirst: async () => null },
      $transaction: async (fn) => fn({
        $queryRaw: async () => [],
        booking: {
          findUniqueOrThrow: async () => ({ ...baseBooking, slot: { startTime: new Date(Date.now() + 30 * 60 * 1000) } }),
        },
      }),
    };
    const service = new BookingsService(prisma);

    await assert.rejects(
      () => service.cancel({ id: 'other', role: 'CUSTOMER', email: 'o@slotly.test' }, 'b-1'),
      ForbiddenException,
    );
    await assert.rejects(
      () => service.cancel(customer, 'b-1'),
      (error) => error instanceof ConflictException && /two hours/i.test(error.message),
    );

    const cancelledPrisma = {
      ...prisma,
      $transaction: async (fn) => fn({
        $queryRaw: async () => [],
        booking: {
          findUniqueOrThrow: async () => ({ ...baseBooking, status: 'CANCELLED', slot: { startTime: new Date(Date.now() + 24 * 60 * 60 * 1000) } }),
        },
      }),
    };
    await assert.rejects(() => new BookingsService(cancelledPrisma).cancel(customer, 'b-1'), ConflictException);
  });
});
