/** "red, gold" -> ["red", "gold"]. Przecinki w nawiasach należą do jednej wartości: "rgb(1, 2, 3), blue". */
export function splitList(text: unknown): string[] {
  const items: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of String(text ?? '')) {
    if (char === '(') depth += 1;
    if (char === ')') depth = Math.max(0, depth - 1);
    if (char === ',' && depth === 0) {
      items.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  items.push(current);
  return items.map((item) => item.trim()).filter(Boolean);
}

/** Postać do porównań: bez spacji na brzegach, w NFC, małymi literami. */
export const normalize = (text: unknown): string =>
  String(text).trim().normalize('NFC').toLowerCase();
