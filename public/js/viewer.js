import { imageUrl } from './api.js';
import { preload } from './gallery.js';
import { countUp, fly, playClass, reducedMotion } from './fx.js';
import { kindLabels } from './filter.js';
import { attachTurntable } from './turntable.js';
import { $, colorList, h, replaceChildren, sleep, wrap } from './util.js';

const AUTO_ROTATE_MS = 700;

export function createViewer(gallery) {
  const dialog = $('#viewer');
  const img = $('#v-img');
  const photoBox = $('#v-photo');
  const controls = $('#v-controls');
  const dots = $('#v-dots');
  const playButton = $('#v-play');
  const viewLabel = $('#v-view');
  const panel = $('#v-panel');
  const prevButton = $('#v-prev');
  const nextButton = $('#v-next');

  let angel = null;
  let isOpen = false;
  let flight = null;
  let autoTimer = 0;

  // ---- content ----

  function showPhoto() {
    const count = angel.images.length;
    angel.viewIndex = wrap(angel.viewIndex ?? 0, count);
    img.src = imageUrl(angel.id, angel.images[angel.viewIndex].id);
    img.alt = `Angel figurine, view ${angel.viewIndex + 1} of ${count}`;
    viewLabel.textContent = `View ${angel.viewIndex + 1} / ${count}`;
    [...dots.children].forEach((dot, index) => {
      if (index === angel.viewIndex) dot.setAttribute('aria-current', 'true');
      else dot.removeAttribute('aria-current');
    });
  }

  function fill({ swap = false } = {}) {
    const count = angel.images.length;
    controls.hidden = count < 2;
    replaceChildren(
      dots,
      angel.images.map((_, index) =>
        h('button', {
          type: 'button',
          class: 'dot',
          'aria-label': `Show photo ${index + 1}`,
          onclick: () => {
            stopAuto();
            setView(index);
          },
        }),
      ),
    );
    showPhoto();

    countUp($('#v-height'), angel.height, { suffix: ' cm' });
    replaceChildren($('#v-color'), colorList(angel.color));
    $('#v-material').textContent = angel.material;
    const kinds = kindLabels(angel.kinds);
    $('#v-kind').textContent = kinds.join(', ');
    $('#v-kind-row').hidden = kinds.length === 0;

    const list = gallery.visibleAngels();
    const position = Math.max(0, list.findIndex((candidate) => candidate.id === angel.id));
    $('#v-pos').textContent = `${position + 1} / ${list.length}`;
    prevButton.hidden = list.length < 2;
    nextButton.hidden = list.length < 2;

    if (swap) {
      playClass(panel, 'v-swap', 600);
      playClass(photoBox, 'v-swap', 600);
    }
  }

  // ---- turning and moving between angels ----

  function setView(index) {
    angel.viewIndex = index;
    showPhoto();
  }

  function turn(direction) {
    if (angel.images.length < 2) return;
    setView(wrap(angel.viewIndex + direction, angel.images.length));
  }

  function manualTurn(direction) {
    stopAuto();
    turn(direction);
  }

  function go(delta) {
    const list = gallery.visibleAngels();
    if (list.length < 2) return;
    const index = Math.max(0, list.findIndex((candidate) => candidate.id === angel.id));
    stopAuto();
    flight?.cancel();
    flight = null;
    img.style.opacity = '';
    angel = list[wrap(index + delta, list.length)];
    angel.viewIndex = 0;
    preload(angel);
    fill({ swap: true });
  }

  function turnOrGo(direction) {
    if (angel.images.length > 1) manualTurn(direction);
    else go(direction);
  }

  // ---- auto-rotate ----

  function startAuto() {
    if (angel.images.length < 2) return;
    preload(angel);
    autoTimer = setInterval(() => turn(1), AUTO_ROTATE_MS);
    playButton.textContent = '❚❚';
    playButton.setAttribute('aria-pressed', 'true');
    playButton.setAttribute('aria-label', 'Pause auto-rotate');
  }

  function stopAuto() {
    clearInterval(autoTimer);
    autoTimer = 0;
    playButton.textContent = '▶';
    playButton.setAttribute('aria-pressed', 'false');
    playButton.setAttribute('aria-label', 'Start auto-rotate');
  }

  // ---- opening and closing ----

  const inViewport = (rect) => rect.width > 0 && rect.bottom > 0 && rect.top < window.innerHeight;

  async function flyIn(from) {
    img.style.opacity = '0';
    await Promise.race([img.decode().catch(() => {}), sleep(350)]);
    if (!isOpen) return;
    const to = img.getBoundingClientRect();
    if (!to.width) {
      img.style.opacity = '';
      return;
    }
    const mine = fly(img.currentSrc || img.src, from, to, { parent: dialog });
    flight = mine;
    await mine.finished;
    if (flight === mine) {
      flight = null;
      img.style.opacity = '';
    }
  }

  function open(target) {
    if (isOpen) return;
    angel = target;
    angel.viewIndex = 0;
    preload(angel);
    const card = gallery.photoOf(angel.id);
    const from = card?.img.getBoundingClientRect();
    isOpen = true;
    fill();
    document.documentElement.classList.add('modal-open');
    dialog.showModal();
    if (from && inViewport(from) && !reducedMotion()) flyIn(from);
  }

  // Closing never waits for an animation: the dialog is gone immediately, and the
  // returning photo is a separate, self-cleaning copy.
  function close({ animate = true } = {}) {
    if (!isOpen) return;
    isOpen = false;
    stopAuto();
    flight?.cancel();
    flight = null;
    const from = img.getBoundingClientRect();
    img.style.opacity = '';
    const card = gallery.photoOf(angel.id);
    if (dialog.open) dialog.close();
    document.documentElement.classList.remove('modal-open');
    if (animate && card && !reducedMotion() && from.width) {
      const to = card.img.getBoundingClientRect();
      if (inViewport(to)) {
        card.photo.classList.add('is-landing');
        // The card shows the cover, so that is the picture that lands on it.
        fly(card.img.currentSrc || card.img.src, from, to, { duration: 420 }).finished.then(() => card.photo.classList.remove('is-landing'));
      }
    }
  }

  // ---- wiring ----

  attachTurntable(photoBox, {
    getCount: () => angel?.images.length ?? 0,
    getIndex: () => angel.viewIndex,
    setIndex: setView,
    onInteract: () => angel && preload(angel),
    onTurn: stopAuto,
  });

  $('#v-close').addEventListener('click', () => close());
  prevButton.addEventListener('click', () => go(-1));
  nextButton.addEventListener('click', () => go(1));
  $('#v-ccw').addEventListener('click', () => manualTurn(-1));
  $('#v-cw').addEventListener('click', () => manualTurn(1));
  playButton.addEventListener('click', () => (autoTimer ? stopAuto() : startAuto()));

  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener('close', () => close({ animate: false }));
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog || event.target.id === 'v-layout') close();
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowLeft') {
      if (event.shiftKey) go(-1);
      else turnOrGo(-1);
    } else if (event.key === 'ArrowRight') {
      if (event.shiftKey) go(1);
      else turnOrGo(1);
    } else if (event.key === 'PageUp') go(-1);
    else if (event.key === 'PageDown') go(1);
    else return;
    event.preventDefault();
  });

  return { open, close, isOpen: () => isOpen };
}
