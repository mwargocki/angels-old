import { AppError } from '../../http/app-error';
import type { LoginLimiter } from './login-limiter';
import { getDummyHash, verifyPassword } from './password';
import type { Session, SessionStore } from './session-store';

/** Czas, po którym klient może ponowić logowanie po wyczerpaniu limitu (sekundy). */
export const RETRY_AFTER_SECONDS = 300;

export class AuthService {
  constructor(
    private readonly users: ReadonlyMap<string, string>,
    private readonly sessions: SessionStore,
    private readonly limiter: LoginLimiter,
  ) {}

  getSession(id: string | undefined): Session | null {
    return this.sessions.get(id);
  }

  async login(input: {
    username: string;
    password: string;
    ip: string;
    previousSessionId?: string;
  }): Promise<Session> {
    const attempt = this.limiter.acquire(input.ip);
    if (!attempt) {
      throw new AppError(429, 'rate_limited', { 'Retry-After': String(RETRY_AFTER_SECONDS) });
    }

    // Dla nieznanego użytkownika weryfikujemy hasło wobec sztucznego hasha,
    // żeby odpowiedź trwała tyle samo i nie zdradzała, czy konto istnieje.
    const known = this.users.has(input.username);
    const hash = this.users.get(input.username) ?? (await getDummyHash());
    const valid = await verifyPassword(input.password, hash);
    if (!known || !valid) throw new AppError(401, 'invalid_credentials');

    this.limiter.refund(input.ip, attempt);
    // Nowy identyfikator przy każdym logowaniu: stara sesja przestaje działać.
    if (input.previousSessionId) this.sessions.destroy(input.previousSessionId);
    return this.sessions.create(input.username);
  }

  logout(sessionId: string): void {
    this.sessions.destroy(sessionId);
  }
}
