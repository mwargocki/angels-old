// Turns the name of a color into something a swatch can be painted with.
// CSS knows English names ("red", "gold") and notations such as #fc0 or rgb(1, 2, 3).
// This adds Polish names in every form ("czerwony", "czerwona", "czerwonego"), also typed
// without Polish letters, plus "ciemno…/jasno…" shades and two-tone words ("biało-czerwony").
// Pure functions: no DOM, so they can be tested in Node.

const KEYWORDS = /^(inherit|initial|unset|revert|revert-layer|currentcolor)$/i;
const UNSAFE = /[;{}]|var\(|env\(|attr\(|url\(/i;

// Stems (a color word with its ending and Polish letters removed) -> color.
const BASE = {
  czerwon: '#e02020', czerwien: '#e02020', malinow: '#c2185b', bordow: '#7b1e2e', wisniow: '#8e1b3a',
  rozow: '#ffa6c9', roz: '#ffa6c9', lososiow: '#ff8c69', morelow: '#fbceb1',
  pomaranczow: '#ff8c1a', pomarancz: '#ff8c1a', bursztynow: '#ffbf00',
  zolt: '#ffd400', cytrynow: '#fff44f', piaskow: '#e6cf9a',
  zlot: '#f2c200', zlocist: '#f2c200',
  zielon: '#2e9e3e', zielen: '#2e9e3e', limonkow: '#b5e61d', oliwkow: '#808000', seledynow: '#b4e7c5',
  mietow: '#98ffd0', turkusow: '#30d5c8', turkus: '#30d5c8', morsk: '#1e90a8',
  niebiesk: '#2f6bff', blekitn: '#7ec8ff', granatow: '#14246b', granat: '#14246b',
  fioletow: '#7e3ff2', fiolet: '#7e3ff2', purpurow: '#9b2d9b', lil: '#c8a2e8', lawendow: '#b9a3e3',
  brazow: '#8b5a2b', braz: '#8b5a2b', czekoladow: '#5a3320', kawow: '#6f4e37', miedzian: '#b87333', miedz: '#b87333',
  bezow: '#e8d8b8', bez: '#e8d8b8', kremow: '#fff3d6',
  bial: '#fafafa', biel: '#fafafa', czarn: '#111111', czern: '#111111',
  szar: '#8a8a8a', popielat: '#8a8a8a', grafitow: '#3b3f45',
  srebrn: '#c0c0c0', srebrzyst: '#c0c0c0', srebr: '#c0c0c0',
};

const MODIFIERS = { ciemn: 'dark', jasn: 'light' };
const ENDINGS = ['ego', 'emu', 'ymi', 'imi', 'ych', 'ich', 'ej', 'ym', 'im', 'ie', 'y', 'i', 'a', 'e', 'u', 'o'];

// lower case, no Polish letters ("Żółty" -> "zolty")
function plain(word) {
  return word
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

function stem(word) {
  const w = plain(word);
  if (BASE[w]) return w;
  for (const ending of ENDINGS) {
    if (w.length > ending.length + 1 && w.endsWith(ending)) {
      const cut = w.slice(0, -ending.length);
      if (BASE[cut]) return cut;
    }
  }
  return null;
}

const hexToRgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const rgbToHex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

function shade(hex, kind) {
  const target = kind === 'dark' ? 0 : 255;
  const amount = kind === 'dark' ? 0.4 : 0.5;
  return rgbToHex(hexToRgb(hex).map((v) => v + (target - v) * amount));
}

// One word, maybe with a shade stuck to the front: "czerwona", "ciemnozielony".
function word(text) {
  const direct = stem(text);
  if (direct) return BASE[direct];
  const joined = /^(ciemn|jasn)o(.+)$/.exec(plain(text));
  const inner = joined && stem(joined[2]);
  return inner ? shade(BASE[inner], MODIFIERS[joined[1]]) : null;
}

// "ciemny niebieski": the shade can also be a separate word.
function phrase(text) {
  const parts = text.trim().split(/\s+/);
  if (parts.length === 1) return word(parts[0]);
  if (parts.length !== 2) return null;
  const separate = /^(ciemn|jasn)(y|a|e|ego|ej|o)?$/.exec(plain(parts[0]));
  const base = separate && word(parts[1]);
  return base ? shade(base, MODIFIERS[separate[1]]) : null;
}

// Returns a hex color (or a hard two-tone gradient for "biało-czerwony"), or null.
export function polishColor(text) {
  if (typeof text !== 'string') return null;
  const parts = text.split('-').map((part) => part.trim());
  if (parts.some((part) => !part) || parts.length > 2) return null;
  if (parts.length === 1) return phrase(parts[0]);
  // "ciemno-zielony" is one shaded color, not two
  if (/^(ciemn|jasn)o$/.test(plain(parts[0]))) return phrase(`${parts[0]} ${parts[1]}`);
  const left = word(parts[0]);
  const right = phrase(parts[1]);
  return left && right ? `linear-gradient(90deg, ${left} 50%, ${right} 50%)` : null;
}

function cssSupports(value) {
  return typeof CSS !== 'undefined' && CSS.supports('color', value);
}

// The value to paint a swatch with, or null when the text is not a known color.
// `supports` decides what counts as a CSS color; the browser's own check by default.
export function resolveColor(text, supports = cssSupports) {
  if (typeof text !== 'string') return null;
  const value = text.trim();
  if (!value || KEYWORDS.test(value) || UNSAFE.test(value)) return null;
  if (supports(value)) return value;
  return polishColor(value);
}
