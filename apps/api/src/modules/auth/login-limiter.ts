export interface Attempt {
  at: number;
}

/**
 * Co najwyżej `limit` prób na `windowMs` dla jednego klucza (adresu IP). Próbę liczymy od razu
 * na początku i zwracamy po sukcesie, więc seria równoległych zgadnięć nie prześlizgnie się
 * pod limitem, zanim pierwsze zostaną zweryfikowane.
 */
export class LoginLimiter {
  private readonly hits = new Map<string, Attempt[]>();

  constructor(
    private readonly limit = 5,
    private readonly windowMs = 5 * 60_000,
    private readonly now: () => number = Date.now,
  ) {}

  private recent(key: string): Attempt[] {
    const cutoff = this.now() - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((entry) => entry.at > cutoff);
    if (recent.length) this.hits.set(key, recent);
    else this.hits.delete(key);
    return recent;
  }

  /** Zwraca próbę albo `null`, gdy limit wyczerpany. */
  acquire(key: string): Attempt | null {
    const recent = this.recent(key);
    if (recent.length >= this.limit) return null;
    const entry: Attempt = { at: this.now() };
    recent.push(entry);
    this.hits.set(key, recent);
    return entry;
  }

  refund(key: string, entry: Attempt): void {
    const recent = this.recent(key).filter((candidate) => candidate !== entry);
    if (recent.length) this.hits.set(key, recent);
    else this.hits.delete(key);
  }

  sweep(): void {
    for (const key of [...this.hits.keys()]) this.recent(key);
  }
}
