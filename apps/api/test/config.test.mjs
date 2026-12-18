import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import configModule from '../dist/common/config.js';

const { requiredEnv, validateEnvironment } = configModule;

const envKeys = ['DATABASE_URL', 'JWT_SECRET', 'JWT_REFRESH_SECRET'];
const original = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));

afterEach(() => {
  for (const key of envKeys) {
    if (original[key] === undefined) delete process.env[key];
    else process.env[key] = original[key];
  }
});

describe('environment configuration', () => {
  it('returns configured variables and throws when missing', () => {
    process.env.DATABASE_URL = 'postgresql://localhost:5432/slotly';
    assert.equal(requiredEnv('DATABASE_URL'), 'postgresql://localhost:5432/slotly');
    delete process.env.DATABASE_URL;
    assert.throws(() => requiredEnv('DATABASE_URL'), /DATABASE_URL is required/);
  });

  it('rejects short secrets and identical JWT secrets', () => {
    process.env.DATABASE_URL = 'postgresql://localhost:5432/slotly';
    process.env.JWT_SECRET = 'short-secret';
    process.env.JWT_REFRESH_SECRET = 'b'.repeat(32);
    assert.throws(() => validateEnvironment(), /JWT_SECRET must be at least 32 characters/);

    const shared = 'a'.repeat(32);
    process.env.JWT_SECRET = shared;
    process.env.JWT_REFRESH_SECRET = shared;
    assert.throws(() => validateEnvironment(), /must be different/);
  });

  it('accepts distinct secrets of at least 32 characters', () => {
    process.env.DATABASE_URL = 'postgresql://localhost:5432/slotly';
    process.env.JWT_SECRET = 'a'.repeat(32);
    process.env.JWT_REFRESH_SECRET = 'b'.repeat(32);
    assert.doesNotThrow(() => validateEnvironment());
  });
});
