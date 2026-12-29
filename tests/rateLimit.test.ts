// Checks per-user rate limiting without needing a network socket.
import './no-network.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Request, Response } from 'express';
import { createRateLimiter } from '../server/rateLimit.ts';

function invoke(limiter: ReturnType<typeof createRateLimiter>, userId: string) {
  let passed = false;
  let statusCode = 200;
  let body: unknown;
  const headers: Record<string, string> = {};

  const req = { ip: '127.0.0.1' } as Request;
  const res = {
    locals: { identity: { role: 'creator', id: userId } },
    set(name: string, value: string) {
      headers[name] = value;
      return this;
    },
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: unknown) {
      body = payload;
      return this;
    },
  } as unknown as Response;

  limiter(req, res, () => {
    passed = true;
  });
  return { passed, statusCode, body, headers };
}

test('rate limiter allows requests up to the limit, then returns 429 with Retry-After', () => {
  let time = 1_000;
  const limiter = createRateLimiter({ windowMs: 10_000, max: 2, now: () => time });

  assert.equal(invoke(limiter, 'user-a').passed, true);
  assert.equal(invoke(limiter, 'user-a').passed, true);

  const blocked = invoke(limiter, 'user-a');
  assert.equal(blocked.passed, false);
  assert.equal(blocked.statusCode, 429);
  assert.equal(blocked.headers['Retry-After'], '10');
  assert.deepEqual(blocked.body, { error: 'Too many requests right now. Please wait a moment and try again.' });

  // Another user has their own separate bucket.
  assert.equal(invoke(limiter, 'user-b').passed, true);

  // Once the window expires, the first user can make requests again.
  time += 10_000;
  assert.equal(invoke(limiter, 'user-a').passed, true);
});
