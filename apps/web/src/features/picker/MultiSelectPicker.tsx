import type { KeyboardEvent } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { normalize, splitList } from '../../shared/lib/text';
import { ColorSwatch } from '../../shared/ui/ColorSwatch';
import styles from './MultiSelectPicker.module.css';

interface MultiSelectPickerProps {
  /** Wartość jako tekst po przecinkach: "red, gold". */
  value: string;
  onChange: (value: string) => void;
  /** Wartości już używane w galerii, oferowane jako pola wyboru. */
  options: readonly string[];
  /** Id etykiety pola, do której odnosi się nazwa dostępnościowa. */
  labelId: string;
  /** Tekst, gdy nic nie zaznaczono ("Brak", "Dowolny"). */
  empty: string;
  /** Rzeczownik do opisów dla czytników ekranu ("kolor", "materiał"). */
  noun: string;
  invalid?: boolean;
  testId?: string;
}

/**
 * Lista rozwijana dla pola z wartościami po przecinku, np. kolorów. Pokazuje istniejące wartości
 * jako pola wyboru, a u góry ma pole tekstowe: pisanie zawęża listę, a nazwę spoza listy można
 * dodać (Enter albo wiersz "Dodaj"). Wartość jest kontrolowana z zewnątrz, więc czyszczenie
 * formularza i edycja figurki od razu się w niej odbijają.
 */
export function MultiSelectPicker({
  value,
  onChange,
  options,
  labelId,
  empty,
  noun,
  invalid,
  testId,
}: MultiSelectPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const filterRef = useRef<HTMLInputElement>(null);
  const summaryRef = useRef<HTMLElement>(null);

  const selected = useMemo(() => splitList(value), [value]);
  const typed = query.trim();
  const needle = normalize(typed);

  const isSelected = (candidate: string) =>
    selected.some((item) => normalize(item) === normalize(candidate));

  const all = useMemo(() => {
    const unique: string[] = [];
    for (const candidate of [...options, ...selected]) {
      if (!unique.some((item) => normalize(item) === normalize(candidate))) unique.push(candidate);
    }
    return unique.sort((a, b) => a.localeCompare(b));
  }, [options, selected]);

  const rows = all.filter((candidate) => !needle || normalize(candidate).includes(needle));
  const canAdd = typed !== '' && !all.some((candidate) => normalize(candidate) === needle);

  function toggle(candidate: string, on: boolean) {
    const rest = selected.filter((item) => normalize(item) !== normalize(candidate));
    onChange((on ? [...rest, candidate] : rest).join(', '));
  }

  function addTyped() {
    if (!typed) return;
    const known = [...options, ...selected].find((item) => normalize(item) === needle);
    toggle(known ?? typed, true);
    setQuery('');
  }

  // Zamknięta lista zawsze ma czysty filtr.
  function setListOpen(next: boolean) {
    setOpen(next);
    if (!next) setQuery('');
  }

  // Otwarta lista przenosi fokus na pole filtra.
  useEffect(() => {
    if (open) filterRef.current?.focus();
  }, [open]);

  // Kliknięcie poza listą ją zamyka.
  useEffect(() => {
    if (!open) return;
    const onDocumentClick = (event: MouseEvent) => {
      if (!detailsRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('click', onDocumentClick);
    return () => document.removeEventListener('click', onDocumentClick);
  }, [open]);

  function onKeyDown(event: KeyboardEvent<HTMLDetailsElement>) {
    // Pytamy sam element, a nie stan Reacta: zdarzenie `toggle` aktualizuje stan z opóźnieniem,
    // a Esc naciśnięty zaraz po otwarciu listy zamknąłby wtedy całe okno dookoła.
    if (event.key !== 'Escape' || !event.currentTarget.open) return;
    // zamyka tylko listę, a nie okno dookoła
    event.preventDefault();
    event.stopPropagation();
    setListOpen(false);
    summaryRef.current?.focus();
  }

  return (
    <details
      ref={detailsRef}
      className={styles.dropdown}
      open={open}
      onToggle={(event) => setListOpen(event.currentTarget.open)}
      onKeyDown={onKeyDown}
      data-testid={testId}
    >
      <summary
        ref={summaryRef}
        aria-labelledby={labelId}
        aria-invalid={invalid ? 'true' : undefined}
        className={invalid ? styles.invalid : undefined}
      >
        <span className={styles.value}>{selected.length ? selected.join(', ') : empty}</span>
      </summary>
      <div className={styles.menu}>
        <input
          ref={filterRef}
          type="text"
          className={styles.filter}
          placeholder="Filtruj lub dodaj"
          autoComplete="off"
          aria-label={`Filtruj lub dodaj (${noun})`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            // Enter dodaje wpisaną nazwę i nie może wysłać formularza dookoła.
            event.preventDefault();
            addTyped();
          }}
        />
        <div className={styles.options} role="group" aria-label={`Wybierz (${noun})`}>
          {rows.map((candidate) => (
            <label className={styles.check} key={normalize(candidate)}>
              <input
                type="checkbox"
                checked={isSelected(candidate)}
                // Zaznaczenie tylko zmienia wartość. Przebudowa wierszy zabrałaby fokus klawiatury.
                onChange={(event) => toggle(candidate, event.target.checked)}
              />
              <ColorSwatch color={candidate} />
              <span>{candidate}</span>
            </label>
          ))}
          {!all.length && !typed && (
            <p className={styles.empty}>Na razie nic. Wpisz nazwę i naciśnij Enter.</p>
          )}
          {canAdd && (
            <button type="button" className={styles.add} onClick={addTyped}>
              Dodaj „{typed}”
            </button>
          )}
        </div>
      </div>
    </details>
  );
}
