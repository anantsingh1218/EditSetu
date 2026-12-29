// Checks structured JSON logging and secret redaction offline.
import './no-network.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { logServerError, severityForStatus } from '../server/logger.ts';

test('severityForStatus maps HTTP codes to Cloud Logging levels', () => {
  assert.equal(severityForStatus(200), 'INFO');
  assert.equal(severityForStatus(304), 'INFO');
  assert.equal(severityForStatus(404), 'WARNING');
  assert.equal(severityForStatus(429), 'WARNING');
  assert.equal(severityForStatus(500), 'ERROR');
});

test('logServerError outputs valid JSON and redacts GEMINI_API_KEY', () => {
  const lines: string[] = [];
  process.env.GEMINI_API_KEY = 'super-secret-gemini-key';
  try {
    logServerError('test_failure', new Error('failed with super-secret-gemini-key'), (line) => lines.push(line));
  } finally {
    delete process.env.GEMINI_API_KEY;
  }
  assert.equal(lines.length, 1);
  assert.ok(!lines[0].includes('super-secret-gemini-key'));
  const parsed = JSON.parse(lines[0]) as { severity: string; message: string; error: string };
  assert.equal(parsed.severity, 'ERROR');
  assert.equal(parsed.message, 'test_failure');
  assert.match(parsed.error, /\[hidden\]/);
});
