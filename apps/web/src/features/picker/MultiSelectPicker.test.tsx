import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { MultiSelectPicker } from './MultiSelectPicker';

/** Kontrolowana obudowa, tak jak używa tego formularz (wartość trzyma rodzic). */
function Harness({ initial = '', options = ['blue', 'gold', 'green'] }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <span id="label">Kolor</span>
      <MultiSelectPicker
        value={value}
        onChange={setValue}
        options={options}
        labelId="label"
        empty="Brak"
        noun="kolor"
      />
      <output data-testid="value">{value}</output>
    </>
  );
}

const value = () => screen.getByTestId('value').textContent;

describe('MultiSelectPicker', () => {
  it('pokazuje "Brak", gdy nic nie zaznaczono, a zaznaczone wartości po przecinku', () => {
    const { unmount } = render(<Harness />);
    expect(screen.getByText('Brak', { selector: 'summary span' })).toBeInTheDocument();
    unmount();
    render(<Harness initial="red, gold" />);
    expect(screen.getByText('red, gold', { selector: 'summary span' })).toBeInTheDocument();
  });

  it('zaznaczanie pól zapisuje wartość w kolejności zaznaczania', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('checkbox', { name: /gold/ }));
    await user.click(screen.getByRole('checkbox', { name: /blue/ }));
    expect(value()).toBe('gold, blue');
    await user.click(screen.getByRole('checkbox', { name: /gold/ }));
    expect(value()).toBe('blue');
  });

  it('pole filtra zawęża listę, a Enter dodaje własną nazwę bez duplikatów', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const filter = screen.getByPlaceholderText('Filtruj lub dodaj');

    await user.type(filter, 'gr');
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);

    await user.clear(filter);
    await user.type(filter, 'indigo{Enter}');
    expect(value()).toBe('indigo');
    expect(filter).toHaveValue('');

    // ta sama nazwa wielkimi literami nie dodaje się drugi raz
    await user.type(filter, 'INDIGO{Enter}');
    expect(value()).toBe('indigo');
    // własna nazwa trafia na listę jako zaznaczone pole
    expect(screen.getByRole('checkbox', { name: /indigo/ })).toBeChecked();
  });

  it('oferuje wiersz "Dodaj" tylko dla nazwy, której nie ma na liście', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const filter = screen.getByPlaceholderText('Filtruj lub dodaj');
    await user.type(filter, 'gold');
    expect(screen.queryByRole('button', { name: /^Dodaj/ })).not.toBeInTheDocument();
    await user.clear(filter);
    await user.type(filter, 'teal');
    await user.click(screen.getByRole('button', { name: 'Dodaj „teal”' }));
    expect(value()).toBe('teal');
  });

  it('bez żadnych wartości mówi, że na razie nic nie ma', () => {
    render(<Harness options={[]} />);
    expect(screen.getByText('Na razie nic. Wpisz nazwę i naciśnij Enter.')).toBeInTheDocument();
  });

  it('nie dzieli koloru z przecinkami w nawiasach', () => {
    render(<Harness initial="red, rgb(10, 20, 30)" options={[]} />);
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
    expect(screen.getByRole('checkbox', { name: /rgb\(10, 20, 30\)/ })).toBeChecked();
  });
});
