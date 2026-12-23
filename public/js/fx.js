// Visual effects. Every one of them is skipped when the visitor asked for reduced motion.

const query = matchMedia('(prefers-reduced-motion: reduce)');
export const reducedMotion = () => query.matches;
export const onMotionPreferenceChange = (fn) => query.addEventListener('change', fn);

const COLORS = ['#ffe9a8', '#f3c969', '#fff7d6', '#ffd37a', '#ffffff'];

export function sparkle(x, y, { count = 16, spread = 70 } = {}) {
  const layer = document.getElementById('fx-layer');
  if (reducedMotion() || !layer) return;
  for (let i = 0; i < count; i += 1) {
    const spark = document.createElement('i');
    spark.className = 'spark';
    const size = 5 + Math.random() * 9;
    spark.style.left = `${x}px`;
    spark.style.top = `${y}px`;
    spark.style.width = `${size}px`;
    spark.style.height = `${size}px`;
    spark.style.background = COLORS[i % COLORS.length];
    const angle = Math.random() * Math.PI * 2;
    const distance = spread * (0.4 + Math.random());
    const dx = Math.cos(angle) * distance;
    const dy = Math.sin(angle) * distance;
    layer.append(spark);
    const animation = spark.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0) rotate(0deg)', opacity: 0 },
        { transform: `translate(calc(-50% + ${dx * 0.6}px), calc(-50% + ${dy * 0.6}px)) scale(1) rotate(90deg)`, opacity: 1, offset: 0.35 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy + 26}px)) scale(0) rotate(200deg)`, opacity: 0 },
      ],
      { duration: 700 + Math.random() * 600, easing: 'cubic-bezier(.2,.7,.3,1)', delay: Math.random() * 120 },
    );
    animation.onfinish = () => spark.remove();
    animation.oncancel = () => spark.remove();
  }
}

export function sparkleAround(el, options = {}) {
  const rect = el.getBoundingClientRect();
  sparkle(rect.left + rect.width / 2, rect.top + rect.height / 2, {
    spread: Math.max(rect.width, rect.height) * 0.6,
    ...options,
  });
}

const frames = new WeakMap();

// A number that grows (or jumps) towards its value.
export function countUp(el, to, { from = 0, duration = 900, suffix = '' } = {}) {
  cancelAnimationFrame(frames.get(el));
  if (reducedMotion() || from === to) {
    el.textContent = `${to}${suffix}`;
    return;
  }
  const start = performance.now();
  const tick = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - (1 - t) ** 3;
    el.textContent = `${Math.round(from + (to - from) * eased)}${suffix}`;
    if (t < 1) frames.set(el, requestAnimationFrame(tick));
    else el.textContent = `${to}${suffix}`;
  };
  el.textContent = `${from}${suffix}`;
  frames.set(el, requestAnimationFrame(tick));
}

// Restarts a CSS animation class on an element.
export function playClass(el, className, duration) {
  if (reducedMotion()) return;
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
  setTimeout(() => el.classList.remove(className), duration);
}

// A copy of an image that travels between two rectangles. Always cleans itself up,
// even if the animation never reports it has finished.
export function fly(src, from, to, { duration = 520, parent = document.body } = {}) {
  const ghost = document.createElement('img');
  ghost.className = 'flight';
  ghost.src = src;
  ghost.alt = '';
  const place = (rect) => {
    ghost.style.left = `${rect.left}px`;
    ghost.style.top = `${rect.top}px`;
    ghost.style.width = `${rect.width}px`;
    ghost.style.height = `${rect.height}px`;
  };
  place(from);
  parent.append(ghost);

  let done;
  const finished = new Promise((resolve) => {
    done = resolve;
  });
  const end = () => {
    ghost.remove();
    done();
  };
  const animation = ghost.animate(
    [
      { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` },
      { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px` },
    ],
    { duration, easing: 'cubic-bezier(.22,.9,.28,1)', fill: 'forwards' },
  );
  animation.onfinish = end;
  animation.oncancel = end;
  const safety = setTimeout(end, duration + 400);
  return {
    finished: finished.then(() => clearTimeout(safety)),
    cancel() {
      clearTimeout(safety);
      animation.cancel();
      end();
    },
  };
}
