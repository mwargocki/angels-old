import type { IncomingMessage } from 'node:http';

/** Typ z nagłówka `Content-Type`, bez parametrów, małymi literami. */
export function contentType(req: IncomingMessage): string {
  return String(req.headers['content-type'] ?? '')
    .split(';')[0]!
    .trim()
    .toLowerCase();
}

/**
 * Adres używany do ograniczania prób logowania. Nagłówkom przekierowania wierzymy tylko wtedy,
 * gdy operator zadeklarował zaufane proxy. Wtedy liczy się ostatni wpis, bo dopisało go proxy.
 */
export function clientIp(req: IncomingMessage, trustProxy: boolean): string {
  if (trustProxy) {
    const forwarded = String(req.headers['x-forwarded-for'] ?? '')
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    const last = forwarded[forwarded.length - 1];
    if (last) return last;
  }
  return req.socket.remoteAddress ?? 'unknown';
}

/** Czy połączenie klienta jest przez HTTPS (bezpośrednio albo przez zaufane proxy). */
export function isHttps(
  req: IncomingMessage,
  { cookieSecure, trustProxy }: { cookieSecure: boolean; trustProxy: boolean },
): boolean {
  return cookieSecure || (trustProxy && req.headers['x-forwarded-proto'] === 'https');
}

/**
 * Po odrzuceniu zbyt dużego uploadu czytamy i porzucamy resztę żądania, żeby klient mógł
 * dokończyć wysyłanie i zobaczył 413, a nie zerwane połączenie. Powyżej `limit` bajtów rozłączamy.
 */
export function discardBody(req: IncomingMessage, limit = 64 * 1024 * 1024): void {
  let seen = 0;
  req.on('data', (chunk: Buffer) => {
    seen += chunk.length;
    if (seen > limit) req.destroy();
  });
  req.resume();
}
