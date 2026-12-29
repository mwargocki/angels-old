// Zamienia nazwę koloru na coś, czym można pomalować próbkę.
// CSS zna angielskie nazwy ("red", "gold") i zapisy typu #fc0 albo rgb(1, 2, 3).
// Tu dodajemy polskie nazwy w każdej formie ("czerwony", "czerwona", "czerwonego"), także
// pisane bez polskich liter, odcienie "ciemno…/jasno…" i słowa dwukolorowe ("biało-czerwony").
// Czyste funkcje bez DOM, więc da się je testować w Node.

const KEYWORDS = /^(inherit|initial|unset|revert|revert-layer|currentcolor)$/i;
const UNSAFE = /[;{}]|var\(|env\(|attr\(|url\(/i;

// Rdzenie (słowo koloru bez końcówki i polskich liter) na kolor.
const BASE: Record<string, string> = {
  czerwon: '#e02020',
  czerwien: '#e02020',
  malinow: '#c2185b',
  bordow: '#7b1e2e',
  wisniow: '#8e1b3a',
  rozow: '#ffa6c9',
  roz: '#ffa6c9',
  lososiow: '#ff8c69',
  morelow: '#fbceb1',
  pomaranczow: '#ff8c1a',
  pomarancz: '#ff8c1a',
  bursztynow: '#ffbf00',
  zolt: '#ffd400',
  cytrynow: '#fff44f',
  piaskow: '#e6cf9a',
  zlot: '#f2c200',
  zlocist: '#f2c200',
  zielon: '#2e9e3e',
  zielen: '#2e9e3e',
  limonkow: '#b5e61d',
  oliwkow: '#808000',
  seledynow: '#b4e7c5',
  mietow: '#98ffd0',
  turkusow: '#30d5c8',
  turkus: '#30d5c8',
  morsk: '#1e90a8',
  niebiesk: '#2f6bff',
  blekitn: '#7ec8ff',
  granatow: '#14246b',
  granat: '#14246b',
  fioletow: '#7e3ff2',
  fiolet: '#7e3ff2',
  purpurow: '#9b2d9b',
  lil: '#c8a2e8',
  lawendow: '#b9a3e3',
  brazow: '#8b5a2b',
  braz: '#8b5a2b',
  czekoladow: '#5a3320',
  kawow: '#6f4e37',
  miedzian: '#b87333',
  miedz: '#b87333',
  bezow: '#e8d8b8',
  bez: '#e8d8b8',
  kremow: '#fff3d6',
  bial: '#fafafa',
  biel: '#fafafa',
  czarn: '#111111',
  czern: '#111111',
  szar: '#8a8a8a',
  popielat: '#8a8a8a',
  grafitow: '#3b3f45',
  srebrn: '#c0c0c0',
  srebrzyst: '#c0c0c0',
  srebr: '#c0c0c0',
};

type Shade = 'dark' | 'light';
const MODIFIERS: Record<string, Shade> = { ciemn: 'dark', jasn: 'light' };
const ENDINGS = [
  'ego',
  'emu',
  'ymi',
  'imi',
  'ych',
  'ich',
  'ej',
  'ym',
  'im',
  'ie',
  'y',
  'i',
  'a',
  'e',
  'u',
  'o',
];

// małe litery, bez polskich znaków ("Żółty" -> "zolty")
function plain(word: string): string {
  return word.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function stem(word: string): string | null {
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

const hexToRgb = (hex: string): number[] =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const rgbToHex = (rgb: number[]): string =>
  `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

function shade(hex: string, kind: Shade): string {
  const target = kind === 'dark' ? 0 : 255;
  const amount = kind === 'dark' ? 0.4 : 0.5;
  return rgbToHex(hexToRgb(hex).map((v) => v + (target - v) * amount));
}

// Jedno słowo, może z odcieniem doklejonym z przodu: "czerwona", "ciemnozielony".
function word(text: string): string | null {
  const direct = stem(text);
  if (direct) return BASE[direct] ?? null;
  const joined = /^(ciemn|jasn)o(.+)$/.exec(plain(text));
  const inner = joined?.[2] ? stem(joined[2]) : null;
  const modifier = joined?.[1] ? MODIFIERS[joined[1]] : undefined;
  const base = inner ? BASE[inner] : undefined;
  return base && modifier ? shade(base, modifier) : null;
}

// "ciemny niebieski": odcień może też być osobnym słowem.
function phrase(text: string): string | null {
  const parts = text.trim().split(/\s+/);
  if (parts.length === 1) return word(parts[0] ?? '');
  if (parts.length !== 2) return null;
  const separate = /^(ciemn|jasn)(y|a|e|ego|ej|o)?$/.exec(plain(parts[0] ?? ''));
  const modifier = separate?.[1] ? MODIFIERS[separate[1]] : undefined;
  const base = separate && modifier ? word(parts[1] ?? '') : null;
  return base && modifier ? shade(base, modifier) : null;
}

/** Kolor w zapisie hex (albo ostry dwukolorowy gradient dla "biało-czerwony"), albo `null`. */
export function polishColor(text: unknown): string | null {
  if (typeof text !== 'string') return null;
  const parts = text.split('-').map((part) => part.trim());
  if (parts.some((part) => !part) || parts.length > 2) return null;
  if (parts.length === 1) return phrase(parts[0] ?? '');
  // "ciemno-zielony" to jeden odcień, a nie dwa kolory
  if (/^(ciemn|jasn)o$/.test(plain(parts[0] ?? ''))) {
    return phrase(`${parts[0]} ${parts[1]}`);
  }
  const left = word(parts[0] ?? '');
  const right = phrase(parts[1] ?? '');
  return left && right ? `linear-gradient(90deg, ${left} 50%, ${right} 50%)` : null;
}

function cssSupports(value: string): boolean {
  return typeof CSS !== 'undefined' && CSS.supports('color', value);
}

/**
 * Wartość do pomalowania próbki albo `null`, gdy tekst nie jest znanym kolorem.
 * `supports` rozstrzyga, co jest kolorem CSS (domyślnie sprawdza przeglądarka).
 */
export function resolveColor(
  text: unknown,
  supports: (value: string) => boolean = cssSupports,
): string | null {
  if (typeof text !== 'string') return null;
  const value = text.trim();
  if (!value || KEYWORDS.test(value) || UNSAFE.test(value)) return null;
  if (supports(value)) return value;
  return polishColor(value);
}
