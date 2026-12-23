import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { LoginLimiter, hashPassword, loadUsers, parseUsers, verifyPassword } from '../src/auth.js';

describe('passwords', () => {
  it('hashes with a random salt and verifies in the scrypt format', async () => {
    const a = await hashPassword('s3cret');
    const b = await hashPassword('s3cret');
    assert.notEqual(a, b);
    assert.match(a, /^scrypt\$32768\$8\$3\$/);
    assert.equal(await verifyPassword('s3cret', a), true);
    assert.equal(await verifyPassword('S3cret', a), false);
    assert.equal(await verifyPassword('', a), false);
    assert.doesNotMatch(a, /s3cret/);
  });

  it('verifies the legacy pbkdf2-sha256 format', async () => {
    const salt = crypto.randomBytes(16);
    const key = crypto.pbkdf2Sync('old-pass', salt, 210_000, 32, 'sha256');
    const stored = `pbkdf2-sha256$210000$${salt.toString('base64')}$${key.toString('base64')}`;
    assert.equal(await verifyPassword('old-pass', stored), true);
    assert.equal(await verifyPassword('other', stored), false);
  });

  it('never verifies damaged entries', async () => {
    const good = await hashPassword('pw');
    const parts = good.split('$');
    const damaged = [
      '',
      'garbage',
      'scrypt$',
      'scrypt$32768$8$3$$',
      `scrypt$32768$8$3$${parts[4]}$`,
      `scrypt$32768$8$3$AAAA$${parts[5]}`,
      `scrypt$3$8$3$${parts[4]}$${parts[5]}`,
      `scrypt$99999999999$8$3$${parts[4]}$${parts[5]}`,
      `scrypt$32768$8$3$${parts[4]}`,
      `pbkdf2-sha256$0$${parts[4]}$${parts[5]}`,
      'pbkdf2-sha256$1000$$',
      undefined,
      null,
    ];
    for (const stored of damaged) assert.equal(await verifyPassword('pw', stored), false, String(stored));
    assert.equal(await verifyPassword('x'.repeat(5000), good), false);
  });
});

describe('account list', () => {
  it('parses lines, commas, comments and keeps logins case-sensitive', () => {
    const users = parseUsers('# comment\nAlice:h1, bob:h2\n\nalice:h3 broken-entry');
    assert.deepEqual([...users], [['Alice', 'h1'], ['bob', 'h2'], ['alice', 'h3']]);
  });
});

describe('operator tooling', () => {
  const tool = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'tools', 'hash-password.js');

  it('hash-password prints "login:hash" for a password given on stdin, and the hash verifies', async () => {
    const run = spawnSync(process.execPath, [tool, 'carol'], { input: 'tr0ub4dor&3\n', encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    const users = parseUsers(run.stdout);
    assert.deepEqual([...users.keys()], ['carol']);
    assert.equal(await verifyPassword('tr0ub4dor&3', users.get('carol')), true);
    assert.equal(await verifyPassword('tr0ub4dor&4', users.get('carol')), false);
  });

  it('hash-password refuses an empty password and a login with a colon', () => {
    assert.equal(spawnSync(process.execPath, [tool, 'carol'], { input: '\n', encoding: 'utf8' }).status, 1);
    assert.equal(spawnSync(process.execPath, [tool, 'a:b'], { input: 'x', encoding: 'utf8' }).status, 1);
  });

  it('reads accounts from USERS_FILE and from the inline variable (the file wins)', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'angels-users-'));
    const file = path.join(dir, 'users.txt');
    fs.writeFileSync(file, '# accounts\ndave:fromfile\n');
    const users = loadUsers({ usersFile: file, usersInline: 'dave:inline erin:inline' });
    fs.rmSync(dir, { recursive: true, force: true });
    assert.deepEqual([...users], [['dave', 'fromfile'], ['erin', 'inline']]);
  });
});

describe('login limiter', () => {
  it('allows 5, blocks the sixth, and forgets after the window', () => {
    let now = 0;
    const limiter = new LoginLimiter({ limit: 5, windowMs: 300_000, now: () => now });
    for (let i = 0; i < 5; i += 1) assert.ok(limiter.acquire('ip'));
    assert.equal(limiter.acquire('ip'), null);
    assert.ok(limiter.acquire('other'));
    now = 299_999;
    assert.equal(limiter.acquire('ip'), null);
    now = 300_001;
    assert.ok(limiter.acquire('ip'));
  });

  it('refunds a successful attempt', () => {
    const limiter = new LoginLimiter({ limit: 1 });
    const attempt = limiter.acquire('ip');
    assert.equal(limiter.acquire('ip'), null);
    limiter.refund('ip', attempt);
    assert.ok(limiter.acquire('ip'));
  });
});
