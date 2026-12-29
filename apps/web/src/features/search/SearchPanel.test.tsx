import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { matches } from './filter';
import { SearchPanel } from './SearchPanel';
import { emptySearchInputs, toFilter } from './searchInputs';

const ANGELS = [
  { height: 180, color: 'gold', material: 'bronze', kind: '' },
  { height: 170, color: 'green', material: 'wood', kind: '' },
  { height: 60, color: 'pink', material: 'plaster', kind: '' },
];

function Harness() {
  const [inputs, setInputs] = useState(emptySearchInputs);
  const filter = toFilter(inputs);
  const shown = ANGELS.filter((angel) => matches(angel, filter)).length;
  return (
    <SearchPanel
      inputs={inputs}
      onChange={setInputs}
      filter={filter}
      suggestions={{ color: ['gold'], material: ['wood'], kind: [] }}
      shown={shown}
      total={ANGELS.length}
    />
  );
}

describe('SearchPanel', () => {
  it('pokazuje licznik i przelicza go po każdej zmianie pola', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(screen.getByText('Wyświetlono 3 z 3')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Wysokość od (cm)'), '100');
    expect(screen.getByText('Wyświetlono 2 z 3')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Wysokość do (cm)'), '175');
    expect(screen.getByText('Wyświetlono 1 z 3')).toBeInTheDocument();
  });

  it('mówi, gdy "od" jest większe niż "do"', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(screen.getByLabelText('Wysokość od (cm)'), '180');
    await user.type(screen.getByLabelText('Wysokość do (cm)'), '170');
    expect(screen.getByText(/Wyświetlono 0 z 3 — .*większe niż/)).toBeInTheDocument();
  });

  it('"Wyczyść" przywraca puste pola i pełny wynik', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(screen.getByLabelText('Wysokość od (cm)'), '100');
    await user.click(screen.getByRole('button', { name: 'Wyczyść' }));
    expect(screen.getByLabelText('Wysokość od (cm)')).toHaveValue(null);
    expect(screen.getByText('Wyświetlono 3 z 3')).toBeInTheDocument();
  });
});
