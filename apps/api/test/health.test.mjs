import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import healthModule from '../dist/health.controller.js';

const { HealthController } = healthModule;

describe('HealthController readiness reporting', () => {
  it('returns ok status along with database and cache state', async () => {
    const prisma = { $queryRaw: async () => [{ '?column?': 1 }] };
    for (const cacheState of ['ok', 'degraded', 'disabled']) {
      const controller = new HealthController(prisma, { status: async () => cacheState });
      const result = await controller.check();
      assert.equal(result.status, 'ok');
      assert.equal(result.database, 'ok');
      assert.equal(result.cache, cacheState);
      assert.ok(Number.isFinite(Date.parse(result.timestamp)));
    }
  });

  it('propagates database failures so readiness probes fail loudly', async () => {
    const prisma = { $queryRaw: async () => { throw new Error('db unreachable'); } };
    const controller = new HealthController(prisma, { status: async () => 'ok' });
    await assert.rejects(() => controller.check(), /db unreachable/);
  });
});
