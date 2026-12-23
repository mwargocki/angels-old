// Measures start time and memory (RSS) of the real server process (PRD section 3 and scenario step 17).
//   npm run measure
// Starts `node server.js` on a free port with a temporary data directory, then reports:
//   time to the first answer, RSS idle, after loading the page and all photos, and after
//   uploading three 5 MB photos (with the peak seen during the uploads).
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashPassword } from '../src/auth.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const freePort = () =>
  new Promise((resolve) => {
    const probe = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

const rssMb = (pid) => Number(execFileSync('ps', ['-o', 'rss=', '-p', String(pid)]).toString().trim()) / 1024;

const password = 'measure-me-please';
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'angels-measure-'));
const port = await freePort();
const base = `http://127.0.0.1:${port}`;
const hash = await hashPassword(password);

const started = performance.now();
const server = spawn(process.execPath, ['--no-warnings', 'server.js'], {
  cwd: root,
  env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, ANGELS_USERS: `m:${hash}` },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let log = '';
server.stdout.on('data', (chunk) => {
  log += chunk;
});

let firstAnswer = null;
for (let i = 0; i < 400 && firstAnswer === null; i += 1) {
  try {
    const res = await fetch(`${base}/api/session`);
    if (res.ok) firstAnswer = performance.now() - started;
  } catch {
    await sleep(10);
  }
}
const readyMs = /ready in (\d+) ms/.exec(log)?.[1];

const report = {};
try {
  await sleep(1000);
  report.idle = rssMb(server.pid);

  // "Loading the page": the document, every script and stylesheet, the list and every photo.
  const html = await (await fetch(`${base}/`)).text();
  const assets = [...html.matchAll(/(?:src|href)="(\/[^"]+\.(?:js|css|svg))"/g)].map((m) => m[1]);
  const queue = [...assets];
  const seen = new Set();
  while (queue.length) {
    const url = queue.shift();
    if (seen.has(url)) continue;
    seen.add(url);
    const body = await (await fetch(base + url)).text();
    for (const m of body.matchAll(/from '(\.\/[^']+\.js)'/g)) queue.push(new URL(m[1], base + url).pathname);
  }
  const angels = await (await fetch(`${base}/api/angels`)).json();
  for (const angel of angels) {
    for (const image of angel.images) await (await fetch(`${base}/api/angels/${angel.id}/images/${image.id}`)).arrayBuffer();
  }
  await sleep(500);
  report.afterPage = rssMb(server.pid);
  report.assets = seen.size;
  report.photos = angels.reduce((n, a) => n + a.images.length, 0);

  // Three 5 MB uploads, sampling the peak while they run.
  const login = await fetch(`${base}/api/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'm', password }),
  });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const { csrfToken } = await login.json();
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.alloc(5 * 1024 * 1024 - 8, 7),
  ]);
  let peak = 0;
  const sampler = setInterval(() => {
    peak = Math.max(peak, rssMb(server.pid));
  }, 25);
  for (let i = 0; i < 3; i += 1) {
    const res = await fetch(`${base}/api/angels?height=${100 + i}&color=gray&material=stone`, {
      method: 'POST',
      headers: { cookie, 'x-csrf-token': csrfToken, 'content-type': 'image/png' },
      body: png,
    });
    if (res.status !== 201) throw new Error(`upload ${i + 1} failed: ${res.status}`);
  }
  clearInterval(sampler);
  report.peakDuringUploads = Math.max(peak, rssMb(server.pid));
  await sleep(1000);
  report.afterUploads = rssMb(server.pid);
  // ...and serving those photos back (streamed from disk).
  const after = await (await fetch(`${base}/api/angels`)).json();
  for (const angel of after.slice(-3)) await (await fetch(`${base}/api/angels/${angel.id}/images/${angel.images[0].id}`)).arrayBuffer();
  await sleep(500);
  report.afterServingBig = rssMb(server.pid);
} finally {
  server.kill();
  await sleep(300);
  fs.rmSync(dataDir, { recursive: true, force: true });
}

const mb = (n) => `${n.toFixed(1)} MB`;
console.log(`Node ${process.version}, ${os.platform()} ${os.arch()}`);
console.log(`time to first answer:        ${firstAnswer.toFixed(0)} ms   (server reports ready in ${readyMs} ms)   target: < 1000 ms`);
console.log(`RSS idle after start:        ${mb(report.idle)}   target: < 150 MB`);
console.log(`RSS after page + ${report.photos} photos:   ${mb(report.afterPage)}   (${report.assets} page files)`);
console.log(`RSS peak during 3 x 5 MB:    ${mb(report.peakDuringUploads)}`);
console.log(`RSS after 3 x 5 MB uploads:  ${mb(report.afterUploads)}`);
console.log(`RSS after serving them back: ${mb(report.afterServingBig)}`);
