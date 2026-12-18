import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import slotsModule from '../dist/slots/slots.controller.js';

const { SlotsController } = slotsModule;
const providerReq = { user: { id: 'prov-user-1', role: 'PROVIDER', email: 'doc@slotly.test' } };

describe('SlotsController guards and lifecycle', () => {
  it('hides unpublished providers when querying slots by date', async () => {
    const seen = [];
    const prisma = {
      providerProfile: {
        findFirst: async (args) => { seen.push(args); return null; },
      },
    };
    const controller = new SlotsController(prisma);
    await assert.rejects(() => controller.list(randomUUID(), randomUUID(), '2026-12-20'), NotFoundException);
    assert.equal(seen[0].where.isPublished, true);
  });

  it('reopens upcoming blocked slots and rejects unavailable unblocks', async () => {
    let count = 1;
    const seen = [];
    const prisma = {
      slot: {
        updateMany: async (args) => { seen.push(args); return { count }; },
      },
    };
    const controller = new SlotsController(prisma);
    assert.deepEqual(await controller.unblock(providerReq, 'slot-1'), { success: true });
    assert.equal(seen[0].where.status, 'BLOCKED');
    assert.equal(seen[0].data.status, 'AVAILABLE');

    count = 0;
    await assert.rejects(() => controller.unblock(providerReq, 'slot-2'), ConflictException);
  });

  it('maps PostgreSQL exclusion constraint errors to 409 ConflictException', async () => {
    const prisma = {
      providerProfile: { findUnique: async () => ({ id: 'prov-1', userId: 'prov-user-1' }) },
      service: { findFirst: async () => ({ id: 'svc-1', durationMinutes: 30 }) },
      slot: {
        create: async () => {
          throw new Prisma.PrismaClientUnknownRequestError('violates exclusion constraint "Slot_no_overlap" (SQLSTATE 23P01)', { clientVersion: '5.22.0' });
        },
      },
    };
    const controller = new SlotsController(prisma);
    const future = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    await assert.rejects(() => controller.create(providerReq, { serviceId: 'svc-1', startTime: future }), ConflictException);
  });
});
