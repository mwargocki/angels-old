import crypto from 'node:crypto';

export interface Session {
  id: string;
  user: string;
  csrf: string;
  /** Moment ostatniej aktywności. Wygaśnięcie liczymy od bezczynności. */
  seen: number;
}

/** Porównanie w stałym czasie (przez skróty, więc długość wejścia niczego nie zdradza). */
export function safeEqual(a: unknown, b: unknown): boolean {
  const left = crypto.createHash('sha256').update(String(a)).digest();
  const right = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(left, right);
}

/** Sesje w pamięci: restart serwera wylogowuje wszystkich. */
export class SessionStore {
  private readonly sessions = new Map<string, Session>();

  constructor(
    private readonly ttlMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  create(user: string): Session {
    const id = crypto.randomBytes(32).toString('base64url');
    const session: Session = {
      id,
      user,
      csrf: crypto.randomBytes(32).toString('base64url'),
      seen: this.now(),
    };
    this.sessions.set(id, session);
    return session;
  }

  /** Odczyt przedłuża sesję: limit czasu dotyczy bezczynności. */
  get(id: string | undefined): Session | null {
    const session = id ? this.sessions.get(id) : undefined;
    if (!session) return null;
    if (this.now() - session.seen > this.ttlMs) {
      this.sessions.delete(session.id);
      return null;
    }
    session.seen = this.now();
    return session;
  }

  destroy(id: string): void {
    this.sessions.delete(id);
  }

  clear(): void {
    this.sessions.clear();
  }

  sweep(): void {
    for (const [id, session] of this.sessions) {
      if (this.now() - session.seen > this.ttlMs) this.sessions.delete(id);
    }
  }
}
