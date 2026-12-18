import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NotFoundException } from '@nestjs/common';
import providersModule from '../dist/providers/providers.controller.js';
import servicesModule from '../dist/services/services.controller.js';

const { ProvidersController } = providersModule;
const { ServicesController } = servicesModule;

function createFakeCache() {
  const store = new Map();
  const calls = { get: [], set: [], del: [] };
  return {
    store,
    calls,
    async get(key) { calls.get.push(key); return store.get(key) ?? null; },
    async set(key, value, ttl) { calls.set.push({ key, ttl }); store.set(key, value); },
    async del(key) { calls.del.push(key); store.delete(key); },
  };
}

describe('provider detail caching and invalidation', () => {
  it('populates cache on miss and returns cached provider on hit', async () => {
    let dbReads = 0;
    const provider = { id: 'prov-1', businessName: 'Northside Clinic', isPublished: true, services: [] };
    const prisma = {
      providerProfile: {
        findFirst: async () => { dbReads += 1; return provider; },
      },
    };
    const cache = createFakeCache();
    const controller = new ProvidersController(prisma, cache);

    const first = await controller.one('prov-1');
    const second = await controller.one('prov-1');
    assert.deepEqual(first, provider);
    assert.deepEqual(second, provider);
    assert.equal(dbReads, 1);
    assert.deepEqual(cache.calls.set, [{ key: 'provider:prov-1', ttl: 60 }]);
  });

  it('invalidates cached provider when profile or services change', async () => {
    const cache = createFakeCache();
    cache.store.set('provider:prov-1', { id: 'prov-1', businessName: 'Old Name' });
    const prisma = {
      providerProfile: {
        findUnique: async () => ({ id: 'prov-1', userId: 'user-1' }),
        update: async ({ data }) => ({ id: 'prov-1', ...data }),
      },
      service: {
        create: async ({ data }) => ({ id: 'svc-1', ...data }),
        findFirst: async () => ({ id: 'svc-1', providerId: 'prov-1' }),
        update: async ({ data }) => ({ id: 'svc-1', providerId: 'prov-1', ...data }),
      },
    };
    const providers = new ProvidersController(prisma, cache);
    const services = new ServicesController(prisma, cache);
    const req = { user: { id: 'user-1', role: 'PROVIDER', email: 'doc@slotly.test' } };

    await providers.update(req, { businessName: 'New Name' });
    assert.equal(cache.store.has('provider:prov-1'), false);

    cache.store.set('provider:prov-1', { id: 'prov-1' });
    await services.create(req, { name: 'Checkup', durationMinutes: 30, pricePaise: 50000 });
    assert.equal(cache.store.has('provider:prov-1'), false);

    cache.store.set('provider:prov-1', { id: 'prov-1' });
    await services.update(req, 'svc-1', { isActive: false });
    assert.equal(cache.store.has('provider:prov-1'), false);
    assert.equal(cache.calls.del.length, 3);
  });

  it('does not cache missing or unpublished providers', async () => {
    const cache = createFakeCache();
    const prisma = { providerProfile: { findFirst: async () => null } };
    const controller = new ProvidersController(prisma, cache);
    await assert.rejects(() => controller.one('missing'), NotFoundException);
    assert.equal(cache.calls.set.length, 0);
  });
});
