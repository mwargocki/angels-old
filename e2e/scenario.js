// Acceptance scenario (PRD section 13) driven in real headless Chrome.
//   npm run e2e            (needs Chrome; set CHROME_PATH if it is not in a standard place)
// Runs its own server on a random port with a temporary data directory.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../test/helpers.js';
import { Page, sleep } from './cdp.js';

const SHOTS = process.env.SHOTS_DIR || path.join(os.tmpdir(), 'angels-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const files = fs.mkdtempSync(path.join(os.tmpdir(), 'angels-e2e-files-'));

const results = [];
let currentStep = '';
function check(name, ok, detail = '') {
  results.push({ step: currentStep, name, ok: !!ok, detail });
  if (!ok) console.log(`  FAIL  ${name} ${detail}`);
}
async function step(name, fn) {
  currentStep = name;
  console.log(`\n== ${name}`);
  try {
    await fn();
  } catch (err) {
    check('step ran to the end', false, err.stack?.split('\n').slice(0, 3).join(' | '));
  }
}

// ---- test files ----
const svg = (fill, label) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500"><rect width="400" height="500" fill="${fill}"/>` +
  `<text x="200" y="280" font-size="160" text-anchor="middle" fill="#fff">${label}</text></svg>`;
const photo = (n) => {
  const file = path.join(files, `photo${n}.svg`);
  fs.writeFileSync(file, svg(['#c0392b', '#2980b9', '#27ae60', '#8e44ad', '#d35400', '#16a085'][n % 6], n));
  return file;
};
const four = [1, 2, 3, 4].map(photo);
const more = [5, 6].map(photo);
const thirteen = Array.from({ length: 13 }, (_, i) => photo(20 + i));
const textFile = path.join(files, 'notes.txt');
fs.writeFileSync(textFile, 'not an image');
const bigFile = path.join(files, 'big.svg');
fs.writeFileSync(bigFile, svg('#000', 'x') + ' '.repeat(5 * 1024 * 1024));

// ---- setup ----
let server = await startServer();
const dataDir = server.dataDir;
const page = await Page.launch({ width: 1280, height: 900 });
const dialogs = [];
page.on('Page.javascriptDialogOpening', async (p) => {
  dialogs.push(p.message);
  await page.send('Page.handleJavaScriptDialog', { accept: true });
});

const cardsShown = () => page.eval(`[...document.querySelectorAll('.card')].filter((c) => !c.hidden).length`);
const apiList = () => page.eval(`fetch('/api/angels').then((r) => r.json())`);
const imageFiles = () => fs.readdirSync(path.join(dataDir, 'images')).length;
const text = (selector) => page.eval(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? null`);
const isOpen = (selector) => page.eval(`document.querySelector(${JSON.stringify(selector)}).open`);
const lastCard = '#gallery .card:last-child';
const observeClasses = () =>
  page.eval(`window.__seen = new Set(); new MutationObserver((list) => { for (const m of list) {
    if (m.target.classList) m.target.classList.forEach((c) => window.__seen.add(c)); } })
    .observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] })`);
const seenClass = (name) => page.eval(`window.__seen.has(${JSON.stringify(name)})`);
const watchSparks = () =>
  page.eval(`window.__sparks = 0; new MutationObserver((list) => { for (const m of list) m.addedNodes.forEach((n) => { if (n.classList?.contains('spark')) window.__sparks += 1; }); })
    .observe(document.getElementById('fx-layer'), { childList: true })`);
const sparks = () => page.eval(`window.__sparks`);

async function setValue(selector, value) {
  await page.eval(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); e.value = ${JSON.stringify(value)};
    e.dispatchEvent(new Event('input', { bubbles: true })); })()`);
}

async function login(base, user = 'alice', pass = 'correct horse battery staple') {
  await page.click('#authbar button');
  await page.waitFor(`document.getElementById('login-dialog').open`);
  await page.fill('#login-user', user);
  await page.fill('#login-pass', pass);
  await page.click('#login-submit');
}

async function openCard(selector) {
  await page.scrollIntoView(`${selector} .card-photo`);
  await page.click(`${selector} .card-photo`);
  await page.waitFor(`document.getElementById('viewer').open`);
  await sleep(700);
}

try {
  // 1
  await step('1. Guest sees the six starting figures and no management controls', async () => {
    await page.goto(`${server.base}/angels`);
    await page.waitFor(`document.querySelectorAll('.card').length === 6`);
    await sleep(1500);
    const info = await page.eval(`[...document.querySelectorAll('.card')].map((c) => [
      c.querySelector('.fact-height').textContent, c.querySelector('.fact-color').textContent.trim(), c.querySelector('.fact-material').textContent])`);
    check('six cards', info.length === 6);
    check('cards show height, color and material', info.every(([h, c, m]) => /^\d+ cm$/.test(h) && c && m), JSON.stringify(info));
    check('Add panel hidden', await page.eval(`document.getElementById('add-panel').hidden`));
    check('no Edit/Delete buttons', (await page.eval(`document.querySelectorAll('.card-actions button').length`)) === 0);
    check('"Log in" button visible', (await text('#authbar button')) === 'Log in');
    check('login hint visible', /Log in to add, edit or delete angels\./.test(await text('#login-hint')));
    check('no console errors', page.errors.length === 0, JSON.stringify(page.errors));
    await page.screenshot(path.join(SHOTS, '01-guest.png'));
  });

  // 2
  await step('2. Guest search', async () => {
    const settle = () => sleep(500);
    await page.fill('#find-material', 'wood');
    await settle();
    check('material "wood" -> 1', (await cardsShown()) === 1, String(await cardsShown()));
    check('counter "Showing 1 of 6"', (await text('#find-count')) === 'Showing 1 of 6');
    await page.click('#find-clear');
    await settle();
    check('Clear -> 6', (await cardsShown()) === 6);
    await page.fill('#find-color', 'BLUE');
    await settle();
    check('color "BLUE" -> 1', (await cardsShown()) === 1);
    await page.click('#find-clear');
    await page.fill('#find-min', '170');
    await page.fill('#find-max', '180');
    await settle();
    check('170-180 -> 3 (inclusive bounds)', (await cardsShown()) === 3, String(await cardsShown()));
    await setValue('#find-min', '180');
    await setValue('#find-max', '170');
    await settle();
    check('180-170 -> 0', (await cardsShown()) === 0);
    check('counter explains the inverted range', /higher/.test(await text('#find-count')), await text('#find-count'));
    check('"No angel matches" with a Clear filters button', /No angel matches these filters\./.test(await text('#empty-text')) && !(await page.eval(`document.getElementById('empty-clear').hidden`)));
    await page.click('#empty-clear');
    await settle();
    check('Clear filters -> 6', (await cardsShown()) === 6);
    await setValue('#find-min', '');
    await setValue('#find-max', '');
    check('suggestions offered', (await page.eval(`document.querySelectorAll('#material-options option').length`)) === 6);
  });

  // 3
  await step('3. Direct changes as a guest are refused with 401', async () => {
    const r = await page.eval(`(async () => {
      const [first] = await (await fetch('/api/angels')).json();
      const status = async (m, u, o = {}) => (await fetch(u, { method: m, ...o })).status;
      return [await status('DELETE', '/api/angels/' + first.id), await status('POST', '/api/angels?height=1&color=a&material=b', { body: 'x', headers: { 'content-type': 'image/png' } }),
        await status('PUT', '/api/angels/' + first.id, { body: '{}', headers: { 'content-type': 'application/json' } })];
    })()`);
    check('DELETE/POST/PUT -> 401', r.every((s) => s === 401), JSON.stringify(r));
    check('data unchanged', (await apiList()).length === 6);
  });

  // 4 (on its own server: the rate limit is per client address)
  await step('4. Wrong logins and the attempt limit', async () => {
    const other = await startServer();
    try {
      await page.goto(`${other.base}/`);
      await page.waitFor(`document.querySelectorAll('.card').length === 6`);
      await login(other.base, 'alice', 'nope');
      await page.waitFor(`document.getElementById('login-message').textContent !== ''`);
      check('wrong password message', (await text('#login-message')) === 'Wrong username or password.');
      for (const [user, pass] of [['nobody', 'x'], ['alice', 'x'], ['alice', 'y'], ['alice', 'z']]) {
        await page.fill('#login-user', user);
        await page.fill('#login-pass', pass);
        await page.click('#login-submit');
        await sleep(450);
      }
      await page.fill('#login-user', 'alice');
      await page.fill('#login-pass', 'correct horse battery staple');
      await page.click('#login-submit');
      await page.waitFor(`document.getElementById('login-message').textContent.startsWith('Too many')`);
      check('sixth attempt, even with the right password, is refused', (await text('#login-message')) === 'Too many attempts. Try again in a few minutes.');
      check('still a guest', (await page.eval(`document.getElementById('add-panel').hidden`)));
      await page.screenshot(path.join(SHOTS, '04-login-limited.png'));
    } finally {
      await other.stop();
      await other.cleanup();
    }
  });

  // 5
  await step('5. Successful login', async () => {
    await page.goto(`${server.base}/`);
    await page.waitFor(`document.querySelectorAll('.card').length === 6`);
    await login(server.base);
    await page.waitFor(`!document.getElementById('add-panel').hidden`);
    check('"Signed in as alice"', (await text('.who')) === 'Signed in as alice', await text('.who'));
    check('Log out button', (await text('#authbar button')) === 'Log out');
    check('Edit and Delete on every card', (await page.eval(`document.querySelectorAll('.card-actions button').length`)) === 12);
    check('hint hidden', await page.eval(`document.getElementById('login-hint').hidden`));
    await sleep(800);
    await page.screenshot(path.join(SHOTS, '05-logged-in.png'));
  });

  // 6
  await step('6. Add an angel with four photos at once', async () => {
    await observeClasses();
    await watchSparks();
    await page.setFiles('#add-files', four);
    await setValue('#add-height', '20');
    await setValue('#add-color', 'gold');
    await setValue('#add-material', 'wood');
    await page.scrollIntoView('#add-form');
    await page.click('#add-submit');
    await page.waitFor(`document.querySelectorAll('.card').length === 7`, { timeout: 15000 });
    check('badge "⟲ 1/4"', (await text(`${lastCard} .badge`)) === '⟲ 1/4', await text(`${lastCard} .badge`));
    check('falls from the sky', await seenClass('fx-fall'));
    await sleep(1800);
    const r = await page.rect(lastCard);
    check('scrolled to the new card', r.y >= 0 && r.y + r.h <= 900 + 40, JSON.stringify(r));
    check('the card lands with a burst of sparkles', (await sparks()) > 10, String(await sparks()));
    check('form cleared', (await page.eval(`document.getElementById('add-height').value`)) === '' && (await page.eval(`document.getElementById('add-files').files.length`)) === 0);
    await page.screenshot(path.join(SHOTS, '06-added.png'));
  });

  // 7
  await step('7. Rotating a card', async () => {
    await page.scrollIntoView(`${lastCard} .card-photo`);
    await page.focus(`${lastCard} .card-photo`);
    await page.key('ArrowRight');
    await sleep(150);
    check('→ shows the second photo "2/4"', (await text(`${lastCard} .badge`)) === '⟲ 2/4', await text(`${lastCard} .badge`));
    const c = await page.center(`${lastCard} .card-photo`);
    await page.drag(c, { x: c.x - c.w * 0.3, y: c.y });
    await sleep(150);
    check('drag left by 30% -> next photo "3/4"', (await text(`${lastCard} .badge`)) === '⟲ 3/4', await text(`${lastCard} .badge`));
    check('the click ending a drag does not open the preview', !(await isOpen('#viewer')));
    await page.drag(c, { x: c.x - 4, y: c.y }, { steps: 3 });
    await sleep(500);
    check('a move under 6 px does not rotate', (await text(`${lastCard} .badge`)) === '⟲ 3/4');
    check('...and counts as a click (opens the preview)', await isOpen('#viewer'));
    await page.key('Escape');
    await sleep(300);
    check('Esc closes it', !(await isOpen('#viewer')));
    await page.drag(c, { x: c.x + c.w * 0.3, y: c.y });
    await sleep(150);
    check('drag right -> previous photo "2/4"', (await text(`${lastCard} .badge`)) === '⟲ 2/4', await text(`${lastCard} .badge`));
    check('no preview after that drag either', !(await isOpen('#viewer')));
  });

  // 8
  await step('8. Preview', async () => {
    await page.focus(`${lastCard} .card-photo`);
    await page.key('Enter');
    await page.waitFor(`document.getElementById('viewer').open`);
    await sleep(800);
    check('opens at the photo of the card', (await text('#v-view')) === 'View 2 / 4', await text('#v-view'));
    check('4 dots', (await page.eval(`document.querySelectorAll('#v-dots .dot').length`)) === 4);
    check('↺ and ↻ present', (await text('#v-ccw')) === '↺' && (await text('#v-cw')) === '↻');
    check('page behind does not scroll', (await page.eval(`getComputedStyle(document.documentElement).overflow`)) === 'hidden');
    check('height, color, material and position shown', (await text('#v-height')) === '20 cm' && (await text('#v-color')).includes('gold') && (await text('#v-material')) === 'wood' && (await text('#v-pos')) === '7 / 7');
    await page.screenshot(path.join(SHOTS, '08-viewer.png'));
    await page.click('#v-dots .dot:nth-child(1)');
    check('dot selects photo', (await text('#v-view')) === 'View 1 / 4');
    check('active dot marked', (await page.eval(`document.querySelector('#v-dots .dot[aria-current]') === document.querySelector('#v-dots .dot:nth-child(1)')`)));
    await page.key('ArrowLeft');
    check('← wraps to the last photo', (await text('#v-view')) === 'View 4 / 4');
    await page.key('ArrowRight');
    check('→ wraps to the first photo', (await text('#v-view')) === 'View 1 / 4');
    await page.click('#v-cw');
    check('↻ goes forward', (await text('#v-view')) === 'View 2 / 4');
    await page.click('#v-ccw');
    check('↺ goes back', (await text('#v-view')) === 'View 1 / 4');
    await page.key('ArrowRight', { shift: true });
    await sleep(300);
    check('Shift+→ goes to another angel (wraps to 1 / 7)', (await text('#v-pos')) === '1 / 7' && (await text('#v-height')) !== '20 cm', await text('#v-pos'));
    await page.key('ArrowLeft', { shift: true });
    check('Shift+← comes back (7 / 7)', (await text('#v-pos')) === '7 / 7');
    await page.key('PageUp');
    check('PageUp -> previous angel (6 / 7)', (await text('#v-pos')) === '6 / 7');
    await page.key('PageDown');
    check('PageDown -> next angel (7 / 7)', (await text('#v-pos')) === '7 / 7');

    await page.click('#v-play');
    const seen = new Set();
    for (let i = 0; i < 22; i += 1) {
      seen.add(await text('#v-view'));
      await sleep(100);
    }
    check('auto-rotate walks through the photos', seen.size >= 3, [...seen].join(','));
    check('play button shows pause state', (await page.eval(`document.getElementById('v-play').getAttribute('aria-pressed')`)) === 'true');
    await page.key('ArrowRight');
    const afterManual = await text('#v-view');
    await sleep(1500);
    check('a manual turn stops auto-rotate', (await text('#v-view')) === afterManual && (await page.eval(`document.getElementById('v-play').getAttribute('aria-pressed')`)) === 'false');

    const finalView = await text('#v-view');
    await page.click('#v-close');
    await sleep(100);
    check('× closes immediately', !(await isOpen('#viewer')));
    check('scrolling restored', (await page.eval(`getComputedStyle(document.documentElement).overflow`)) !== 'hidden');
    await sleep(700);
    const badge = await text(`${lastCard} .badge`);
    check('card shows the photo the preview ended on', badge === `⟲ ${finalView.replace('View ', '').replace(' / ', '/')}`, `${badge} vs ${finalView}`);
    check('no flight leftovers', (await page.eval(`document.querySelectorAll('.flight').length`)) === 0);

    await page.click(`${lastCard} .card-photo`);
    await page.waitFor(`document.getElementById('viewer').open`);
    await page.click({ x: 8, y: 450 });
    await sleep(200);
    check('click on the backdrop closes', !(await isOpen('#viewer')));

    // drag inside the preview, and a click right after a drag must not close or navigate
    await page.click(`${lastCard} .card-photo`);
    await page.waitFor(`document.getElementById('viewer').open`);
    await sleep(700);
    const before = await text('#v-view');
    const p = await page.center('#v-photo');
    await page.drag(p, { x: p.x - p.w * 0.3, y: p.y });
    await sleep(150);
    check('drag turns the photo in the preview', (await text('#v-view')) !== before, `${before} -> ${await text('#v-view')}`);
    check('...and does not close it', await isOpen('#viewer'));
    await page.key('Escape');
    await sleep(500);

    // no cards hidden by a filter are visited
    await setValue('#find-material', 'wood');
    await sleep(500);
    check('filter "wood" leaves 2 cards (bronze is not wood, the seed wood and the new one)', (await cardsShown()) === 2, String(await cardsShown()));
    await page.click(`${lastCard} .card-photo`);
    await page.waitFor(`document.getElementById('viewer').open`);
    await sleep(600);
    check('preview position counts only matching angels', (await text('#v-pos')) === '2 / 2', await text('#v-pos'));
    await page.key('ArrowRight', { shift: true });
    check('Shift+→ only visits matching angels', (await text('#v-pos')) === '1 / 2' && (await text('#v-material')) === 'wood');
    await page.key('Escape');
    await sleep(400);
    await setValue('#find-material', '');
    await sleep(500);
  });

  // 9
  await step('9. Edit properties and manage photos', async () => {
    await observeClasses();
    await page.scrollIntoView(lastCard);
    await page.click(`${lastCard} .card-actions .btn:first-child`);
    await page.waitFor(`document.getElementById('edit-dialog').open`);
    await sleep(400);
    const srcs = () => page.eval(`[...document.querySelectorAll('#edit-thumbs img')].map((i) => i.getAttribute('src'))`);
    const original = await srcs();
    check('four thumbnails, counter "4 / 12"', original.length === 4 && (await text('#edit-count')) === '4 / 12', await text('#edit-count'));
    check('thumbnails are numbered', (await text('#edit-thumbs li:nth-child(3) .thumb-num')) === '3');
    await page.screenshot(path.join(SHOTS, '09-edit.png'));
    await page.click('#edit-thumbs li:nth-child(2) .thumb-remove');
    await page.waitFor(`document.getElementById('edit-count').textContent === '3 / 12'`);
    const afterRemove = await srcs();
    check('removing photo 2 keeps the order of the others', JSON.stringify(afterRemove) === JSON.stringify([original[0], original[2], original[3]]));
    await page.setFiles('#edit-files', more);
    await page.waitFor(`document.getElementById('edit-count').textContent === '5 / 12'`);
    const afterAdd = await srcs();
    check('two added photos go to the end', JSON.stringify(afterAdd.slice(0, 3)) === JSON.stringify(afterRemove) && afterAdd.length === 5);
    while ((await page.eval(`document.querySelectorAll('#edit-thumbs .thumb-remove').length`)) > 0) {
      const n = await page.eval(`document.querySelectorAll('#edit-thumbs li').length`);
      await page.click('#edit-thumbs li:first-child .thumb-remove');
      await page.waitFor(`document.querySelectorAll('#edit-thumbs li').length === ${n - 1}`);
    }
    check('a card with one photo has no badge', await page.eval(`document.querySelector('${lastCard} .badge').hidden`));
    check('the last photo has no ×', (await page.eval(`document.querySelectorAll('#edit-thumbs li').length`)) === 1 && (await page.eval(`document.querySelectorAll('#edit-thumbs .thumb-remove').length`)) === 0);
    await page.setFiles('#edit-files', thirteen);
    await page.waitFor(`document.getElementById('edit-count').textContent === '12 / 12'`, { timeout: 15000 });
    await sleep(200);
    check('over the limit: skipped with a message', (await text('#edit-status')) === '2 photo(s) skipped: the limit is 12.', await text('#edit-status'));
    check('file field disabled at 12', await page.eval(`document.getElementById('edit-files').disabled`));
    await setValue('#edit-height', '33');
    await setValue('#edit-color', 'red');
    await setValue('#edit-material', 'glass');
    await page.click('#edit-save');
    await page.waitFor(`!document.getElementById('edit-dialog').open`);
    await sleep(300);
    check('card updated', (await text(`${lastCard} .fact-material`)) === 'glass' && (await text(`${lastCard} .fact-color`)).trim() === 'red');
    await sleep(900);
    check('height shows 33 cm', (await text(`${lastCard} .fact-height`)) === '33 cm', await text(`${lastCard} .fact-height`));
    check('card pulses', await seenClass('fx-pulse'));
    check('badge shows 12 photos', (await text(`${lastCard} .badge`)).endsWith('/12'), await text(`${lastCard} .badge`));
    await page.click('#find-clear');
  });

  // 10
  await step('10. Validation', async () => {
    const baseline = (await apiList()).length;
    const attempt = async (label, { height = '20', color = 'gold', material = 'wood', upload = [four[0]] }, expectMessage) => {
      await page.scrollIntoView('#add-form');
      await page.setFiles('#add-files', upload);
      await setValue('#add-height', height);
      await setValue('#add-color', color);
      await setValue('#add-material', material);
      await page.eval(`document.getElementById('add-message').textContent = ''`);
      await page.click('#add-submit');
      await sleep(900);
      const message = await text('#add-message');
      const count = (await apiList()).length;
      check(`${label}: nothing saved`, count === baseline, String(count));
      if (expectMessage) check(`${label}: message`, message.startsWith(expectMessage), message);
    };
    await attempt('height 0', { height: '0' });
    await attempt('height missing', { height: '' });
    await attempt('empty color', { color: '' });
    await attempt('51-character color', { color: 'c'.repeat(51) }, 'Something went wrong (HTTP 400)');
    await attempt('blank color', { color: '   ' }, 'Something went wrong (HTTP 400)');
    await attempt('51-character material', { material: 'm'.repeat(51) }, 'Something went wrong (HTTP 400)');
    await attempt('text file instead of an image', { upload: [textFile] }, 'Unsupported image type. Use PNG, JPEG, GIF, WebP or SVG.');
    await attempt('file over 5 MB', { upload: [bigFile] }, 'Something went wrong (HTTP 413)');
    await attempt('no file', { upload: [] });
    const tooMany = [...thirteen];
    await page.setFiles('#add-files', tooMany);
    await page.eval(`document.getElementById('add-files').dispatchEvent(new Event('change', { bubbles: true }))`);
    check('more than 12 files: "Pick at most 12 photos."', (await text('#add-message')) === 'Pick at most 12 photos.', await text('#add-message'));
    await page.setFiles('#add-files', []);
    await page.eval(`document.getElementById('add-message').textContent = ''`);
  });

  // 11
  await step('11. Security behaviours in the browser', async () => {
    const csrf = await page.eval(`fetch('/api/session').then((r) => r.json()).then((s) => s.csrfToken)`);
    const r = await page.eval(`(async () => {
      const [first] = await (await fetch('/api/angels')).json();
      return (await fetch('/api/angels/' + first.id, { method: 'DELETE' })).status; })()`);
    check('change without CSRF token -> 403', r === 403, String(r));

    const evil = await page.eval(`(async () => {
      const body = new Blob(['<svg xmlns="http://www.w3.org/2000/svg"><script>window.pwned = 1</script><rect width="9" height="9"/></svg>'], { type: 'image/svg+xml' });
      const res = await fetch('/api/angels?height=1&color=evil&material=svg', { method: 'POST', body, headers: { 'content-type': 'image/svg+xml', 'x-csrf-token': ${JSON.stringify(csrf)} } });
      return res.json(); })()`);
    await page.goto(`${server.base}/api/angels/${evil.id}/images/${evil.images[0].id}`);
    await sleep(400);
    check('uploaded SVG does not run its script when opened directly', (await page.eval(`window.pwned === undefined`)) === true);
    await page.goto(`${server.base}/`);
    await page.waitFor(`document.querySelectorAll('.card').length === 8`);
    await page.eval(`fetch('/api/angels/${evil.id}', { method: 'DELETE', headers: { 'x-csrf-token': ${JSON.stringify(csrf)} } })`);

    const added = [];
    for (const [color, material] of [['red;background:url(x)', 'a'], ['<b>x</b>', 'b']]) {
      added.push(await page.eval(`(async () => {
        const res = await fetch('/api/angels?' + new URLSearchParams({ height: '5', color: ${JSON.stringify(color)}, material: ${JSON.stringify(material)} }),
          { method: 'POST', body: new Blob(['<svg xmlns="http://www.w3.org/2000/svg"><rect width="9" height="9"/></svg>'], { type: 'image/svg+xml' }),
            headers: { 'content-type': 'image/svg+xml', 'x-csrf-token': ${JSON.stringify(csrf)} } });
        return (await res.json()).id; })()`));
    }
    await page.goto(`${server.base}/`);
    await page.waitFor(`document.querySelectorAll('.card').length === 9`);
    const probe = await page.eval(`(() => {
      const cards = [...document.querySelectorAll('.card')].slice(-2);
      return { css: cards[0].querySelector('.fact-color').textContent.trim(), swatchCss: !!cards[0].querySelector('.swatch'),
        html: cards[1].querySelector('.fact-color').textContent.trim(), hasB: !!cards[1].querySelector('b'),
        styled: [...document.querySelectorAll('[style]')].some((e) => /url\\(/.test(e.getAttribute('style'))) }; })()`);
    check('"red;background:url(x)" is shown as text', probe.css === 'red;background:url(x)', probe.css);
    check('...and gets no colour swatch and injects no style', !probe.swatchCss && !probe.styled);
    check('"<b>x</b>" is shown literally', probe.html === '<b>x</b>' && !probe.hasB, probe.html);
    for (const id of added) await page.eval(`fetch('/api/angels/${id}', { method: 'DELETE', headers: { 'x-csrf-token': ${JSON.stringify(csrf)} } })`);

    await page.goto(`${server.base}/`);
    await page.waitFor(`document.querySelectorAll('.card').length === 7 && document.querySelector('.card-actions button')`);
    await page.click('#authbar button');
    await page.waitFor(`document.getElementById('add-panel').hidden`);
    const after = await page.eval(`(async () => {
      const [first] = await (await fetch('/api/angels')).json();
      return (await fetch('/api/angels/' + first.id, { method: 'DELETE', headers: { 'x-csrf-token': ${JSON.stringify(csrf)} } })).status; })()`);
    check('valid token after logout -> 401', after === 401, String(after));
  });

  // 12
  await step('12. Logout and session expiry', async () => {
    check('after logout: guest view', (await text('#authbar button')) === 'Log in' && (await page.eval(`document.querySelectorAll('.card-actions button').length`)) === 0);
    await login(server.base);
    await page.waitFor(`!document.getElementById('add-panel').hidden`);
    server.app.sessions.clear();
    await page.scrollIntoView('#gallery .card:first-child');
    await page.click('#gallery .card:first-child .card-actions .btn:first-child');
    await page.waitFor(`document.getElementById('edit-dialog').open`);
    await sleep(400);
    await page.click('#edit-save');
    await page.waitFor(`document.getElementById('login-dialog').open`);
    check('login window shows the session message', (await text('#login-message')) === 'Your session has ended. Please log in again.', await text('#login-message'));
    check('page went back to the guest view', (await page.eval(`document.getElementById('add-panel').hidden`)) && (await page.eval(`document.querySelectorAll('.card-actions button').length`)) === 0);
    check('edit window was closed', !(await isOpen('#edit-dialog')));
    await page.screenshot(path.join(SHOTS, '12-session-ended.png'));
    await login(server.base);
    await page.waitFor(`!document.getElementById('add-panel').hidden`);
  });

  // 13
  await step('13. Delete', async () => {
    await observeClasses();
    const list = await apiList();
    const target = list[0];
    const filesBefore = imageFiles();
    await page.scrollIntoView('#gallery .card:first-child');
    await page.click('#gallery .card:first-child .card-actions .btn-danger');
    await page.waitFor(`document.querySelectorAll('.card').length === ${list.length - 1}`, { timeout: 5000 });
    check('confirmation text', dialogs.at(-1) === 'Delete this angel? All of its photos will be removed as well.', dialogs.at(-1));
    check('card flies away', await seenClass('fx-ascend'));
    check('removed on the server', (await apiList()).length === list.length - 1);
    check('all of its photo files are gone', imageFiles() === filesBefore - target.images.length, `${filesBefore} -> ${imageFiles()}`);
  });

  // 14
  await step('14. Restart keeps the data and does not seed again', async () => {
    const ids = (await apiList()).map((a) => a.id);
    await server.stop();
    server = await startServer({ dataDir });
    await page.goto(`${server.base}/`);
    await page.waitFor(`document.querySelectorAll('.card').length === ${ids.length}`);
    const after = (await apiList()).map((a) => a.id);
    check('same angels in the same order', JSON.stringify(after) === JSON.stringify(ids));
    check('the deleted starting figure did not come back', after.length === 6);
    await login(server.base);
    await page.waitFor(`!document.getElementById('add-panel').hidden`);
    check('account still works', (await text('.who')) === 'Signed in as alice');
  });

  // 15
  await step('15. 360 px layout and touch', async () => {
    await page.setViewport(360, 740, { mobile: true });
    await page.goto(`${server.base}/`);
    await page.waitFor(`document.querySelectorAll('.card').length === ${(await apiList()).length}`);
    await sleep(1500);
    check('no horizontal scrolling', (await page.eval(`document.documentElement.scrollWidth <= window.innerWidth`)));
    await page.screenshot(path.join(SHOTS, '15-mobile.png'));
    await page.scrollIntoView('#gallery .card:first-child .card-photo');
    const c = await page.center('#gallery .card:first-child .card-photo');
    const before = await text('#gallery .card:first-child .badge');
    await page.touchDrag(c, { x: c.x - c.w * 0.3, y: c.y });
    await sleep(200);
    check('horizontal touch drag rotates', (await text('#gallery .card:first-child .badge')) !== before, `${before} -> ${await text('#gallery .card:first-child .badge')}`);
    check('...without opening the preview', !(await isOpen('#viewer')));
    const y0 = await page.eval(`window.scrollY`);
    await page.touchDrag(c, { x: c.x, y: c.y - 250 });
    await sleep(300);
    const y1 = await page.eval(`window.scrollY`);
    check('vertical touch drag scrolls the page', y1 > y0, `${y0} -> ${y1}`);
    await page.scrollIntoView('#gallery .card:first-child .card-photo');
    await page.click('#gallery .card:first-child .card-photo');
    await page.waitFor(`document.getElementById('viewer').open`);
    await sleep(900);
    const layout = await page.eval(`(() => { const p = document.getElementById('v-photo').getBoundingClientRect(), q = document.getElementById('v-panel').getBoundingClientRect();
      const tops = [...document.querySelectorAll('.v-facts dd')].map((d) => Math.round(d.getBoundingClientRect().top));
      return { panelBelow: q.top >= p.bottom - 1, oneRow: new Set(tops).size === 1, fits: document.getElementById('v-layout').scrollWidth <= window.innerWidth }; })()`);
    check('panel under the photo', layout.panelBelow, JSON.stringify(layout));
    check('height, color, material in one row', layout.oneRow);
    check('preview fits the width', layout.fits);
    await page.screenshot(path.join(SHOTS, '15-mobile-viewer.png'));
    await page.key('Escape');
    await page.setViewport(1280, 900);
  });

  // 16
  await step('16. Reduced motion', async () => {
    await page.reducedMotion(true);
    await page.goto(`${server.base}/`);
    await page.waitFor(`document.querySelectorAll('.card').length === ${(await apiList()).length}`);
    await sleep(500);
    const state = await page.eval(`({ sky: getComputedStyle(document.getElementById('sky')).display, aurora: getComputedStyle(document.querySelector('.aurora')).display,
      animations: document.getAnimations().length, cardsOpaque: [...document.querySelectorAll('.card')].every((c) => getComputedStyle(c).opacity === '1'),
      titleVisible: getComputedStyle(document.querySelector('.ch')).opacity === '1' })`);
    check('canvas background off', state.sky === 'none');
    check('aurora off', state.aurora === 'none');
    check('no running animations', state.animations === 0, String(state.animations));
    check('cards and title visible without animation', state.cardsOpaque && state.titleVisible, JSON.stringify(state));
    await page.scrollIntoView('#gallery .card:first-child .card-photo');
    await page.click('#gallery .card:first-child .card-photo');
    await page.waitFor(`document.getElementById('viewer').open`);
    await page.key('ArrowRight');
    check('preview and rotation still work', (await text('#v-view')) === 'View 2 / 3', await text('#v-view'));
    await page.key('Escape');
    await sleep(200);
    check('closing works', !(await isOpen('#viewer')));
    await page.fill('#find-material', 'glass');
    await sleep(100);
    check('search works (instantly, no fade)', (await cardsShown()) >= 1 && (await cardsShown()) < 6);
    await page.reducedMotion(false);
  });

  // 18
  await step('18. Photos come from the browser cache on reload', async () => {
    await page.goto(`${server.base}/`);
    await page.waitFor(`document.querySelectorAll('.card').length === ${(await apiList()).length}`);
    await sleep(1200);
    await page.goto(`${server.base}/`);
    await page.waitFor(`document.querySelectorAll('.card').length === ${(await apiList()).length}`);
    await sleep(1500);
    const entries = await page.eval(`performance.getEntriesByType('resource').filter((e) => e.name.includes('/images/')).map((e) => e.transferSize)`);
    check('image requests transferred 0 bytes', entries.length > 0 && entries.every((size) => size === 0), JSON.stringify(entries));
  });
} finally {
  await page.close();
  await server.stop();
  await server.cleanup();
  fs.rmSync(files, { recursive: true, force: true });
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
for (const r of failed) console.log(`  FAILED [${r.step}] ${r.name} ${r.detail}`);
console.log(`Screenshots: ${SHOTS}`);
process.exit(failed.length ? 1 : 0);
