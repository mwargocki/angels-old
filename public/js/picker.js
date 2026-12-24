import { normalize, splitList } from './filter.js';
import { h, replaceChildren, swatch } from './util.js';

// A dropdown for a comma separated field such as the colors. It lists the values that
// already exist as ticks, and has a box at the top: typing narrows the list, and a name
// that is not on it can be added (Enter, or the "Add" row).
//
// The original <input> stays in the page as the single source of truth (hidden from view
// but still validated): its value is "red, gold". The picker writes to it and fires an
// 'input' event, and it follows when other code changes the value and fires 'input'.
export function createPicker(input, { labelId, empty, noun = 'value' }) {
  let options = [];
  let selected = splitList(input.value);
  let internal = false;

  input.classList.add('picker-value');
  input.tabIndex = -1;
  input.setAttribute('aria-hidden', 'true');
  input.removeAttribute('list');

  const valueText = h('span', { class: 'dd-value' });
  const summary = h('summary', { 'aria-labelledby': labelId }, valueText);
  const filter = h('input', {
    type: 'text',
    class: 'picker-filter',
    placeholder: 'Wpisz, aby filtrować lub dodać',
    autocomplete: 'off',
    'aria-label': `Filtruj lub dodaj (${noun})`,
  });
  const list = h('div', { class: 'picker-options', role: 'group', 'aria-label': `Wybierz (${noun})` });
  const details = h('details', { class: 'dropdown picker' }, summary, h('div', { class: 'menu' }, filter, list));
  input.after(details);

  const isSelected = (value) => selected.some((item) => normalize(item) === normalize(value));

  function commit() {
    internal = true;
    input.value = selected.join(', ');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    internal = false;
    valueText.textContent = selected.length ? selected.join(', ') : empty;
  }

  function toggle(value, on) {
    selected = selected.filter((item) => normalize(item) !== normalize(value));
    if (on) selected.push(value);
    commit();
  }

  function addTyped() {
    const typed = filter.value.trim();
    if (!typed) return;
    const known = [...options, ...selected].find((item) => normalize(item) === normalize(typed));
    toggle(known ?? typed, true);
    filter.value = '';
    render(); // a new row may have appeared
  }

  function render() {
    valueText.textContent = selected.length ? selected.join(', ') : empty;
    const typed = filter.value.trim();
    const query = normalize(typed);
    const all = [];
    for (const value of [...options, ...selected]) {
      if (!all.some((item) => normalize(item) === normalize(value))) all.push(value);
    }
    all.sort((a, b) => a.localeCompare(b));
    const rows = all
      .filter((value) => !query || normalize(value).includes(query))
      .map((value) => {
        const box = h('input', { type: 'checkbox' });
        box.checked = isSelected(value);
        // Ticking only updates the value: rebuilding the rows here would drop the keyboard focus.
        box.addEventListener('change', () => toggle(value, box.checked));
        return h('label', { class: 'check' }, box, swatch(value), h('span', {}, value));
      });
    if (!all.length && !typed) rows.push(h('p', { class: 'picker-empty' }, 'Na razie nic. Wpisz nazwę i naciśnij Enter.'));
    if (typed && !all.some((value) => normalize(value) === query)) {
      rows.push(h('button', { type: 'button', class: 'picker-add', onclick: addTyped }, `Dodaj „${typed}”`));
    }
    replaceChildren(list, rows);
  }

  filter.addEventListener('input', render);
  filter.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    // Enter adds the typed name; it must not submit the form around it.
    event.preventDefault();
    addTyped();
  });
  details.addEventListener('toggle', () => {
    if (details.open) filter.focus();
    else {
      filter.value = '';
      render();
    }
  });

  // Other code changed the value (editing a figure, clearing the search).
  input.addEventListener('input', () => {
    if (internal) return;
    selected = splitList(input.value);
    render();
  });
  input.form?.addEventListener('reset', () => {
    setTimeout(() => {
      selected = splitList(input.value);
      filter.value = '';
      render();
    });
  });
  // A required field that is empty: show the list instead of a bubble on an invisible box.
  input.addEventListener('invalid', () => {
    details.open = true;
  });

  render();
  return {
    setOptions(values) {
      options = values;
      render();
    },
  };
}
