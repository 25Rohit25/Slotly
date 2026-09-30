import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import appModule from '../dist/app.module.js';
import prismaModule from '../dist/prisma/prisma.service.js';

const { AppModule } = appModule;
const { PrismaService } = prismaModule;
const testDatabase = process.env.DATABASE_URL?.includes('/slotly_test');

describe('concurrent booking against PostgreSQL', { skip: !testDatabase }, () => {
  let app;
  let prisma;
  let jwt;
  let slotId;
  const users = Array.from({ length: 100 }, (_, index) => ({ id: randomUUID(), email: `concurrency-${index}@slotly.test`, firstName: 'Test', lastName: 'Customer', passwordHash: 'unused', role: 'CUSTOMER' }));

  before(async () => {
    app = await NestFactory.create(AppModule, { logger: false });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);
    jwt = app.get(JwtService);
    await prisma.$executeRawUnsafe('TRUNCATE TABLE "RefreshToken", "Booking", "Slot", "Availability", "Service", "ProviderProfile", "User" CASCADE');
    const providerUser = await prisma.user.create({ data: { email: 'provider@slotly.test', firstName: 'Test', lastName: 'Provider', passwordHash: 'unused', role: 'PROVIDER' } });
    const provider = await prisma.providerProfile.create({ data: { userId: providerUser.id, businessName: 'Test Clinic', specialty: 'Family medicine', bio: 'A test provider with enough descriptive text.', city: 'Delhi', isPublished: true } });
    const service = await prisma.service.create({ data: { providerId: provider.id, name: 'Consultation', durationMinutes: 30, pricePaise: 50000 } });
    const start = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const slot = await prisma.slot.create({ data: { providerId: provider.id, serviceId: service.id, startTime: start, endTime: new Date(start.getTime() + 30 * 60 * 1000) } });
    slotId = slot.id;
    await prisma.user.createMany({ data: users });
  });

  after(async () => { if (app) await app.close(); });

  it('commits one of 100 attempts, replays retries, and reopens a cancelled slot', { timeout: 120000 }, async () => {
    const keys = users.map(() => randomUUID());
    const tokens = await Promise.all(users.map((user) => jwt.signAsync({ sub: user.id, role: 'CUSTOMER', type: 'access' }, { secret: process.env.JWT_SECRET, expiresIn: '15m' })));
    const results = await Promise.all(users.map((_, index) => request(app.getHttpServer()).post('/bookings').set('Authorization', `Bearer ${tokens[index]}`).set('Idempotency-Key', keys[index]).send({ slotId })));
    const successes = results.map((result, index) => ({ result, index })).filter(({ result }) => result.status === 201);
    assert.equal(successes.length, 1);
    assert.equal(results.filter((result) => result.status === 409).length, 99);
    assert.equal(await prisma.booking.count({ where: { slotId, status: 'CONFIRMED' } }), 1);
    assert.equal((await prisma.slot.findUniqueOrThrow({ where: { id: slotId } })).status, 'BOOKED');

    const winner = successes[0];
    const replay = await request(app.getHttpServer()).post('/bookings').set('Authorization', `Bearer ${tokens[winner.index]}`).set('Idempotency-Key', keys[winner.index]).send({ slotId });
    assert.equal(replay.status, 201);
    assert.equal(replay.body.id, winner.result.body.id);

    const cancelled = await request(app.getHttpServer()).patch(`/bookings/${winner.result.body.id}/cancel`).set('Authorization', `Bearer ${tokens[winner.index]}`);
    assert.equal(cancelled.status, 200);
    const nextIndex = winner.index === 0 ? 1 : 0;
    const second = await request(app.getHttpServer()).post('/bookings').set('Authorization', `Bearer ${tokens[nextIndex]}`).set('Idempotency-Key', randomUUID()).send({ slotId });
    assert.equal(second.status, 201);
    assert.equal(await prisma.booking.count({ where: { slotId, status: 'CONFIRMED' } }), 1);
    assert.equal(await prisma.booking.count({ where: { slotId, status: 'CANCELLED' } }), 1);
  });
});
