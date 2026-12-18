import { HttpException, HttpStatus, Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

const ATOMIC_RATE_LIMIT_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
return count
`;

@Injectable()
export class CacheService implements OnModuleDestroy {
  private readonly redis = process.env.REDIS_URL ? new Redis(process.env.REDIS_URL, { lazyConnect: true, enableOfflineQueue: false, maxRetriesPerRequest: 0, connectTimeout: 500 }) : null;
  private readonly localLimits = new Map<string, { count: number; expires: number }>();
  private connecting: Promise<Redis | null> | null = null;
  private retryAfter = 0;

  constructor() { this.redis?.on('error', () => { this.retryAfter = Date.now() + 5000; }); }

  private async client(): Promise<Redis | null> {
    if (!this.redis) return null;
    if (this.redis.status === 'ready') return this.redis;
    if (Date.now() < this.retryAfter) return null;
    if (!this.connecting) this.connecting = this.redis.connect().then(() => this.redis).catch(() => { this.retryAfter = Date.now() + 5000; return null; }).finally(() => { this.connecting = null; });
    return this.connecting;
  }

  async get<T>(key: string): Promise<T | null> {
    const client = await this.client();
    if (!client) return null;
    try { const value = await client.get(key); return value ? JSON.parse(value) as T : null; }
    catch { this.retryAfter = Date.now() + 5000; return null; }
  }

  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    const client = await this.client();
    if (!client) return;
    try { await client.set(key, JSON.stringify(value), 'EX', ttlSeconds); }
    catch { this.retryAfter = Date.now() + 5000; }
  }

  async del(key: string): Promise<void> {
    const client = await this.client();
    if (!client) return;
    try { await client.del(key); }
    catch { this.retryAfter = Date.now() + 5000; }
  }

  async status(): Promise<'ok' | 'degraded' | 'disabled'> {
    if (!this.redis) return 'disabled';
    const client = await this.client();
    if (!client) return 'degraded';
    try {
      const reply = await client.ping();
      return reply === 'PONG' ? 'ok' : 'degraded';
    } catch {
      this.retryAfter = Date.now() + 5000;
      return 'degraded';
    }
  }

  async limit(key: string, max: number, windowSeconds: number): Promise<void> {
    const client = await this.client();
    if (client) {
      try {
        const count = Number(await client.eval(ATOMIC_RATE_LIMIT_SCRIPT, 1, key, windowSeconds));
        if (count > max) throw new HttpException('Too many requests. Please try again shortly.', HttpStatus.TOO_MANY_REQUESTS);
        return;
      } catch (error) { if (error instanceof HttpException) throw error; this.retryAfter = Date.now() + 5000; }
    }
    // An in-process limit still protects a single API instance during Redis outages.
    const now = Date.now();
    const current = this.localLimits.get(key);
    const entry = !current || current.expires <= now ? { count: 1, expires: now + windowSeconds * 1000 } : { count: current.count + 1, expires: current.expires };
    this.localLimits.set(key, entry);
    if (this.localLimits.size > 10000) {
      for (const [name, value] of this.localLimits) if (value.expires <= now) this.localLimits.delete(name);
      if (this.localLimits.size > 10000) this.localLimits.delete(this.localLimits.keys().next().value!);
    }
    if (entry.count > max) throw new HttpException('Too many requests. Please try again shortly.', HttpStatus.TOO_MANY_REQUESTS);
  }

  async onModuleDestroy() { if (this.redis) this.redis.disconnect(); }
}
