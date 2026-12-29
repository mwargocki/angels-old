// Generuje wpis konta dla USERS_FILE / ANGELS_USERS.
//   pnpm --filter @angels/api hash-password alice    wypisuje  alice:scrypt$...
//   pnpm --filter @angels/api hash-password          wypisuje sam hash
// W terminalu hasło wpisuje się w ukrytym polu (dwukrotnie). Gdy stdin jest potokiem,
// hasło jest czytane z niego, np.:  printf '%s' "$PW" | pnpm --filter @angels/api hash-password alice
import { hashPassword } from '../modules/auth/password';

function readHidden(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const { stdin, stdout } = process;
    stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let value = '';
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === '\u0003') {
          stdin.setRawMode(false);
          stdout.write('\n');
          reject(new Error('Przerwano.'));
          return;
        }
        if (char === '\r' || char === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          stdout.write('\n');
          resolve(value);
          return;
        }
        if (char === '\u007f' || char === '\b') value = [...value].slice(0, -1).join('');
        else value += char;
      }
    };
    stdin.on('data', onData);
  });
}

async function readPiped(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks)
    .toString('utf8')
    .replace(/\r?\n$/, '');
}

async function main(): Promise<void> {
  const login = process.argv[2];
  if (login && /[\s,:]/.test(login)) {
    throw new Error('Login nie może zawierać spacji, przecinków ani dwukropków.');
  }

  let password: string;
  if (process.stdin.isTTY) {
    password = await readHidden('Hasło: ');
    const again = await readHidden('Powtórz hasło: ');
    if (password !== again) throw new Error('Hasła nie są takie same.');
  } else {
    password = await readPiped();
  }
  if (!password) throw new Error('Hasło nie może być puste.');

  const hash = await hashPassword(password);
  console.log(login ? `${login}:${hash}` : hash);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
