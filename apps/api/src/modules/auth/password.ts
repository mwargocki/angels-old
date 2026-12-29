import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt) as (
  password: string,
  salt: Buffer,
  keyLength: number,
  options: crypto.ScryptOptions,
) => Promise<Buffer>;
const pbkdf2 = promisify(crypto.pbkdf2);

// Koszt scrypt: N=2^15, r=8, p=3 (kombinacja zalecana przez OWASP), 32 MiB pamięci na hash.
const SCRYPT = { N: 2 ** 15, r: 8, p: 3, keyLength: 32, saltLength: 16 };
const SCRYPT_MAX_MEMORY = 256 * 1024 * 1024;
const MIN_KEY_BYTES = 16;
const MIN_SALT_BYTES = 16;
export const MAX_PASSWORD_LENGTH = 1024;

/** Format: `scrypt$N$r$p$<sól base64>$<klucz base64>`. */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(SCRYPT.saltLength);
  const key = await scrypt(password, salt, SCRYPT.keyLength, {
    N: SCRYPT.N,
    r: SCRYPT.r,
    p: SCRYPT.p,
    maxmem: SCRYPT_MAX_MEMORY,
  });
  return [
    'scrypt',
    SCRYPT.N,
    SCRYPT.r,
    SCRYPT.p,
    salt.toString('base64'),
    key.toString('base64'),
  ].join('$');
}

const isPowerOfTwo = (n: number) => Number.isInteger(n) && n > 1 && (n & (n - 1)) === 0;
const inRange = (n: number, min: number, max: number) =>
  Number.isInteger(n) && n >= min && n <= max;

interface Derived {
  actual: Buffer;
  expected: Buffer;
}

async function derive(password: string, stored: string): Promise<Derived | null> {
  const parts = String(stored).split('$');

  if (parts[0] === 'scrypt' && parts.length === 6) {
    const [, n, r, p, saltB64, keyB64] = parts as [string, string, string, string, string, string];
    const N = Number(n);
    const R = Number(r);
    const P = Number(p);
    const salt = Buffer.from(saltB64, 'base64');
    const expected = Buffer.from(keyB64, 'base64');
    // Parametry z pliku kont traktujemy jak dane niezaufane: nie pozwalamy na absurdalny koszt.
    if (!isPowerOfTwo(N) || N < 2 ** 14 || N > 2 ** 17) return null;
    if (!inRange(R, 1, 16) || !inRange(P, 1, 16)) return null;
    if (salt.length < MIN_SALT_BYTES || expected.length < MIN_KEY_BYTES) return null;
    const actual = await scrypt(password, salt, expected.length, {
      N,
      r: R,
      p: P,
      maxmem: SCRYPT_MAX_MEMORY,
    });
    return { actual, expected };
  }

  // Starszy format: `pbkdf2-sha256$<iteracje>$<sól base64>$<klucz base64>`.
  if (parts[0] === 'pbkdf2-sha256' && parts.length === 4) {
    const [, iterations, saltB64, keyB64] = parts as [string, string, string, string];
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

/** Uszkodzony albo nieznany hash nigdy nie przechodzi weryfikacji. */
export async function verifyPassword(password: unknown, stored: unknown): Promise<boolean> {
  try {
    if (typeof password !== 'string' || password.length > MAX_PASSWORD_LENGTH) return false;
    const result = await derive(password, String(stored));
    if (!result) return false;
    return (
      result.actual.length === result.expected.length &&
      crypto.timingSafeEqual(result.actual, result.expected)
    );
  } catch {
    return false;
  }
}

let dummyHash: Promise<string> | undefined;

/**
 * Hash sprawdzany dla nieznanych użytkowników, żeby kosztowali tyle czasu co błędne hasło.
 * Liczony przy pierwszym użyciu, a nie przy imporcie modułu.
 */
export function getDummyHash(): Promise<string> {
  dummyHash ??= hashPassword(crypto.randomBytes(16).toString('hex'));
  return dummyHash;
}
