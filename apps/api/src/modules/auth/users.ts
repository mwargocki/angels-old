import fs from 'node:fs';

/** Konta: `login:hash` oddzielone białymi znakami lub przecinkami. Linie zaczynające się od `#` to komentarze. */
export function parseUsers(text: string): Map<string, string> {
  const users = new Map<string, string>();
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

/** Konta ze zmiennej środowiskowej, uzupełnione i nadpisane tymi z pliku. */
export function loadUsers({
  usersFile,
  usersInline,
}: {
  usersFile: string | null;
  usersInline: string;
}): Map<string, string> {
  const users = parseUsers(usersInline);
  if (usersFile) {
    for (const [login, hash] of parseUsers(fs.readFileSync(usersFile, 'utf8'))) {
      users.set(login, hash);
    }
  }
  return users;
}
