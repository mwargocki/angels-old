import crypto from 'node:crypto';
import fs from 'node:fs';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt);
const pbkdf2 = promisify(crypto.pbkdf2);

// scrypt cost: N=2^15, r=8, p=3 (an OWASP-recommended combination), 32 MiB of memory per hash.
const SCRYPT = { N: 2 ** 15, r: 8, p: 3, keyLength: 32, saltLength: 16 };
const SCRYPT_MAX_MEMORY = 256 * 1024 * 1024;
const MIN_KEY_BYTES = 16;
const MIN_SALT_BYTES = 16;
export const MAX_PASSWORD_LENGTH = 1024;

// Format: scrypt$N$r$p$<salt base64>$<key base64>
export async function hashPassword(password) {
  const salt = crypto.randomBytes(SCRYPT.saltLength);
  const key = await scrypt(password, salt, SCRYPT.keyLength, {
    N: SCRYPT.N,
    r: SCRYPT.r,
    p: SCRYPT.p,
    maxmem: SCRYPT_MAX_MEMORY,
  });
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('base64'), key.toString('base64')].join('$');
}

const isPowerOfTwo = (n) => Number.isInteger(n) && n > 1 && (n & (n - 1)) === 0;
const inRange = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;

async function derive(password, stored) {
  const parts = String(stored).split('$');
  if (parts[0] === 'scrypt' && parts.length === 6) {
    const [, n, r, p, saltB64, keyB64] = parts;
    const N = Number(n);
    const R = Number(r);
    const P = Number(p);
    const salt = Buffer.from(saltB64, 'base64');
    const expected = Buffer.from(keyB64, 'base64');
    if (!isPowerOfTwo(N) || N < 2 ** 14 || N > 2 ** 17) return null;
    if (!inRange(R, 1, 16) || !inRange(P, 1, 16)) return null;
    if (salt.length < MIN_SALT_BYTES || expected.length < MIN_KEY_BYTES) return null;
    const actual = await scrypt(password, salt, expected.length, { N, r: R, p: P, maxmem: SCRYPT_MAX_MEMORY });
    return { actual, expected };
  }
  // Legacy format: pbkdf2-sha256$<iterations>$<salt base64>$<key base64>
  if (parts[0] === 'pbkdf2-sha256' && parts.length === 4) {
    const [, iterations, saltB64, keyB64] = parts;
    const count = Number(iterations);
    const salt = Buffer.from(saltB64, 'base64');
    const expected = Buffer.from(keyB64, 'base64');
    if (!inRange(count, 1, 10_000_000)) return null;
    if (salt.length < MIN_SALT_BYTES || expected.length < MIN_KEY_BYTES) return null;
    const actual = await pbkdf2(password, salt, count, expected.length, 'sha256');
    return { actual, expected };
  }
  return null;
}

// A damaged or unknown hash never verifies.
export async function verifyPassword(password, stored) {
  try {
    if (typeof password !== 'string' || password.length > MAX_PASSWORD_LENGTH) return false;
    const result = await derive(password, stored);
    if (!result) return false;
    return result.actual.length === result.expected.length && crypto.timingSafeEqual(result.actual, result.expected);
  } catch {
    return false;
  }
}

// Verified for unknown users so that they cost about as much time as a wrong password.
export const DUMMY_HASH = await hashPassword(crypto.randomBytes(16).toString('hex'));

// Accounts: "login:hash" separated by whitespace or commas; lines starting with # are comments.
export function parseUsers(text) {
  const users = new Map();
  for (const line of String(text).split(/\r?\n/)) {
    if (line.trim().startsWith('#')) continue;
    for (const entry of line.split(/[\s,]+/)) {
      const colon = entry.indexOf(':');
      if (colon <= 0) continue;
      users.set(entry.slice(0, colon), entry.slice(colon + 1));
    }
  }
  return users;
}

export function loadUsers({ usersFile, usersInline }) {
  const users = parseUsers(usersInline || '');
  if (usersFile) {
    for (const [login, hash] of parseUsers(fs.readFileSync(usersFile, 'utf8'))) users.set(login, hash);
  }
  return users;
}

export function safeEqual(a, b) {
  const left = crypto.createHash('sha256').update(String(a)).digest();
  const right = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(left, right);
}

export class SessionStore {
  constructor({ ttlMs, now = Date.now }) {
    this.ttlMs = ttlMs;
    this.now = now;
    this.sessions = new Map();
  }

  create(user) {
    const id = crypto.randomBytes(32).toString('base64url');
    const session = { id, user, csrf: crypto.randomBytes(32).toString('base64url'), seen: this.now() };
    this.sessions.set(id, session);
    return session;
  }

  // Looking a session up also extends it: the timeout counts inactivity.
  get(id) {
    const session = id ? this.sessions.get(id) : undefined;
    if (!session) return null;
    if (this.now() - session.seen > this.ttlMs) {
      this.sessions.delete(id);
      return null;
    }
    session.seen = this.now();
    return session;
  }

  destroy(id) {
    this.sessions.delete(id);
  }

  clear() {
    this.sessions.clear();
  }

  sweep() {
    for (const [id, session] of this.sessions) {
      if (this.now() - session.seen > this.ttlMs) this.sessions.delete(id);
    }
  }
}

// At most `limit` failed attempts per `windowMs` for one key. An attempt is counted as
// soon as it starts and refunded on success, so a burst of parallel guesses cannot
// slip past the limit while the first ones are still being verified.
export class LoginLimiter {
  constructor({ limit = 5, windowMs = 5 * 60_000, now = Date.now } = {}) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.now = now;
    this.hits = new Map();
  }

  #recent(key) {
    const cutoff = this.now() - this.windowMs;
    const recent = (this.hits.get(key) || []).filter((entry) => entry.at > cutoff);
    if (recent.length) this.hits.set(key, recent);
    else this.hits.delete(key);
    return recent;
  }

  acquire(key) {
    const recent = this.#recent(key);
    if (recent.length >= this.limit) return null;
    const entry = { at: this.now() };
    recent.push(entry);
    this.hits.set(key, recent);
    return entry;
  }

  refund(key, entry) {
    const recent = this.#recent(key).filter((candidate) => candidate !== entry);
    if (recent.length) this.hits.set(key, recent);
    else this.hits.delete(key);
  }

  sweep() {
    for (const key of [...this.hits.keys()]) this.#recent(key);
  }
}
