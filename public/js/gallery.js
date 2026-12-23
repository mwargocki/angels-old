import { imageUrl } from './api.js';
import { matches } from './filter.js';
import { countUp, playClass, reducedMotion, sparkleAround } from './fx.js';
import { state } from './state.js';
import { attachTurntable } from './turntable.js';
import { h, replaceChildren, swatch, wrap } from './util.js';

// Keeps the photos of recently touched angels in the browser cache so turning never flickers.
const preloaded = new Map();
export function preload(angel) {
  const key = `${angel.id}:${angel.images.map((image) => image.id).join(',')}`;
  if (preloaded.has(key)) return;
  preloaded.set(
    key,
    angel.images.map((image) => {
      const copy = new Image();
      copy.decoding = 'async';
      copy.src = imageUrl(angel.id, image.id);
      return copy;
    }),
  );
  if (preloaded.size > 8) preloaded.delete(preloaded.keys().next().value);
}

export function createGallery({ root, onOpen, onEdit, onDelete }) {
  const entries = new Map();

  const reveal = new IntersectionObserver(
    (items) => {
      let order = 0;
      for (const item of items) {
        if (!item.isIntersecting) continue;
        reveal.unobserve(item.target);
        const entry = entries.get(item.target.dataset.id);
        if (!entry) continue;
        item.target.style.transitionDelay = `${order * 90}ms`;
        order += 1;
        item.target.classList.add('in');
        countUp(entry.heightEl, entry.angel.height, { suffix: ' cm' });
        setTimeout(() => {
          item.target.style.transitionDelay = '';
        }, 1500);
      }
    },
    { rootMargin: '0px 0px -6% 0px', threshold: 0.06 },
  );

  function build(angel) {
    const img = h('img', { alt: '', decoding: 'async', loading: 'lazy' });
    img.draggable = false;
    const badge = h('span', { class: 'badge', 'aria-hidden': 'true' });
    const photo = h('div', { class: 'card-photo', role: 'button', tabIndex: 0 }, img, badge);
    const heightEl = h('dd', { class: 'fact-height' });
    const colorEl = h('dd', { class: 'fact-color' });
    const materialEl = h('dd', { class: 'fact-material' });
    const actions = h('div', { class: 'card-actions' });
    const inner = h(
      'div',
      { class: 'card-inner' },
      photo,
      h(
        'dl',
        { class: 'facts' },
        h('div', {}, h('dt', {}, 'Height'), heightEl),
        h('div', {}, h('dt', {}, 'Color'), colorEl),
        h('div', {}, h('dt', {}, 'Material'), materialEl),
      ),
      actions,
      h('span', { class: 'glare', 'aria-hidden': 'true' }),
    );
    const el = h('article', { class: 'card', dataset: { id: angel.id } }, inner);
    const entry = { angel, el, inner, img, badge, photo, heightEl, colorEl, materialEl, actions, hideTimer: 0 };

    attachTurntable(photo, {
      getCount: () => entry.angel.images.length,
      getIndex: () => entry.angel.viewIndex,
      setIndex: (index) => {
        entry.angel.viewIndex = index;
        paint(entry);
      },
      onInteract: () => preload(entry.angel),
    });
    photo.addEventListener('click', () => onOpen(entry.angel));
    photo.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onOpen(entry.angel);
      } else if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && entry.angel.images.length > 1) {
        event.preventDefault();
        preload(entry.angel);
        entry.angel.viewIndex = wrap(entry.angel.viewIndex + (event.key === 'ArrowRight' ? 1 : -1), entry.angel.images.length);
        paint(entry);
      }
    });
    photo.addEventListener('pointerenter', () => preload(entry.angel), { once: true });
    photo.addEventListener('focus', () => preload(entry.angel), { once: true });
    enableTilt(inner);
    return entry;
  }

  function enableTilt(inner) {
    let frame = 0;
    inner.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse' || reducedMotion()) return;
      const rect = inner.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        inner.style.setProperty('--ry', `${(x - 0.5) * 14}deg`);
        inner.style.setProperty('--rx', `${(0.5 - y) * 14}deg`);
        inner.classList.add('hover');
      });
    });
    inner.addEventListener('pointerleave', () => {
      cancelAnimationFrame(frame);
      inner.classList.remove('hover');
      inner.style.setProperty('--rx', '0deg');
      inner.style.setProperty('--ry', '0deg');
    });
  }

  function paint(entry) {
    const { angel } = entry;
    const count = angel.images.length;
    angel.viewIndex = wrap(angel.viewIndex ?? 0, count);
    const src = imageUrl(angel.id, angel.images[angel.viewIndex].id);
    if (entry.img.getAttribute('src') !== src) entry.img.src = src;
    entry.img.alt = `Angel figurine, view ${angel.viewIndex + 1} of ${count}`;
    entry.badge.hidden = count < 2;
    entry.badge.textContent = `⟲ ${angel.viewIndex + 1}/${count}`;
  }

  function paintFacts(entry) {
    const { angel } = entry;
    entry.heightEl.textContent = `${angel.height} cm`;
    replaceChildren(entry.colorEl, swatch(angel.color), angel.color);
    entry.materialEl.textContent = angel.material;
    entry.photo.setAttribute('aria-label', `Open angel photo: ${angel.height} cm, ${angel.color}, ${angel.material}`);
  }

  function paintActions(entry) {
    const { angel } = entry;
    const label = `${angel.height} cm ${angel.color} ${angel.material} angel`;
    replaceChildren(
      entry.actions,
      state.user
        ? [
            h('button', { type: 'button', class: 'btn btn-small', 'aria-label': `Edit ${label}`, onclick: () => onEdit(entry.angel) }, 'Edit'),
            h('button', { type: 'button', class: 'btn btn-small btn-danger', 'aria-label': `Delete ${label}`, onclick: () => onDelete(entry.angel) }, 'Delete'),
          ]
        : [],
    );
    entry.actions.hidden = !state.user;
  }

  function setVisible(entry, show, animate = true) {
    const { el } = entry;
    clearTimeout(entry.hideTimer);
    if (show) {
      if (el.hidden) {
        el.hidden = false;
        void el.offsetWidth;
      }
      el.classList.remove('is-filtered');
      return;
    }
    el.classList.add('is-filtered');
    if (!animate || reducedMotion()) el.hidden = true;
    else {
      entry.hideTimer = setTimeout(() => {
        el.hidden = true;
      }, 320);
    }
  }

  function mount(angel, index) {
    const entry = build(angel);
    entry.el.style.setProperty('--i', index);
    paint(entry);
    paintFacts(entry);
    paintActions(entry);
    entries.set(angel.id, entry);
    root.append(entry.el);
    return entry;
  }

  return {
    render(angels) {
      for (const entry of entries.values()) entry.el.remove();
      entries.clear();
      angels.forEach((angel, index) => {
        const entry = mount(angel, index);
        setVisible(entry, matches(angel, state.filter), false);
        reveal.observe(entry.el);
      });
    },

    // `animate`: the new card falls from the sky with a flash of sparkles.
    add(angel, { animate = false } = {}) {
      const entry = mount(angel, entries.size);
      const visible = matches(angel, state.filter);
      setVisible(entry, visible, false);
      if (!visible) return;
      if (!animate) {
        reveal.observe(entry.el);
        return;
      }
      entry.el.classList.add('in');
      countUp(entry.heightEl, angel.height, { suffix: ' cm', duration: 1400 });
      // Scroll first: once the fall animation starts, the card is displaced and would be measured in the wrong place.
      entry.el.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'center' });
      entry.el.classList.add('fx-fall');
      setTimeout(() => sparkleAround(entry.el, { count: 26 }), 750);
      setTimeout(() => entry.el.classList.remove('fx-fall'), 1500);
    },

    update(angel, { animate = false } = {}) {
      const entry = entries.get(angel.id);
      if (!entry) return;
      const previous = entry.angel.height;
      entry.angel = angel;
      paint(entry);
      paintFacts(entry);
      paintActions(entry);
      const visible = matches(angel, state.filter);
      setVisible(entry, visible);
      if (!animate || !visible) return;
      playClass(entry.el, 'fx-pulse', 1000);
      countUp(entry.heightEl, angel.height, { from: previous, suffix: ' cm', duration: 600 });
      sparkleAround(entry.el, { count: 14 });
    },

    remove(id, { animate = false } = {}) {
      const entry = entries.get(id);
      if (!entry) return;
      entries.delete(id);
      reveal.unobserve(entry.el);
      clearTimeout(entry.hideTimer);
      if (!animate || reducedMotion() || entry.el.hidden) {
        entry.el.remove();
        return;
      }
      entry.el.classList.add('fx-ascend');
      sparkleAround(entry.el, { count: 22 });
      setTimeout(() => entry.el.remove(), 800);
    },

    // Re-evaluates every card against state.filter and returns how many are shown.
    applyFilter() {
      let shown = 0;
      for (const entry of entries.values()) {
        const show = matches(entry.angel, state.filter);
        if (show) shown += 1;
        setVisible(entry, show);
      }
      return shown;
    },

    refreshActions() {
      for (const entry of entries.values()) paintActions(entry);
    },

    // Shows the photo the angel remembers (after the preview turned it).
    refreshPhoto(id) {
      const entry = entries.get(id);
      if (entry) paint(entry);
    },

    photoOf(id) {
      const entry = entries.get(id);
      return entry && !entry.el.hidden ? { photo: entry.photo, img: entry.img } : null;
    },

    visibleAngels() {
      return state.angels.filter((angel) => matches(angel, state.filter));
    },

    cardElement(id) {
      return entries.get(id)?.el ?? null;
    },
  };
}
