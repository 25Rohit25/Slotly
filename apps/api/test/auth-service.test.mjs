import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import authControllerModule from '../dist/auth/auth.controller.js';
import authServiceModule from '../dist/auth/auth.service.js';

const { AuthController } = authControllerModule;
const { AuthService } = authServiceModule;

describe('authentication lifecycle guards', () => {
  it('blocks ADMIN self-registration and maps duplicate emails to 409', async () => {
    const service = new AuthService({}, {});
    await assert.rejects(
      () => service.register({ email: 'admin@slotly.test', firstName: 'A', lastName: 'B', password: 'password1234', role: 'ADMIN' }),
      BadRequestException,
    );

    const dupPrisma = {
      user: {
        create: async () => {
          throw new Prisma.PrismaClientKnownRequestError('Unique constraint failed', { code: 'P2002', clientVersion: '5.22.0' });
        },
      },
    };
    const dupService = new AuthService(dupPrisma, {});
    await assert.rejects(
      () => dupService.register({ email: 'User@Slotly.Test ', firstName: 'Test', lastName: 'User', password: 'password1234', role: 'CUSTOMER' }),
      ConflictException,
    );
  });

  it('rejects missing refresh tokens and wrong token types', async () => {
    const jwt = { verifyAsync: async () => ({ sub: 'u-1', type: 'access' }) };
    const service = new AuthService({}, jwt);
    await assert.rejects(() => service.refresh(undefined), UnauthorizedException);
    await assert.rejects(() => service.refresh('some-token'), UnauthorizedException);
  });

  it('rate-limits register and refresh and clears matching cookie options on logout', async () => {
    const limitKeys = [];
    const cleared = [];
    const cache = { limit: async (key) => { limitKeys.push(key); } };
    const auth = {
      register: async () => ({ accessToken: 'a', refreshToken: 'r', user: { id: 'u-1' } }),
      refresh: async () => ({ accessToken: 'a2', refreshToken: 'r2', user: { id: 'u-1' } }),
      logout: async (token) => ({ success: true, token }),
    };
    const controller = new AuthController(auth, cache);
    const response = {
      cookie: () => {},
      clearCookie: (name, options) => { cleared.push({ name, options }); },
    };

    await controller.register({}, { ip: '127.0.0.1' }, response);
    await controller.refresh({ ip: '127.0.0.1', headers: { cookie: 'slotly_refresh=abc%20def' } }, response);
    const logoutResult = await controller.logout({ headers: { cookie: 'slotly_refresh=%E0%A4%A' } }, response);

    assert.deepEqual(limitKeys, ['rate:register:127.0.0.1', 'rate:refresh:127.0.0.1']);
    assert.equal(logoutResult.token, undefined);
    assert.equal(cleared[0].name, 'slotly_refresh');
    assert.equal(cleared[0].options.httpOnly, true);
    assert.equal(cleared[0].options.sameSite, 'lax');
    assert.equal(cleared[0].options.path, '/auth');
  });
});
