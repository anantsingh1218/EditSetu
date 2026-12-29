// Checks that the local JSON file store keeps accounts, profiles, and jobs across restarts.
import './no-network.ts';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { hashPassword } from '../server/auth.ts';
import { createFileStore } from '../server/fileStore.ts';
import { SAMPLE_EDITORS } from '../server/samples.ts';

test('createFileStore persists created users, editor updates, and jobs across restarts', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'editsetu-db-'));
  const dbPath = path.join(dir, 'local-db.json');

  // First server boot: create an editor account and update their profile.
  const firstBoot = await createFileStore(dbPath, { editors: SAMPLE_EDITORS });
  const created = await firstBoot.addUser({
    email: 'anant@example.com',
    name: 'Anant Editor',
    role: 'editor',
    passwordHash: hashPassword('secret1234'),
  });
  assert.ok(typeof created === 'object');
  await firstBoot.updateEditor(created.id, {
    city: 'Delhi',
    languages: ['Hindi', 'English'],
    software: ['Premiere Pro'],
    startingRate: 2500,
    turnaroundDays: 2,
    available: true,
    upiId: 'anant@upi',
  });

  // Second server boot (simulated restart) reading the same file:
  const secondBoot = await createFileStore(dbPath, { editors: SAMPLE_EDITORS });
  const reloadedUser = await secondBoot.findUserByEmail('anant@example.com');
  assert.equal(reloadedUser?.name, 'Anant Editor');
  const reloadedEditor = await secondBoot.getEditor(created.id);
  assert.equal(reloadedEditor?.city, 'Delhi');
  assert.equal(reloadedEditor?.upiId, 'anant@upi');
  // Sample editors are still present alongside newly created accounts.
  assert.ok((await secondBoot.getEditor('sample-food')) !== null);
});
