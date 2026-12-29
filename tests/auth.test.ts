// Checks password hashing, signed session cookies, and strict auth header rejection.
import './no-network.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Request, Response } from 'express';
import { hashPassword, SESSION_COOKIE, signSession, verifyPassword, verifySession } from '../server/auth.ts';
import { identify } from '../server/roles.ts';
import { SAMPLE_EDITORS } from '../server/samples.ts';
import { createMemoryStore } from '../server/store.ts';

const SECRET = 'test-session-secret-key-32-chars';

test('scrypt password hashing verifies matching passwords and rejects wrong ones', () => {
  const hash = hashPassword('correct horse battery staple');
  assert.equal(verifyPassword('correct horse battery staple', hash), true);
  assert.equal(verifyPassword('wrong password', hash), false);
  assert.equal(verifyPassword('anything', 'malformed'), false);
});

test('encrypted session tokens hide raw user IDs and reject tampering or expiry', () => {
  const token = signSession({ role: 'creator', id: 'secret-user-123', name: 'Anant' }, SECRET, 1_000);
  // Raw ID must never appear in the token or in any base64url-decoded segment.
  assert.ok(!token.includes('secret-user-123'));
  for (const part of token.split('.')) {
    assert.ok(!Buffer.from(part, 'base64url').toString('utf8').includes('secret-user-123'));
  }

  assert.deepEqual(verifySession(token, SECRET, 1_010), { role: 'creator', id: 'secret-user-123', name: 'Anant' });
  assert.equal(verifySession(`${token}tampered`, SECRET, 1_010), null);
  assert.equal(verifySession(token, 'wrong-secret', 1_010), null);
  assert.equal(verifySession(token, SECRET, 1_000 + 60 * 60 * 24 * 8), null);
});

test('strict identify rejects forged X-Role/X-User-Id headers and accepts signed session cookies', async () => {
  const store = createMemoryStore({ editors: SAMPLE_EDITORS });
  const middleware = identify(store, { authSecret: SECRET });

  async function run(headers: Record<string, string>) {
    let passed = false;
    let statusCode = 200;
    const locals: Record<string, unknown> = {};
    const req = {
      get(name: string) {
        return headers[name.toLowerCase()];
      },
    } as unknown as Request;
    const res = {
      locals,
      status(code: number) {
        statusCode = code;
        return this;
      },
      json() {
        return this;
      },
    } as unknown as Response;

    await middleware(req, res, () => {
      passed = true;
    });
    return { passed, statusCode, locals };
  }

  // Forged headers must be rejected with 401 when authSecret is set.
  const forged = await run({ 'x-role': 'creator', 'x-user-id': 'a'.repeat(32) });
  assert.equal(forged.passed, false);
  assert.equal(forged.statusCode, 401);

  // Valid signed cookie passes and populates res.locals.identity.
  const token = signSession({ role: 'editor', id: 'sample-food' }, SECRET);
  const authed = await run({ cookie: `${SESSION_COOKIE}=${encodeURIComponent(token)}` });
  assert.equal(authed.passed, true);
  assert.deepEqual(authed.locals.identity, { role: 'editor', id: 'sample-food' });
});
