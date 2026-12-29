/** Skleja nazwy klas, pomijając wartości fałszywe: `cx(styles.card, active && styles.active)`. */
export function cx(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}
