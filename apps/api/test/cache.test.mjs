import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { HttpException, HttpStatus } from '@nestjs/common';
import cacheModule from '../dist/cache/cache.service.js';

const { CacheService } = cacheModule;
const originalRedisUrl = process.env.REDIS_URL;

afterEach(() => {
  if (originalRedisUrl === undefined) delete process.env.REDIS_URL;
  else process.env.REDIS_URL = originalRedisUrl;
});

describe('CacheService fallback and status', () => {
  it('reports disabled status and returns null/no-op when REDIS_URL is unset', async () => {
    delete process.env.REDIS_URL;
    const cache = new CacheService();
    assert.equal(await cache.status(), 'disabled');
    assert.equal(await cache.get('provider:1'), null);
    await assert.doesNotReject(() => cache.set('provider:1', { id: '1' }, 60));
    await assert.doesNotReject(() => cache.del('provider:1'));
    await cache.onModuleDestroy();
  });

  it('enforces local in-process rate limits when Redis is unavailable', async () => {
    delete process.env.REDIS_URL;
    const cache = new CacheService();
    await cache.limit('rate:test:user-1', 2, 60);
    await cache.limit('rate:test:user-1', 2, 60);
    await assert.rejects(
      () => cache.limit('rate:test:user-1', 2, 60),
      (error) => error instanceof HttpException && error.getStatus() === HttpStatus.TOO_MANY_REQUESTS,
    );
    await cache.limit('rate:test:user-2', 2, 60);
    await cache.onModuleDestroy();
  });

  it('resets local rate-limit counter after the window expires', async () => {
    delete process.env.REDIS_URL;
    const cache = new CacheService();
    await cache.limit('rate:test:expiry', 1, 0.05);
    await assert.rejects(() => cache.limit('rate:test:expiry', 1, 0.05));
    await new Promise((resolve) => setTimeout(resolve, 75));
    await assert.doesNotReject(() => cache.limit('rate:test:expiry', 1, 60));
    await cache.onModuleDestroy();
  });
});
