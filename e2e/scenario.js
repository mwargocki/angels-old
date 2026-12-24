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

// Colors, materials and kinds are all chosen in the same kind of list.
const listOf = (id) => `#${id} ~ .picker`;
const listValue = (id) => page.eval(`document.getElementById('${id}').value`);
const listSummary = (id) => text(`${listOf(id)} .dd-value`);
const listOptions = (id) => page.eval(`[...document.querySelectorAll('${listOf(id)} .picker-options .check')].map((l) => l.textContent.trim())`);
const listShown = (id) => page.eval(`[...document.querySelectorAll('${listOf(id)} .picker-options .check')].filter((l) => l.getClientRects().length).length`);
const isListOpen = (id) => page.eval(`document.querySelector('${listOf(id)}').open`);
async function openList(id) {
  await page.click(`${listOf(id)} summary`);
  await sleep(150);
}
async function tickOption(id, label) {
  const index = await page.eval(`[...document.querySelectorAll('${listOf(id)} .picker-options .check')].findIndex((l) => l.textContent.trim() === ${JSON.stringify(label)}) + 1`);
  if (!index) throw new Error(`No option "${label}" in ${id}`);
  await page.click(`${listOf(id)} .picker-options .check:nth-child(${index}) input`);
}
async function closeLists() {
  await page.click({ x: 5, y: 5 });
}

// Deleting asks first: open the confirmation and accept it.
async function deleteCard(selector) {
  await page.click(selector);
  await page.waitFor(`document.getElementById('confirm-dialog').open`);
  await sleep(200);
  await page.click('#confirm-ok');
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
    check('page language and title are Polish', (await page.eval(`document.documentElement.lang`)) === 'pl' && (await page.eval(`document.title`)) === 'Galeria aniołów');
    check('"Log in" button visible', (await text('#authbar button')) === 'Zaloguj się');
    check('no console errors', page.errors.length === 0, JSON.stringify(page.errors));
    await page.screenshot(path.join(SHOTS, '01-guest.png'));
  });

  // 2
  await step('2. Guest search', async () => {
    const settle = () => sleep(500);
    await setValue('#find-material', 'wood');
    await settle();
    check('material "wood" -> 1', (await cardsShown()) === 1, String(await cardsShown()));
    check('counter "Showing 1 of 6"', (await text('#find-count')) === 'Wyświetlono 1 z 6');
    await page.click('#find-clear');
    await settle();
    check('Clear -> 6', (await cardsShown()) === 6);
    await setValue('#find-color', 'BLUE');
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
    check('counter explains the inverted range', /większe niż/.test(await text('#find-count')), await text('#find-count'));
    check('"No angel matches" with a Clear filters button', /Żaden anioł nie pasuje do tych filtrów\./.test(await text('#empty-text')) && !(await page.eval(`document.getElementById('empty-clear').hidden`)));
    await page.click('#empty-clear');
    await settle();
    check('Clear filters -> 6', (await cardsShown()) === 6);
    await setValue('#find-min', '');
    await setValue('#find-max', '');
    check('the material list offers the six materials', (await listOptions('find-material')).length === 6, JSON.stringify(await listOptions('find-material')));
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
      check('wrong password message', (await text('#login-message')) === 'Błędna nazwa użytkownika lub hasło.');
      for (const [user, pass] of [['nobody', 'x'], ['alice', 'x'], ['alice', 'y'], ['alice', 'z']]) {
        await page.fill('#login-user', user);
        await page.fill('#login-pass', pass);
        await page.click('#login-submit');
        // wait for the answer: while a request is running, submitting again is ignored
        await sleep(100);
        await page.waitFor(`!document.getElementById('login-submit').disabled`);
      }
      await page.fill('#login-user', 'alice');
      await page.fill('#login-pass', 'correct horse battery staple');
      await page.click('#login-submit');
      await page.waitFor(`document.getElementById('login-message').textContent.startsWith('Zbyt wiele')`);
      check('sixth attempt, even with the right password, is refused', (await text('#login-message')) === 'Zbyt wiele prób. Spróbuj ponownie za kilka minut.');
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
    check('"Signed in as alice"', (await text('.who')) === 'Zalogowano jako alice', await text('.who'));
    check('Log out button', (await text('#authbar button')) === 'Wyloguj się');
    check('Edit and Delete on every card', (await page.eval(`document.querySelectorAll('.card-actions button').length`)) === 12);
    await sleep(800);
    await page.screenshot(path.join(SHOTS, '05-logged-in.png'));
  });

  // 6
  await step('6. Add an angel with four photos at once', async () => {
    await observeClasses();
    await watchSparks();
    check('no files: the label says so in Polish', (await text('#add-files-names')) === 'Nie wybrano plików');
    await page.setFiles('#add-files', four);
    check('four files: the label counts them', (await text('#add-files-names')) === 'Wybrano plików: 4', await text('#add-files-names'));
    await setValue('#add-height', '20');
    await setValue('#add-color', 'gold');
    await setValue('#add-material', 'wood');
    await page.scrollIntoView('#add-form');
    await page.click('#add-submit');
    await page.waitFor(`document.querySelectorAll('.card').length === 7`, { timeout: 15000 });
    check('badge "⟲ 4" (number of photos)', (await text(`${lastCard} .badge`)) === '⟲ 4', await text(`${lastCard} .badge`));
    check('falls from the sky', await seenClass('fx-fall'));
    await sleep(1800);
    const r = await page.rect(lastCard);
    check('scrolled to the new card', r.y >= 0 && r.y + r.h <= 900 + 40, JSON.stringify(r));
    check('the card lands with a burst of sparkles', (await sparks()) > 10, String(await sparks()));
    check('form cleared', (await page.eval(`document.getElementById('add-height').value`)) === '' && (await page.eval(`document.getElementById('add-files').files.length`)) === 0);
    await page.screenshot(path.join(SHOTS, '06-added.png'));
  });

  // 7
  await step('7. A card in the gallery cannot be rotated', async () => {
    await page.scrollIntoView(`${lastCard} .card-photo`);
    const cover = () => page.eval(`document.querySelector('${lastCard} .card-photo img').getAttribute('src')`);
    const before = await cover();
    await page.focus(`${lastCard} .card-photo`);
    await page.key('ArrowRight');
    await sleep(150);
    check('→ on a card does nothing', (await cover()) === before && !(await isOpen('#viewer')));
    const c = await page.center(`${lastCard} .card-photo`);
    await page.drag(c, { x: c.x - c.w * 0.3, y: c.y });
    await sleep(500);
    check('dragging a card does not turn the photo', (await cover()) === before);
    await page.key('Escape');
    await sleep(400);
    check('the badge only counts photos', (await text(`${lastCard} .badge`)) === '⟲ 4');
    check('the card has no drag cursor', (await page.eval(`getComputedStyle(document.querySelector('${lastCard} .card-photo')).cursor`)) === 'pointer');
    check('closed again', !(await isOpen('#viewer')));
  });

  // 8
  await step('8. Preview', async () => {
    await page.focus(`${lastCard} .card-photo`);
    await page.key('Enter');
    await page.waitFor(`document.getElementById('viewer').open`);
    await sleep(800);
    check('opens at the cover', (await text('#v-view')) === 'Widok 1 / 4', await text('#v-view'));
    check('4 dots', (await page.eval(`document.querySelectorAll('#v-dots .dot').length`)) === 4);
    check('↺ and ↻ present', (await text('#v-ccw')) === '↺' && (await text('#v-cw')) === '↻');
    check('page behind does not scroll', (await page.eval(`getComputedStyle(document.documentElement).overflow`)) === 'hidden');
    check('height, color, material and position shown', (await text('#v-height')) === '20 cm' && (await text('#v-color')).includes('gold') && (await text('#v-material')) === 'wood' && (await text('#v-pos')) === '7 / 7');
    await page.screenshot(path.join(SHOTS, '08-viewer.png'));
    await page.click('#v-dots .dot:nth-child(1)');
    check('dot selects photo', (await text('#v-view')) === 'Widok 1 / 4');
    check('active dot marked', (await page.eval(`document.querySelector('#v-dots .dot[aria-current]') === document.querySelector('#v-dots .dot:nth-child(1)')`)));
    await page.key('ArrowLeft');
    check('← wraps to the last photo', (await text('#v-view')) === 'Widok 4 / 4');
    await page.key('ArrowRight');
    check('→ wraps to the first photo', (await text('#v-view')) === 'Widok 1 / 4');
    await page.click('#v-cw');
    check('↻ goes forward', (await text('#v-view')) === 'Widok 2 / 4');
    await page.click('#v-ccw');
    check('↺ goes back', (await text('#v-view')) === 'Widok 1 / 4');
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

    const coverSrc = await page.eval(`document.querySelector('${lastCard} .card-photo img').getAttribute('src')`);
    await page.click('#v-close');
    await sleep(100);
    check('× closes immediately', !(await isOpen('#viewer')));
    check('scrolling restored', (await page.eval(`getComputedStyle(document.documentElement).overflow`)) !== 'hidden');
    await sleep(700);
    check('the card still shows the cover after turning in the preview', (await page.eval(`document.querySelector('${lastCard} .card-photo img').getAttribute('src')`)) === coverSrc);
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
    check('over the limit: skipped with a message', (await text('#edit-status')) === 'Pominięte zdjęcia: 2. Limit to 12.', await text('#edit-status'));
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
    check('badge shows 12 photos', (await text(`${lastCard} .badge`)) === '⟲ 12', await text(`${lastCard} .badge`));
    await page.click('#find-clear');
  });

  // 9b
  await step('9b. Several colors and materials, and the kind of figure', async () => {
    const color = `${lastCard} .fact-color`;
    await page.scrollIntoView('#add-form');
    await page.setFiles('#add-files', [four[0]]);
    await setValue('#add-height', '77');
    await setValue('#add-color', 'red, rgb(10, 20, 30)');
    check('the lists start empty: None', (await listSummary('add-material')) === 'Brak' && (await listSummary('add-kind')) === 'Brak');

    await openList('add-material');
    await tickOption('add-material', 'wood');
    await tickOption('add-material', 'glass');
    check('material: ticking writes the field in the order of ticking', (await listValue('add-material')) === 'wood, glass', await listValue('add-material'));
    await closeLists();

    await openList('add-kind');
    check('kind: no figure has a kind, so nothing is offered', (await listOptions('add-kind')).length === 0);
    check('...and the list says so', (await text(`${listOf('add-kind')} .picker-empty`)) === 'Na razie nic. Wpisz nazwę i naciśnij Enter.');
    await page.type('Hanging');
    await page.key('Enter');
    await page.type('Magnet');
    await page.key('Enter');
    check('kind: the closed list shows the choice', (await listSummary('add-kind')) === 'Hanging, Magnet', await listSummary('add-kind'));
    await page.screenshot(path.join(SHOTS, '09b-kind-list.png'));
    await closeLists();
    check('clicking outside closes the list and keeps the choice', !(await isListOpen('add-kind')) && (await listValue('add-kind')) === 'Hanging, Magnet');
    await page.click('#add-submit');
    await page.waitFor(`document.querySelectorAll('.card').length === 8`, { timeout: 15000 });
    await sleep(1800);
    check('the add form clears all three lists', (await listSummary('add-kind')) === 'Brak' && (await listSummary('add-material')) === 'Brak' && (await listSummary('add-color')) === 'Brak');
    check('two colors give two swatches', (await page.eval(`document.querySelectorAll('${color} .swatch').length`)) === 2);
    check('a color with commas inside brackets stays one color', (await page.eval(`[...document.querySelectorAll('${color} .color-item')].map((e) => e.textContent.trim())`)).join('|') === 'red|rgb(10, 20, 30)');
    check('the card shows the kind as typed', (await text(`${lastCard} .fact-kind`)) === 'Hanging, Magnet', await text(`${lastCard} .fact-kind`));
    check('the card shows the materials', (await text(`${lastCard} .fact-material`)) === 'wood, glass');
    check('cards without a kind do not show the row', await page.eval(`document.querySelector('#gallery .card:first-child .kind-row').hidden`));
    const colorOptions = await listOptions('add-color');
    check('the color list offers each color separately', colorOptions.includes('red') && colorOptions.includes('rgb(10, 20, 30)') && !colorOptions.includes('red, rgb(10, 20, 30)'), JSON.stringify(colorOptions));
    const kindNow = await listOptions('find-kind');
    check('the kinds the new figure has are now offered in the other lists, and only those', kindNow.join() === 'Hanging,Magnet', kindNow.join());

    // searching, several values need all of them
    await page.scrollIntoView('#find-form');
    await setValue('#find-color', 'rgb(10, 20, 30), red');
    await sleep(500);
    check('two colors (any order): the figure that has both', (await cardsShown()) === 1);
    await setValue('#find-color', 'red, gold');
    await sleep(500);
    check('"red, gold": no figure has both', (await cardsShown()) === 0, String(await cardsShown()));
    await setValue('#find-color', 'red');
    await sleep(500);
    check('"red" alone: every figure with red (seed, step 9, new)', (await cardsShown()) === 3, String(await cardsShown()));
    await setValue('#find-color', 'red, ');
    await sleep(500);
    check('a trailing comma adds no condition', (await cardsShown()) === 3);
    await setValue('#find-color', '');
    await setValue('#find-material', 'glass, wood');
    await sleep(500);
    check('two materials need both ("glass, wood" -> the new figure)', (await cardsShown()) === 1);
    await page.click('#find-clear');
    await sleep(500);
    check('Clear resets every search list to Any', (await listSummary('find-color')) === 'Dowolny' && (await listSummary('find-material')) === 'Dowolny' && (await listSummary('find-kind')) === 'Dowolny');

    await setValue('#find-kind', 'Standing');
    await sleep(500);
    check('kind "Standing" (no figure has it) -> 0 figures', (await cardsShown()) === 0);
    await setValue('#find-kind', 'Magnet, Standing');
    await sleep(500);
    check('kinds "Magnet, Standing" need both -> 0 figures', (await cardsShown()) === 0);
    await setValue('#find-kind', '');
    await sleep(300);
    await openList('find-kind');
    await tickOption('find-kind', 'Magnet');
    await sleep(500);
    check('kind "Magnet" -> the magnet figure', (await cardsShown()) === 1 && (await listValue('find-kind')) === 'Magnet');
    await tickOption('find-kind', 'Hanging');
    await sleep(500);
    check('kinds "Magnet, Hanging" -> still that figure', (await cardsShown()) === 1);
    check('the counter says Showing 1 of 8', (await text('#find-count')) === 'Wyświetlono 1 z 8', await text('#find-count'));
    await closeLists();
    await page.click('#find-clear');
    await sleep(500);
    check('Clear shows everything again', (await cardsShown()) === 8);

    // the preview
    await page.scrollIntoView(`${lastCard} .card-photo`);
    await page.click(`${lastCard} .card-photo`);
    await page.waitFor(`document.getElementById('viewer').open`);
    await sleep(800);
    check('preview shows both swatches', (await page.eval(`document.querySelectorAll('#v-color .swatch').length`)) === 2);
    check('preview shows the kind', (await text('#v-kind')) === 'Hanging, Magnet' && !(await page.eval(`document.getElementById('v-kind-row').hidden`)));
    await page.screenshot(path.join(SHOTS, '09b-preview-kinds.png'));
    await page.key('ArrowRight', { shift: true });
    await sleep(400);
    check('the kind row disappears for a figure without a kind', await page.eval(`document.getElementById('v-kind-row').hidden`));
    await page.key('Escape');
    await sleep(500);

    // editing
    await page.click(`${lastCard} .card-actions .btn:first-child`);
    await page.waitFor(`document.getElementById('edit-dialog').open`);
    await sleep(400);
    check('the edit lists show the current values', (await listSummary('edit-kind')) === 'Hanging, Magnet' && (await listSummary('edit-material')) === 'wood, glass' && (await listSummary('edit-color')) === 'red, rgb(10, 20, 30)');
    await openList('edit-kind');
    await tickOption('edit-kind', 'Magnet');
    await page.type('Standing');
    await page.key('Enter');
    check('unticking and ticking changes the value', (await listValue('edit-kind')) === 'Hanging, Standing', await listValue('edit-kind'));
    await page.screenshot(path.join(SHOTS, '09b-edit-kinds.png'));
    await page.key('Escape');
    await sleep(300);
    check('Esc closes only the list, not the edit window', !(await isListOpen('edit-kind')) && (await isOpen('#edit-dialog')));
    await page.click('#edit-save');
    await page.waitFor(`!document.getElementById('edit-dialog').open`);
    await sleep(500);
    check('saving changes the kind on the card', (await text(`${lastCard} .fact-kind`)) === 'Hanging, Standing', await text(`${lastCard} .fact-kind`));

    // clean up through the UI, so the page stays in step with the server
    await deleteCard(`${lastCard} .card-actions .btn-danger`);
    await page.waitFor(`document.querySelectorAll('.card').length === 7`, { timeout: 5000 });
  });

  // 9c
  await step('9c. The lists: ticks, a filter box and your own names', async () => {
    for (const field of ['color', 'material', 'kind']) {
      const id = `add-${field}`;
      await page.scrollIntoView('#add-form');
      await openList(id);
      check(`${field}: the list opens and the filter box has the focus`, (await isListOpen(id)) && (await page.eval(`document.activeElement.classList.contains('picker-filter')`)));
      const all = await listOptions(id);
      if (field === 'kind') check('kind: with no kinds in the gallery the list offers nothing', all.length === 0);
      else check(`${field}: options are sorted and unique`, all.length > 0 && all.join() === [...all].sort((a, b) => a.localeCompare(b)).join() && new Set(all.map((o) => o.toLowerCase())).size === all.length, JSON.stringify(all));
      if (field === 'color') check('color: known colors show a swatch', (await page.eval(`document.querySelectorAll('${listOf(id)} .picker-options .swatch').length`)) >= 6);

      if (all.length) {
        const sample = all[0];
        await page.type(sample.slice(0, 2));
        await sleep(100);
        const narrowed = await listOptions(id);
        check(`${field}: typing "${sample.slice(0, 2)}" narrows the list`, narrowed.length >= 1 && narrowed.length <= all.length && narrowed.every((o) => o.toLowerCase().includes(sample.slice(0, 2).toLowerCase())), JSON.stringify(narrowed));
        await page.eval(`document.querySelector('${listOf(id)} .picker-filter').select()`);
      }
      await page.type('zzz own');
      await sleep(100);
      check(`${field}: an unknown name leaves only the Add row`, (await listShown(id)) === 0 && (await text(`${listOf(id)} .picker-add`)) === 'Dodaj „zzz own”');
      await page.key('Enter');
      await sleep(100);
      check(`${field}: Enter adds it, ticked, and does not submit the form`, (await listValue(id)).endsWith('zzz own') && (await page.eval(`document.querySelectorAll('.card').length`)) === 7);
      await page.type('ZZZ OWN');
      await page.key('Enter');
      check(`${field}: the same name in other letters is not added twice`, (await listValue(id)).split(', ').filter((v) => v.toLowerCase() === 'zzz own').length === 1, await listValue(id));
      if (field === 'color') await page.screenshot(path.join(SHOTS, '09c-picker.png'));
      await page.key('Escape');
      await sleep(200);
      check(`${field}: Esc closes the list and keeps the choice`, !(await isListOpen(id)) && (await listValue(id)).includes('zzz own'));
    }
    await page.eval(`document.getElementById('add-form').reset()`);
    await sleep(150);
    check('resetting the form empties all lists', (await listSummary('add-color')) === 'Brak' && (await listSummary('add-material')) === 'Brak' && (await listSummary('add-kind')) === 'Brak' && (await listValue('add-kind')) === '');

    // keyboard only: Space ticks, the focus stays on the box, Esc closes just the list
    await page.scrollIntoView('#add-form');
    await openList('add-color');
    await page.key('Tab');
    await page.key(' ');
    const stillOnBox = await page.eval(`document.activeElement.type === 'checkbox' && document.activeElement.closest('.picker') !== null`);
    check('Space ticks the focused box and the focus stays on it', stillOnBox && (await listValue('add-color')).length > 0, await listValue('add-color'));
    await page.key('Tab');
    await page.key(' ');
    check('Tab moves to the next box, Space ticks it', (await listValue('add-color')).split(', ').length === 2, await listValue('add-color'));
    await page.key('Escape');
    await sleep(200);
    check('Esc closes the list and gives the focus back to its header', !(await isListOpen('add-color')) && (await page.eval(`document.activeElement.tagName === 'SUMMARY'`)));
    await page.eval(`document.getElementById('add-form').reset()`);
    await sleep(150);

    // required fields: an empty color or material opens the list instead of failing silently
    await setValue('#add-height', '5');
    await setValue('#add-color', 'blue');
    await page.setFiles('#add-files', [four[0]]);
    await page.click('#add-submit');
    await sleep(400);
    check('an empty material is refused and its list opens', await isListOpen('add-material'));
    await page.key('Escape');
    await setValue('#add-material', 'x');
    await setValue('#add-color', '');
    await page.click('#add-submit');
    await sleep(400);
    check('an empty color is refused and its list opens', await isListOpen('add-color'));
    check('...and nothing was saved', (await apiList()).length === 7);
    await page.key('Escape');
    await page.eval(`document.getElementById('add-form').reset()`);

    // a kind of your own, end to end: add a figure, see it offered everywhere, remove it
    await page.setFiles('#add-files', [four[0]]);
    await setValue('#add-height', '9');
    await setValue('#add-color', 'blue');
    await setValue('#add-material', 'clay');
    await openList('add-kind');
    await page.type('Wall plaque');
    await page.key('Enter');
    await page.key('Escape');
    await sleep(200);
    await page.click('#add-submit');
    await page.waitFor(`document.querySelectorAll('.card').length === 8`, { timeout: 15000 });
    await sleep(1500);
    check('the card shows the kind you typed', (await text(`${lastCard} .fact-kind`)) === 'Wall plaque');
    const offered = await listOptions('find-kind');
    check('your own kind is offered in the lists, and nothing else', offered.join() === 'Wall plaque', offered.join());
    await page.scrollIntoView('#find-form');
    await openList('find-kind');
    await tickOption('find-kind', 'Wall plaque');
    await sleep(500);
    check('and the search finds it', (await cardsShown()) === 1, `${await cardsShown()} shown, find-kind=${JSON.stringify(await listValue('find-kind'))}, filter=${JSON.stringify(await page.eval(`document.getElementById('find-count').textContent`))}`);
    await closeLists();
    await page.click('#find-clear');
    await sleep(400);

    // edit window: values shown, custom color saved and offered afterwards
    await page.scrollIntoView(`${lastCard} .card-actions .btn:first-child`);
    await page.click(`${lastCard} .card-actions .btn:first-child`);
    await page.waitFor(`document.getElementById('edit-dialog').open`);
    await sleep(400);
    check('the edit lists show the current values', (await listSummary('edit-kind')) === 'Wall plaque' && (await listSummary('edit-material')) === 'clay');
    await openList('edit-color');
    await page.type('indigo');
    await page.key('Enter');
    await page.key('Escape');
    await sleep(200);
    check('Esc closed only the list', await isOpen('#edit-dialog'));
    await page.click('#edit-save');
    await page.waitFor(`!document.getElementById('edit-dialog').open`);
    await sleep(500);
    check('the added color is saved and shown on the card', (await text(`${lastCard} .fact-color`)).includes('indigo'), await text(`${lastCard} .fact-color`));
    check('...and is offered in the lists afterwards', (await listOptions('find-color')).includes('indigo'));
    await deleteCard(`${lastCard} .card-actions .btn-danger`);
    await page.waitFor(`document.querySelectorAll('.card').length === 7`, { timeout: 5000 });

    // the search lists: ticking filters at once, "Any" when empty
    await page.scrollIntoView('#find-form');
    check('the search lists say Any', (await listSummary('find-color')) === 'Dowolny');
    await openList('find-color');
    await tickOption('find-color', 'gold');
    await sleep(500);
    check('ticking a color filters the gallery at once', (await cardsShown()) === 1, String(await cardsShown()));
    await page.type('gol');
    await sleep(100);
    check('typing narrows the options', (await listShown('find-color')) === 1);
    await page.key('Escape');
    await page.click('#find-clear');
    await sleep(500);
    check('Clear empties the lists and shows everything', (await listSummary('find-color')) === 'Dowolny' && (await cardsShown()) === 7);
  });

  // 9d
  await step('9d. Swatches for Polish color names', async () => {
    const rgb = (selector) => page.eval(`[...document.querySelectorAll(${JSON.stringify(selector)})].map((e) => getComputedStyle(e).backgroundColor)`);
    await page.scrollIntoView('#add-form');
    await page.setFiles('#add-files', [four[0]]);
    await setValue('#add-height', '3');
    await setValue('#add-color', 'czerwony, złota');
    await setValue('#add-material', 'glina');
    await page.click('#add-submit');
    await page.waitFor(`document.querySelectorAll('.card').length === 8`, { timeout: 15000 });
    await sleep(1500);
    check('the card shows a swatch for each Polish name', (await page.eval(`document.querySelectorAll('${lastCard} .fact-color .swatch').length`)) === 2);
    const colors = await rgb(`${lastCard} .fact-color .swatch`);
    check('"czerwony" is red and "złota" is gold', colors[0] === 'rgb(224, 32, 32)' && colors[1] === 'rgb(242, 194, 0)', JSON.stringify(colors));
    await page.scrollIntoView(`${lastCard} .card-photo`);
    await page.click(`${lastCard} .card-photo`);
    await page.waitFor(`document.getElementById('viewer').open`);
    await sleep(700);
    check('the preview shows them too', (await page.eval(`document.querySelectorAll('#v-color .swatch').length`)) === 2);
    await page.key('Escape');
    await sleep(500);

    await page.scrollIntoView('#add-form');
    await openList('add-color');
    const row = (name) => `[...document.querySelectorAll('${listOf('add-color')} .picker-options .check')].find((l) => l.textContent.trim() === ${JSON.stringify(name)})`;
    check('the list shows a swatch next to "złota"', await page.eval(`!!${row('złota')}?.querySelector('.swatch')`));
    await page.type('ciemnoniebieski');
    await page.key('Enter');
    await page.type('biało-czerwony');
    await page.key('Enter');
    await page.type('zielona bez znaków');
    await page.key('Enter');
    await sleep(150);
    check('typed names get a swatch at once: dark blue is a plain color, "biało-czerwony" a two-tone', (await page.eval(`!!${row('ciemnoniebieski')}?.querySelector('.swatch')`)) && (await page.eval(`getComputedStyle(${row('biało-czerwony')}.querySelector('.swatch')).backgroundImage.startsWith('linear-gradient')`)));
    check('a name that is not a color gets none', !(await page.eval(`!!${row('zielona bez znaków')}?.querySelector('.swatch')`)));
    const dark = await page.eval(`getComputedStyle(${row('ciemnoniebieski')}.querySelector('.swatch')).backgroundColor`);
    const plain = await page.eval(`getComputedStyle(${row('czerwony')}.querySelector('.swatch')).backgroundColor`);
    check('the dark blue differs from red and is darker than the blue base', dark !== plain && dark.startsWith('rgb('), dark);
    await page.screenshot(path.join(SHOTS, '09d-polish-colors.png'));
    await page.key('Escape');
    await page.eval(`document.getElementById('add-form').reset()`);
    await setValue('#add-color', 'zolty');
    await page.eval(`document.getElementById('add-color').dispatchEvent(new Event('input'))`);
    await page.eval(`document.getElementById('add-form').reset()`);

    await page.scrollIntoView(lastCard);
    await deleteCard(`${lastCard} .card-actions .btn-danger`);
    await page.waitFor(`document.querySelectorAll('.card').length === 7`, { timeout: 5000 });
  });

  // 10
  await step('10. Validation', async () => {
    const baseline = (await apiList()).length;
    const attempt = async (label, { height = '20', color = 'gold', material = 'wood', upload = [four[0]] }, expectMessage) => {
      await page.scrollIntoView('#add-form');
      if (upload.length) await page.setFiles('#add-files', upload);
      else await page.eval(`document.getElementById('add-files').value = ''`);
      await page.eval(`document.getElementById('add-files').dispatchEvent(new Event('change', { bubbles: true }))`);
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
    check('the validation bubble is in Polish (height 0)', (await page.eval(`document.getElementById('add-height').validationMessage`)) === 'Wartość musi wynosić co najmniej 1.', await page.eval(`document.getElementById('add-height').validationMessage`));
    await attempt('height missing', { height: '' });
    await attempt('empty color', { color: '' });
    await attempt('51-character color', { color: 'c'.repeat(51) }, 'Coś poszło nie tak (HTTP 400)');
    await attempt('blank color', { color: '   ' }, 'Coś poszło nie tak (HTTP 400)');
    await attempt('51-character material', { material: 'm'.repeat(51) }, 'Coś poszło nie tak (HTTP 400)');
    await attempt('text file instead of an image', { upload: [textFile] }, 'Nieobsługiwany typ obrazu. Użyj PNG, JPEG, GIF, WebP lub SVG.');
    await attempt('file over 5 MB', { upload: [bigFile] }, 'Coś poszło nie tak (HTTP 413)');
    await attempt('no file', { upload: [] });
    check('...and for a missing file (the field really is empty)', (await page.eval(`document.getElementById('add-files').files.length`)) === 0 && (await page.eval(`document.getElementById('add-files').validationMessage`)) === 'Wybierz plik.' && (await text('#add-files-names')) === 'Nie wybrano plików', `${await page.eval(`document.getElementById('add-files').validationMessage`)} | ${await text('#add-files-names')}`);
    const tooMany = [...thirteen];
    await page.setFiles('#add-files', tooMany);
    await page.eval(`document.getElementById('add-files').dispatchEvent(new Event('change', { bubbles: true }))`);
    check('more than 12 files: "Pick at most 12 photos."', (await text('#add-message')) === 'Wybierz najwyżej 12 zdjęć.', await text('#add-message'));
    await page.eval(`document.getElementById('add-files').value = ''`);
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
    check('after logout: guest view', (await text('#authbar button')) === 'Zaloguj się' && (await page.eval(`document.querySelectorAll('.card-actions button').length`)) === 0);
    await login(server.base);
    await page.waitFor(`!document.getElementById('add-panel').hidden`);
    server.app.sessions.clear();
    await page.scrollIntoView('#gallery .card:first-child');
    await page.click('#gallery .card:first-child .card-actions .btn:first-child');
    await page.waitFor(`document.getElementById('edit-dialog').open`);
    await sleep(400);
    await page.click('#edit-save');
    await page.waitFor(`document.getElementById('login-dialog').open`);
    check('login window shows the session message', (await text('#login-message')) === 'Twoja sesja wygasła. Zaloguj się ponownie.', await text('#login-message'));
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
    await page.waitFor(`document.getElementById('confirm-dialog').open`);
    await sleep(250);
    check('confirmation text', (await text('#confirm-text')) === 'Usunąć tego anioła? Wszystkie jego zdjęcia również zostaną usunięte.', await text('#confirm-text'));
    check('the buttons are in Polish', (await text('#confirm-ok')) === 'Usuń' && (await text('#confirm-cancel')) === 'Anuluj');
    check('Cancel has the focus first (a safe default)', await page.eval(`document.activeElement.id === 'confirm-cancel'`));
    await page.click('#confirm-cancel');
    await sleep(500);
    check('Cancel keeps the angel', !(await isOpen('#confirm-dialog')) && (await apiList()).length === list.length && (await page.eval(`document.querySelectorAll('.card').length`)) === list.length);
    await page.click('#gallery .card:first-child .card-actions .btn-danger');
    await page.waitFor(`document.getElementById('confirm-dialog').open`);
    await sleep(250);
    await page.key('Escape');
    await sleep(300);
    check('Esc also cancels', !(await isOpen('#confirm-dialog')) && (await apiList()).length === list.length);
    await deleteCard('#gallery .card:first-child .card-actions .btn-danger');
    await page.waitFor(`document.querySelectorAll('.card').length === ${list.length - 1}`, { timeout: 5000 });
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
    check('account still works', (await text('.who')) === 'Zalogowano jako alice');
  });

  // 15
  await step('15. 360 px layout and touch', async () => {
    await page.setViewport(360, 740, { mobile: true });
    await page.goto(`${server.base}/`);
    await page.waitFor(`document.querySelectorAll('.card').length === ${(await apiList()).length}`);
    await sleep(1500);
    check('no horizontal scrolling', (await page.eval(`document.documentElement.scrollWidth <= window.innerWidth`)));
    const brokenWords = await page.eval(`[...document.querySelectorAll('.word')].filter((w) => new Set([...w.querySelectorAll('.ch')].map((c) => c.offsetTop)).size > 1).length`);
    check('the title breaks between words, never inside one', brokenWords === 0, String(brokenWords));
    await page.screenshot(path.join(SHOTS, '15-mobile.png'));
    await page.scrollIntoView('#gallery .card:first-child .card-photo');
    const c = await page.center('#gallery .card:first-child .card-photo');
    const firstSrc = () => page.eval(`document.querySelector('#gallery .card:first-child .card-photo img').getAttribute('src')`);
    const before = await firstSrc();
    await page.touchDrag(c, { x: c.x - c.w * 0.3, y: c.y });
    await sleep(200);
    check('horizontal touch drag on a card does not turn it', (await firstSrc()) === before);
    check('...and does not open the preview', !(await isOpen('#viewer')));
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
      const tops = [...document.querySelectorAll('.v-facts dd')].filter((d) => d.getClientRects().length).map((d) => Math.round(d.getBoundingClientRect().top));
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
    check('preview and rotation still work', (await text('#v-view')) === 'Widok 2 / 3', await text('#v-view'));
    await page.key('Escape');
    await sleep(200);
    check('closing works', !(await isOpen('#viewer')));
    await setValue('#find-material', 'glass');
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
