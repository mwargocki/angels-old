// Efekty wizualne działające na DOM poza Reactem. Każdy jest pomijany przy prośbie o ograniczenie ruchu.
import { reducedMotion } from '../../shared/lib/motion';

const COLORS = ['#ffe9a8', '#f3c969', '#fff7d6', '#ffd37a', '#ffffff'];

/** Id warstwy, do której trafiają iskry (renderuje ją `FxLayer`). */
export const FX_LAYER_ID = 'fx-layer';

interface SparkleOptions {
  count?: number;
  spread?: number;
}

export function sparkle(x: number, y: number, { count = 16, spread = 70 }: SparkleOptions = {}) {
  const layer = document.getElementById(FX_LAYER_ID);
  if (reducedMotion() || !layer) return;
  for (let i = 0; i < count; i += 1) {
    const spark = document.createElement('i');
    spark.className = 'spark';
    const size = 5 + Math.random() * 9;
    spark.style.left = `${x}px`;
    spark.style.top = `${y}px`;
    spark.style.width = `${size}px`;
    spark.style.height = `${size}px`;
    spark.style.background = COLORS[i % COLORS.length]!;
    const angle = Math.random() * Math.PI * 2;
    const distance = spread * (0.4 + Math.random());
    const dx = Math.cos(angle) * distance;
    const dy = Math.sin(angle) * distance;
    layer.append(spark);
    const animation = spark.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0) rotate(0deg)', opacity: 0 },
        {
          transform: `translate(calc(-50% + ${dx * 0.6}px), calc(-50% + ${dy * 0.6}px)) scale(1) rotate(90deg)`,
          opacity: 1,
          offset: 0.35,
        },
        {
          transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy + 26}px)) scale(0) rotate(200deg)`,
          opacity: 0,
        },
      ],
      {
        duration: 700 + Math.random() * 600,
        easing: 'cubic-bezier(.2,.7,.3,1)',
        delay: Math.random() * 120,
      },
    );
    animation.onfinish = () => spark.remove();
    animation.oncancel = () => spark.remove();
  }
}

export function sparkleAround(el: Element, options: SparkleOptions = {}) {
  const rect = el.getBoundingClientRect();
  sparkle(rect.left + rect.width / 2, rect.top + rect.height / 2, {
    spread: Math.max(rect.width, rect.height) * 0.6,
    ...options,
  });
}

interface Flight {
  finished: Promise<void>;
  cancel(): void;
}

/**
 * Kopia obrazka przelatująca między dwoma prostokątami. Zawsze sama po sobie sprząta,
 * nawet jeśli animacja nigdy nie zgłosi końca.
 */
export function fly(
  src: string,
  from: DOMRect,
  to: DOMRect,
  { duration = 520, parent = document.body }: { duration?: number; parent?: Element } = {},
): Flight {
  const ghost = document.createElement('img');
  ghost.className = 'flight';
  ghost.src = src;
  ghost.alt = '';
  ghost.style.left = `${from.left}px`;
  ghost.style.top = `${from.top}px`;
  ghost.style.width = `${from.width}px`;
  ghost.style.height = `${from.height}px`;
  parent.append(ghost);

  let done!: () => void;
  const finished = new Promise<void>((resolve) => {
    done = resolve;
  });
  const end = () => {
    ghost.remove();
    done();
  };
  const animation = ghost.animate(
    [
      {
        left: `${from.left}px`,
        top: `${from.top}px`,
        width: `${from.width}px`,
        height: `${from.height}px`,
      },
      {
        left: `${to.left}px`,
        top: `${to.top}px`,
        width: `${to.width}px`,
        height: `${to.height}px`,
      },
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
