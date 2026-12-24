// Small DOM helpers. All user-provided text goes in as text nodes, never as HTML.

import { splitList } from './filter.js';

const ATTRIBUTE_KEYS = new Set(['role', 'list', 'for']);

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key.includes('-') || ATTRIBUTE_KEYS.has(key)) el.setAttribute(key, value === true ? '' : value);
    else el[key] = value;
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

export const $ = (selector, root = document) => root.querySelector(selector);

export function replaceChildren(el, ...children) {
  el.replaceChildren();
  append(el, children);
}

export const wrap = (index, count) => ((index % count) + count) % count;

// A colour swatch is shown only for values the browser accepts as a plain CSS colour.
export function isCssColor(value) {
  if (typeof value !== 'string') return false;
  const text = value.trim();
  if (!text || /^(inherit|initial|unset|revert|revert-layer|currentcolor)$/i.test(text)) return false;
  if (/[;{}]|var\(|env\(|attr\(|url\(/i.test(text)) return false;
  return typeof CSS !== 'undefined' && CSS.supports('color', text);
}

export function swatch(color) {
  if (!isCssColor(color)) return null;
  const el = h('span', { class: 'swatch', 'aria-hidden': 'true' });
  el.style.background = color.trim();
  return el;
}

// One swatch plus name per color of "red, gold". Plain text if nothing can be split off.
export function colorList(color) {
  const items = splitList(color);
  if (!items.length) return document.createTextNode(String(color ?? ''));
  return h('span', { class: 'colors' }, items.map((item) => h('span', { class: 'color-item' }, swatch(item), item)));
}

export function initDropdowns() {
  const all = [...document.querySelectorAll('.dropdown')];
  for (const dropdown of all) {
    dropdown.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !dropdown.open) return;
      // closes the list only, not the window around it
      event.preventDefault();
      event.stopPropagation();
      dropdown.open = false;
      dropdown.querySelector('summary').focus();
    });
  }
  document.addEventListener('click', (event) => {
    for (const dropdown of all) if (dropdown.open && !dropdown.contains(event.target)) dropdown.open = false;
  });
}

export function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// The browser words its own validation bubbles in its own language. These replace them.
function validationText(el) {
  const v = el.validity;
  if (v.valueMissing) return el.type === 'file' ? 'Wybierz plik.' : 'Uzupełnij to pole.';
  if (v.rangeUnderflow) return `Wartość musi wynosić co najmniej ${el.min}.`;
  if (v.stepMismatch || v.badInput) return 'Wpisz poprawną liczbę całkowitą.';
  return 'Wpisz poprawną wartość.';
}

export function localizeValidation() {
  // 'invalid' does not bubble, so it is caught on the way down.
  document.addEventListener('invalid', (event) => event.target.setCustomValidity?.(validationText(event.target)), true);
  const clear = (event) => event.target.setCustomValidity?.('');
  document.addEventListener('input', clear, true);
  document.addEventListener('change', clear, true);
  document.addEventListener('reset', (event) => setTimeout(() => {
    for (const control of event.target.elements) control.setCustomValidity?.('');
  }), true);
}

// "No file chosen" in the visitor's words instead of the browser's.
export function showFileNames(input, label) {
  const update = () => {
    const files = [...input.files];
    label.textContent = !files.length ? 'Nie wybrano plików' : files.length === 1 ? files[0].name : `Wybrano plików: ${files.length}`;
  };
  input.addEventListener('change', update);
  input.form?.addEventListener('reset', () => setTimeout(update));
}
