import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import filterModule from '../dist/common/http-exception.filter.js';
import guardModule from '../dist/auth/auth.guard.js';

const { ApiExceptionFilter } = filterModule;
const { AuthGuard } = guardModule;

function makeHost(requestId = 'req-123') {
  let statusCode = 0;
  let body = null;
  const response = {
    status(code) { statusCode = code; return response; },
    json(payload) { body = payload; return response; },
  };
  const request = { headers: { 'x-request-id': requestId } };
  return {
    host: { switchToHttp: () => ({ getResponse: () => response, getRequest: () => request }) },
    result: () => ({ statusCode, body }),
  };
}

function makeGuardContext(authHeader, roleMetadata) {
  const request = { headers: authHeader ? { authorization: authHeader } : {} };
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => () => {},
    getClass: () => class {},
  };
  const reflector = { getAllAndOverride: () => roleMetadata };
  return { context, request, reflector };
}

describe('ApiExceptionFilter and AuthGuard', () => {
  it('formats validation arrays and hides internal error details', () => {
    const filter = new ApiExceptionFilter();

    const validation = makeHost('req-val');
    filter.catch(new BadRequestException({ error: 'VALIDATION_ERROR', message: ['email must be valid', 'password is too short'] }), validation.host);
    assert.equal(validation.result().statusCode, 400);
    assert.equal(validation.result().body.error, 'VALIDATION_ERROR');
    assert.equal(validation.result().body.message, 'email must be valid; password is too short');
    assert.equal(validation.result().body.requestId, 'req-val');

    const prevError = console.error;
    console.error = () => {};
    try {
      const internal = makeHost('req-500');
      filter.catch(new Error('sensitive database stack trace'), internal.host);
      assert.equal(internal.result().statusCode, 500);
      assert.equal(internal.result().body.error, 'INTERNAL_ERROR');
      assert.equal(internal.result().body.message, 'An unexpected error occurred');
    } finally {
      console.error = prevError;
    }
  });

  it('rejects missing, non-access, inactive, and unauthorized-role tokens', async () => {
    process.env.JWT_SECRET = 'x'.repeat(32);

    const missing = makeGuardContext(undefined, undefined);
    const guardMissing = new AuthGuard({}, {}, missing.reflector);
    await assert.rejects(() => guardMissing.canActivate(missing.context), UnauthorizedException);

    const wrongType = makeGuardContext('Bearer tok', undefined);
    const guardWrongType = new AuthGuard({ verifyAsync: async () => ({ sub: 'u1', type: 'refresh' }) }, {}, wrongType.reflector);
    await assert.rejects(() => guardWrongType.canActivate(wrongType.context), UnauthorizedException);

    const inactive = makeGuardContext('Bearer tok', undefined);
    const guardInactive = new AuthGuard(
      { verifyAsync: async () => ({ sub: 'u1', type: 'access' }) },
      { user: { findUnique: async () => ({ id: 'u1', role: 'CUSTOMER', email: 'u@slotly.test', isActive: false }) } },
      inactive.reflector,
    );
    await assert.rejects(() => guardInactive.canActivate(inactive.context), UnauthorizedException);

    const forbidden = makeGuardContext('Bearer tok', ['PROVIDER']);
    const guardForbidden = new AuthGuard(
      { verifyAsync: async () => ({ sub: 'u1', type: 'access' }) },
      { user: { findUnique: async () => ({ id: 'u1', role: 'CUSTOMER', email: 'u@slotly.test', isActive: true }) } },
      forbidden.reflector,
    );
    await assert.rejects(() => guardForbidden.canActivate(forbidden.context), ForbiddenException);

    const allowed = makeGuardContext('Bearer tok', ['CUSTOMER']);
    const guardAllowed = new AuthGuard(
      { verifyAsync: async () => ({ sub: 'u1', type: 'access' }) },
      { user: { findUnique: async () => ({ id: 'u1', role: 'CUSTOMER', email: 'u@slotly.test', isActive: true }) } },
      allowed.reflector,
    );
    assert.equal(await guardAllowed.canActivate(allowed.context), true);
    assert.equal(allowed.request.user.id, 'u1');
  });
});
