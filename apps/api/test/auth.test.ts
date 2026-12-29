import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LoginLimiter } from '../src/modules/auth/login-limiter';
import { hashPassword, verifyPassword } from '../src/modules/auth/password';
import { loadUsers, parseUsers } from '../src/modules/auth/users';

describe('hasła', () => {
  it('hashuje z losową solą i weryfikuje w formacie scrypt', async () => {
    const a = await hashPassword('s3cret');
    const b = await hashPassword('s3cret');
    expect(a).not.toBe(b);
    expect(a).toMatch(/^scrypt\$32768\$8\$3\$/);
    expect(await verifyPassword('s3cret', a)).toBe(true);
    expect(await verifyPassword('S3cret', a)).toBe(false);
    expect(await verifyPassword('', a)).toBe(false);
    expect(a).not.toMatch(/s3cret/);
  });

  it('weryfikuje starszy format pbkdf2-sha256', async () => {
    const salt = crypto.randomBytes(16);
    const key = crypto.pbkdf2Sync('old-pass', salt, 210_000, 32, 'sha256');
    const stored = `pbkdf2-sha256$210000$${salt.toString('base64')}$${key.toString('base64')}`;
    expect(await verifyPassword('old-pass', stored)).toBe(true);
    expect(await verifyPassword('other', stored)).toBe(false);
  });

  it('nigdy nie weryfikuje uszkodzonych wpisów', async () => {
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
    for (const stored of damaged) {
      expect(await verifyPassword('pw', stored), String(stored)).toBe(false);
    }
    expect(await verifyPassword('x'.repeat(5000), good)).toBe(false);
  });
});

describe('lista kont', () => {
  it('rozbiera linie, przecinki i komentarze oraz rozróżnia wielkość liter w loginach', () => {
    const users = parseUsers('# comment\nAlice:h1, bob:h2\n\nalice:h3 broken-entry');
    expect([...users]).toEqual([
      ['Alice', 'h1'],
      ['bob', 'h2'],
      ['alice', 'h3'],
    ]);
  });

  it('czyta konta z USERS_FILE i ze zmiennej (plik wygrywa)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'angels-users-'));
    const file = path.join(dir, 'users.txt');
    fs.writeFileSync(file, '# accounts\ndave:fromfile\n');
    const users = loadUsers({ usersFile: file, usersInline: 'dave:inline erin:inline' });
    fs.rmSync(dir, { recursive: true, force: true });
    expect([...users]).toEqual([
      ['dave', 'fromfile'],
      ['erin', 'inline'],
    ]);
  });
});

describe('narzędzie hash-password', () => {
  const apiDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const run = (args: string[], input: string) =>
    spawnSync(process.execPath, ['--import', 'tsx', 'src/cli/hash-password.ts', ...args], {
      cwd: apiDir,
      input,
      encoding: 'utf8',
    });

  it('wypisuje "login:hash" dla hasła ze stdin i hash się weryfikuje', async () => {
    const result = run(['carol'], 'tr0ub4dor&3\n');
    expect(result.status, result.stderr).toBe(0);
    const users = parseUsers(result.stdout);
    expect([...users.keys()]).toEqual(['carol']);
    expect(await verifyPassword('tr0ub4dor&3', users.get('carol'))).toBe(true);
    expect(await verifyPassword('tr0ub4dor&4', users.get('carol'))).toBe(false);
  });

  it('odmawia pustego hasła i loginu z dwukropkiem', () => {
    expect(run(['carol'], '\n').status).toBe(1);
    expect(run(['a:b'], 'x').status).toBe(1);
  });
});

describe('limiter prób logowania', () => {
  it('pozwala na 5, blokuje szóstą i zapomina po oknie czasowym', () => {
    let now = 0;
    const limiter = new LoginLimiter(5, 300_000, () => now);
    for (let i = 0; i < 5; i += 1) expect(limiter.acquire('ip')).toBeTruthy();
    expect(limiter.acquire('ip')).toBeNull();
    expect(limiter.acquire('other')).toBeTruthy();
    now = 299_999;
    expect(limiter.acquire('ip')).toBeNull();
    now = 300_001;
    expect(limiter.acquire('ip')).toBeTruthy();
  });

  it('zwraca udaną próbę', () => {
    const limiter = new LoginLimiter(1);
    const attempt = limiter.acquire('ip')!;
    expect(limiter.acquire('ip')).toBeNull();
    limiter.refund('ip', attempt);
    expect(limiter.acquire('ip')).toBeTruthy();
  });
});
