import fs from 'node:fs';

const FEATHER = '#fffdfa';
const OUTLINE = '#e3d7c8';
const GOLD = '#f2c75c';

// What each figure holds. `draw` is placed in the hands; handL / handR are where the arms end.
const ITEMS = {
  candle: {
    handL: [298, 458],
    handR: [322, 458],
    draw: `
      <rect x="297" y="398" width="26" height="64" rx="4" fill="#fff4d6" stroke="#e2c98b" stroke-width="3"/>
      <path d="M310 346 C 292 370 296 392 310 394 C 324 392 328 370 310 346 Z" fill="#ffb53d"/>
      <path d="M310 366 C 303 378 305 390 310 391 C 315 390 317 378 310 366 Z" fill="#fff3a6"/>
      <ellipse cx="310" cy="464" rx="34" ry="9" fill="${GOLD}" stroke="#c99a2e" stroke-width="3"/>`,
  },
  trumpet: {
    handL: [310, 448],
    handR: [360, 432],
    draw: `
      <path d="M296 452 L452 398" stroke="#c99a2e" stroke-width="16" stroke-linecap="round"/>
      <path d="M296 452 L452 398" stroke="${GOLD}" stroke-width="10" stroke-linecap="round"/>
      <path d="M446 376 L506 346 L520 424 L452 414 Z" fill="#f6d57a" stroke="#c99a2e" stroke-width="4" stroke-linejoin="round"/>`,
  },
  crook: {
    handL: [334, 470],
    handR: [334, 420],
    draw: `
      <path d="M334 700 L334 330 C 334 268 410 268 410 330" stroke="#8a5a2b" stroke-width="16" fill="none" stroke-linecap="round"/>
      <path d="M334 700 L334 330 C 334 268 410 268 410 330" stroke="#c28a50" stroke-width="8" fill="none" stroke-linecap="round"/>`,
  },
  flame: {
    handL: [292, 452],
    handR: [330, 452],
    draw: `
      <path d="M311 318 C 262 372 268 424 311 440 C 354 424 360 372 311 318 Z" fill="#e8452f"/>
      <path d="M311 350 C 282 388 288 424 311 434 C 334 424 340 388 311 350 Z" fill="#ff9a2e"/>
      <path d="M311 388 C 297 406 300 426 311 430 C 322 426 325 406 311 388 Z" fill="#fff0a0"/>`,
  },
  sword: {
    handL: [374, 492],
    handR: [374, 468],
    draw: `
      <path d="M374 252 L388 280 L388 468 L360 468 L360 280 Z" fill="#dfe6f1" stroke="#9aa6bb" stroke-width="3" stroke-linejoin="round"/>
      <path d="M374 262 L374 468" stroke="#fff" stroke-width="3"/>
      <rect x="336" y="468" width="76" height="14" rx="6" fill="${GOLD}" stroke="#c99a2e" stroke-width="3"/>
      <rect x="367" y="482" width="14" height="40" rx="5" fill="#8a5a2b"/>
      <circle cx="374" cy="530" r="10" fill="${GOLD}" stroke="#c99a2e" stroke-width="3"/>`,
  },
  harp: {
    handL: [330, 470],
    handR: [388, 430],
    draw: `
      <path d="M326 520 C 322 420 340 372 396 366 C 420 364 426 392 404 408 C 386 422 376 470 384 520 Z" fill="none" stroke="#c99a2e" stroke-width="12" stroke-linejoin="round"/>
      <path d="M326 520 C 322 420 340 372 396 366 C 420 364 426 392 404 408 C 386 422 376 470 384 520 Z" fill="none" stroke="${GOLD}" stroke-width="6" stroke-linejoin="round"/>
      <g stroke="#f7e3a3" stroke-width="2">
        <path d="M340 505 L342 392"/><path d="M350 505 L352 380"/><path d="M360 508 L368 374"/>
        <path d="M370 510 L384 394"/><path d="M378 512 L398 406"/>
      </g>`,
  },
};

const FIGURES = [
  { item: 'candle', height: 180, color: 'gold', material: 'bronze', bg: ['#ffe9b8', '#ffc4d4'] },
  { item: 'trumpet', height: 165, color: 'blue', material: 'porcelain', bg: ['#bcdcff', '#d9c9ff'] },
  { item: 'crook', height: 170, color: 'green', material: 'wood', bg: ['#c8f2d6', '#fff2b9'] },
  { item: 'flame', height: 175, color: 'red', material: 'glass', bg: ['#ffcbc3', '#ffdfaa'] },
  { item: 'sword', height: 200, color: 'silver', material: 'marble', bg: ['#e2e8f4', '#c5d0ff'] },
  { item: 'harp', height: 60, color: 'pink', material: 'plaster', bg: ['#ffd3e9', '#ffeaf6'], cherub: true },
];

const wing = `
  <path d="M258 340 C 170 250 56 272 46 404 C 40 474 80 506 112 494 C 112 534 162 548 192 522
           C 208 550 248 542 264 506 Z" fill="${FEATHER}" stroke="${OUTLINE}" stroke-width="4" stroke-linejoin="round"/>
  <path d="M230 360 C 160 320 96 350 84 420 M236 410 C 180 392 130 420 122 470 M244 450 C 204 446 172 466 168 506"
        fill="none" stroke="${OUTLINE}" stroke-width="3" stroke-linecap="round"/>`;

const wings = (spread = 1) => `
  <g transform="translate(300 0) scale(${spread} 1) translate(-300 0)">${wing}
  <g transform="translate(600 0) scale(-1 1)">${wing}</g></g>`;

const robe = `
  <path d="M250 330 C 236 402 200 520 166 654 C 240 682 360 682 434 654 C 400 520 364 402 350 330
           Q 300 308 250 330 Z" fill="url(#robe)" stroke="${OUTLINE}" stroke-width="4" stroke-linejoin="round"/>
  <path d="M286 420 C 282 500 270 580 252 668 M316 420 C 322 500 336 580 356 668 M300 440 C 300 520 300 600 300 676"
        fill="none" stroke="#e8dfd2" stroke-width="3" stroke-linecap="round"/>
  <path d="M250 330 Q 300 352 350 330" fill="none" stroke="${GOLD}" stroke-width="7" stroke-linecap="round"/>`;

const arm = (from, to) =>
  `<path d="M${from[0]} ${from[1]} Q ${from[0] + (to[0] - from[0]) * 0.1 - 18 * Math.sign(300 - from[0])} ${(from[1] + to[1]) / 2 + 20} ${to[0]} ${to[1]}"
         fill="none" stroke="${OUTLINE}" stroke-width="30" stroke-linecap="round"/>
   <path d="M${from[0]} ${from[1]} Q ${from[0] + (to[0] - from[0]) * 0.1 - 18 * Math.sign(300 - from[0])} ${(from[1] + to[1]) / 2 + 20} ${to[0]} ${to[1]}"
         fill="none" stroke="#fffaf4" stroke-width="24" stroke-linecap="round"/>
   <circle cx="${to[0]}" cy="${to[1]}" r="13" fill="#fffaf4" stroke="${OUTLINE}" stroke-width="3"/>`;

const head = (view) => {
  const face =
    view === 'front'
      ? `<path d="M276 262 Q 284 270 292 262 M308 262 Q 316 270 324 262" fill="none" stroke="#7b6a5b" stroke-width="3.5" stroke-linecap="round"/>
         <path d="M288 286 Q 300 296 312 286" fill="none" stroke="#c0766c" stroke-width="3.5" stroke-linecap="round"/>
         <circle cx="268" cy="280" r="8" fill="#ffc9c0" opacity=".7"/><circle cx="332" cy="280" r="8" fill="#ffc9c0" opacity=".7"/>`
      : view === 'side'
        ? `<path d="M318 262 Q 326 268 334 262" fill="none" stroke="#7b6a5b" stroke-width="3.5" stroke-linecap="round"/>
           <path d="M350 270 L362 284 L350 286 Z" fill="#fffaf4" stroke="${OUTLINE}" stroke-width="3" stroke-linejoin="round"/>
           <path d="M326 296 Q 336 302 346 294" fill="none" stroke="#c0766c" stroke-width="3.5" stroke-linecap="round"/>`
        : '';
  const hair =
    view === 'back'
      ? `<path d="M246 258 C 240 196 360 196 354 258 C 352 300 330 318 300 318 C 270 318 248 300 246 258 Z" fill="#f0cf7e" stroke="#d9b55c" stroke-width="3"/>
         <path d="M270 232 C 290 250 296 280 292 312 M320 232 C 306 252 304 280 308 312" fill="none" stroke="#d9b55c" stroke-width="3" stroke-linecap="round"/>`
      : `<path d="M247 256 C 242 196 358 196 353 256 C 340 226 262 226 247 256 Z" fill="#f0cf7e" stroke="#d9b55c" stroke-width="3"/>`;
  return `<circle cx="300" cy="260" r="54" fill="#fffaf4" stroke="${OUTLINE}" stroke-width="4"/>${hair}${face}`;
};

const halo = `
  <ellipse cx="300" cy="190" rx="66" ry="17" fill="none" stroke="${GOLD}" stroke-width="9" opacity=".95"/>
  <ellipse cx="300" cy="190" rx="66" ry="17" fill="none" stroke="#fff3bf" stroke-width="3"/>`;

export function angelSvg(figure, view) {
  const item = ITEMS[figure.item];
  const [from, to] = figure.bg;
  const body = `${robe}${head(view)}${halo}`;
  const squeezed =
    view === 'side' ? `<g transform="translate(300 0) scale(.62 1) translate(-300 0)">${body}</g>` : body;
  const arms = view === 'back' ? '' : `${arm([262, 366], item.handL)}${arm([338, 366], item.handR)}`;
  const held = view === 'back' ? '' : item.draw;
  const wingLayer = view === 'back' ? '' : view === 'side' ? wings(0.5) : wings();
  const frontWings = view === 'back' ? wings(1.05) : '';
  const scale = figure.cherub ? 'translate(300 760) scale(.74) translate(-300 -760)' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 760" width="600" height="760">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>
    <linearGradient id="robe" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#efe6da"/></linearGradient>
    <radialGradient id="glow" cx=".5" cy=".38" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="600" height="760" fill="url(#bg)"/>
  <rect width="600" height="760" fill="url(#glow)"/>
  <g fill="#fff" opacity=".7"><circle cx="70" cy="90" r="4"/><circle cx="520" cy="130" r="3"/><circle cx="540" cy="560" r="4"/><circle cx="60" cy="600" r="3"/></g>
  <ellipse cx="300" cy="700" rx="150" ry="16" fill="#000" opacity=".1"/>
  <g transform="${scale}">${wingLayer}${squeezed}${arms}${held}${frontWings}</g>
</svg>`;
}

const VIEWS = ['front', 'side', 'back'];

// First start only: six figures, three views each. `store.wasSeeded()` makes sure they
// do not come back after being deleted.
export function seedIfFirstRun(store) {
  if (store.wasSeeded()) return;
  if (store.count() === 0) {
    for (const figure of FIGURES) {
      const [front, ...rest] = VIEWS.map((view) => {
        const tmpPath = store.tmpFile();
        fs.writeFileSync(tmpPath, angelSvg(figure, view), { mode: 0o600 });
        return { type: 'image/svg+xml', tmpPath };
      });
      const angel = store.create(figure, front);
      for (const upload of rest) store.addImage(angel.id, upload);
    }
  }
  store.markSeeded();
}
