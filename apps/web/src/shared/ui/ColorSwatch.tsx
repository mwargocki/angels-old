import { resolveColor } from '../lib/colors';
import { splitList } from '../lib/text';

/**
 * Próbka koloru dla nazw, które umiemy rozpoznać: kolory CSS (angielskie nazwy, hex, rgb())
 * oraz polskie nazwy typu "czerwony" albo "ciemnozielona". Dla reszty nie ma próbki.
 * Wartość trafia do stylu przez CSSOM, więc nie narusza CSP bez `unsafe-inline`.
 */
export function ColorSwatch({ color }: { color: string }) {
  const value = resolveColor(color);
  if (!value) return null;
  return <span className="swatch" aria-hidden="true" style={{ background: value }} />;
}

/** Próbka i nazwa dla każdego koloru z "red, gold". Zwykły tekst, gdy nic się nie wydziela. */
export function ColorList({ color }: { color: string }) {
  const items = splitList(color);
  if (!items.length) return <>{color}</>;
  return (
    <span className="colors">
      {items.map((item, index) => (
        <span className="color-item" key={`${index}-${item}`}>
          <ColorSwatch color={item} />
          {item}
        </span>
      ))}
    </span>
  );
}
