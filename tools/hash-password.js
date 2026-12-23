// Generates an account line for USERS_FILE / ANGELS_USERS.
//   npm run hash-password -- alice      prints  alice:scrypt$...
//   npm run hash-password               prints just the hash
// On a terminal the password is typed at a hidden prompt (twice). When stdin is piped,
// the password is read from it, e.g.:  printf '%s' "$PW" | npm run hash-password -- alice
import { hashPassword } from '../src/auth.js';

function readHidden(prompt) {
  return new Promise((resolve, reject) => {
    const { stdin, stdout } = process;
    stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let value = '';
    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === '\u0003') {
          stdin.setRawMode(false);
          stdout.write('\n');
          reject(new Error('Cancelled'));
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

async function readPiped() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
}

async function main() {
  const login = process.argv[2];
  if (login && /[\s,:]/.test(login)) {
    throw new Error('The login must not contain spaces, commas or colons.');
  }

  let password;
  if (process.stdin.isTTY) {
    password = await readHidden('Password: ');
    const again = await readHidden('Repeat password: ');
    if (password !== again) throw new Error('Passwords do not match.');
  } else {
    password = await readPiped();
  }
  if (!password) throw new Error('The password must not be empty.');

  const hash = await hashPassword(password);
  console.log(login ? `${login}:${hash}` : hash);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
