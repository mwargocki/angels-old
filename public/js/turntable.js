import { DRAG_THRESHOLD, indexFromDrag } from './rotation.js';

// Makes `el` a turntable: dragging sideways turns through the photos.
// A drag that ends in a click swallows that click, so it never opens the preview.
//   getCount() / getIndex()  describe the angel
//   setIndex(index)          shows a photo (called while dragging)
//   onInteract()             first touch: used to preload the other photos
//   onTurn()                 the visitor turned it by hand: used to stop auto-rotate
export function attachTurntable(el, { getCount, getIndex, setIndex, onInteract, onTurn }) {
  let drag = null;
  let dragged = false;

  el.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    dragged = false;
    onInteract?.();
    drag = {
      id: event.pointerId,
      x: event.clientX,
      start: getIndex(),
      width: el.getBoundingClientRect().width,
      active: false,
    };
  });

  el.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    if (!drag.active) {
      if (Math.abs(dx) < DRAG_THRESHOLD) return;
      drag.active = true;
      dragged = true;
      el.classList.add('is-dragging');
      try {
        el.setPointerCapture(event.pointerId);
      } catch {
        // pointer already gone: the drag simply ends
      }
    }
    const count = getCount();
    if (count < 2) return;
    const next = indexFromDrag(drag.start, dx, drag.width, count);
    if (next !== getIndex()) {
      onTurn?.();
      setIndex(next);
    }
  });

  const finish = (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    drag = null;
    el.classList.remove('is-dragging');
  };
  el.addEventListener('pointerup', finish);
  el.addEventListener('pointercancel', finish);

  // Registered before any click handler of the owner, in the capture phase.
  el.addEventListener(
    'click',
    (event) => {
      if (!dragged) return;
      dragged = false;
      event.stopImmediatePropagation();
      event.preventDefault();
    },
    true,
  );
}
