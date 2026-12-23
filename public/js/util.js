// Small DOM helpers. All user-provided text goes in as text nodes, never as HTML.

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

export function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
