import type { AngelFilter } from './filter';
import { countText } from './filter';
import { MultiSelectPicker } from '../picker/MultiSelectPicker';
import type { Suggestions } from '../picker/suggestions';
import type { SearchInputs } from './searchInputs';
import { emptySearchInputs } from './searchInputs';

interface SearchPanelProps {
  inputs: SearchInputs;
  onChange: (inputs: SearchInputs) => void;
  filter: AngelFilter;
  suggestions: Suggestions;
  shown: number;
  total: number;
}

/** Panel "Znajdź anioły": filtrowanie na bieżąco po każdej zmianie pola. */
export function SearchPanel({
  inputs,
  onChange,
  filter,
  suggestions,
  shown,
  total,
}: SearchPanelProps) {
  const set = (patch: Partial<SearchInputs>) => onChange({ ...inputs, ...patch });

  return (
    <section className="panel" aria-labelledby="find-title">
      <h2 id="find-title">Znajdź anioły</h2>
      <form className="form-grid" noValidate onSubmit={(event) => event.preventDefault()}>
        <label className="field">
          <span>Wysokość od (cm)</span>
          <input
            type="number"
            id="find-min"
            inputMode="numeric"
            step="any"
            value={inputs.min}
            onChange={(event) => set({ min: event.target.value })}
          />
        </label>
        <label className="field">
          <span>Wysokość do (cm)</span>
          <input
            type="number"
            id="find-max"
            inputMode="numeric"
            step="any"
            value={inputs.max}
            onChange={(event) => set({ max: event.target.value })}
          />
        </label>
        <div className="field">
          <span id="find-color-label">Kolor</span>
          <MultiSelectPicker
            testId="find-color"
            labelId="find-color-label"
            noun="kolor"
            empty="Dowolny"
            value={inputs.color}
            options={suggestions.color}
            onChange={(color) => set({ color })}
          />
        </div>
        <div className="field">
          <span id="find-material-label">Materiał</span>
          <MultiSelectPicker
            testId="find-material"
            labelId="find-material-label"
            noun="materiał"
            empty="Dowolny"
            value={inputs.material}
            options={suggestions.material}
            onChange={(material) => set({ material })}
          />
        </div>
        <div className="field">
          <span id="find-kind-label">Rodzaj</span>
          <MultiSelectPicker
            testId="find-kind"
            labelId="find-kind-label"
            noun="rodzaj"
            empty="Dowolny"
            value={inputs.kind}
            options={suggestions.kind}
            onChange={(kind) => set({ kind })}
          />
        </div>
        <div className="form-actions">
          <button
            type="button"
            className="btn"
            id="find-clear"
            onClick={() => onChange(emptySearchInputs())}
          >
            Wyczyść
          </button>
        </div>
      </form>
      <p className="tip">Zaznaczasz kilka wartości na liście? Wszystkie muszą pasować.</p>
      <p className="count" id="find-count" aria-live="polite">
        {countText(shown, total, filter)}
      </p>
    </section>
  );
}
