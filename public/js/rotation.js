// Turntable arithmetic. Pure functions, no DOM.

// Dragging less than this many pixels is a plain click.
export const DRAG_THRESHOLD = 6;

export const wrap = (index, count) => ((index % count) + count) % count;

// Dragging across the whole width is one full turn through all photos.
// Dragging left shows the next photo, dragging right the previous one.
export function indexFromDrag(startIndex, dx, width, count) {
  if (count < 2 || !(width > 0)) return startIndex;
  return wrap(startIndex + Math.round((-dx / width) * count), count);
}
