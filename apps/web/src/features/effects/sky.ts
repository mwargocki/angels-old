// Żywe tło: migoczące gwiazdy dryfujące za kursorem, spadające pióra, od czasu do czasu spadająca
// gwiazda i miękka poświata podążająca za myszą. Przy prośbie o ograniczenie ruchu wszystko staje,
// a płótno jest ukryte.
import { onMotionPreferenceChange, reducedMotion } from '../../shared/lib/motion';

interface Star {
  x: number;
  y: number;
  r: number;
  depth: number;
  phase: number;
  speed: number;
}

interface Feather {
  x: number;
  y: number;
  size: number;
  angle: number;
  spin: number;
  fall: number;
  sway: number;
  phase: number;
  alpha: number;
}

interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);

/** Uruchamia tło na płótnie. Zwraca funkcję, która wszystko zatrzymuje i sprząta. */
export function startSky(canvas: HTMLCanvasElement, glow: HTMLElement): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  let width = 0;
  let height = 0;
  let ratio = 1;
  let stars: Star[] = [];
  let feathers: Feather[] = [];
  let shooting: Shot | null = null;
  let nextShot = 0;
  let pointer = { x: 0, y: 0 };
  const parallax = { x: 0, y: 0 };
  let frame = 0;
  let running = false;

  function newFeather(anywhere: boolean): Feather {
    return {
      x: Math.random() * width,
      y: anywhere ? Math.random() * height : -40,
      size: rand(10, 22),
      angle: Math.random() * Math.PI * 2,
      spin: rand(-0.012, 0.012),
      fall: rand(0.25, 0.7),
      sway: rand(0.6, 1.6),
      phase: Math.random() * Math.PI * 2,
      alpha: rand(0.25, 0.6),
    };
  }

  function resize() {
    ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * ratio);
    canvas.height = Math.floor(height * ratio);
    const count = Math.min(260, Math.floor((width * height) / 7000));
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: rand(0.4, 1.6),
      depth: rand(0.2, 1),
      phase: Math.random() * Math.PI * 2,
      speed: rand(0.6, 2.2),
    }));
    feathers = Array.from({ length: width < 600 ? 7 : 14 }, () => newFeather(true));
  }

  function drawFeather(f: Feather) {
    if (!ctx) return;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.angle);
    ctx.globalAlpha = f.alpha;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(0, -f.size);
    ctx.bezierCurveTo(f.size * 0.7, -f.size * 0.4, f.size * 0.6, f.size * 0.6, 0, f.size);
    ctx.bezierCurveTo(-f.size * 0.6, f.size * 0.6, -f.size * 0.7, -f.size * 0.4, 0, -f.size);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,190,255,.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -f.size);
    ctx.lineTo(0, f.size * 1.2);
    ctx.stroke();
    ctx.restore();
  }

  function draw(time: number) {
    if (!ctx) return;
    frame = requestAnimationFrame(draw);
    parallax.x += (pointer.x - parallax.x) * 0.04;
    parallax.y += (pointer.y - parallax.y) * 0.04;

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);

    for (const s of stars) {
      const twinkle = 0.45 + 0.55 * Math.sin(time * 0.001 * s.speed + s.phase);
      const x = (((s.x - parallax.x * 18 * s.depth) % width) + width) % width;
      const y = (((s.y - parallax.y * 18 * s.depth) % height) + height) % height;
      ctx.globalAlpha = 0.25 + twinkle * 0.75;
      ctx.fillStyle = s.r > 1.2 ? '#fff0c4' : '#dfe6ff';
      ctx.beginPath();
      ctx.arc(x, y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const f of feathers) {
      f.y += f.fall;
      f.x += Math.sin(time * 0.0008 * f.sway + f.phase) * 0.5;
      f.angle += f.spin;
      if (f.y > height + 40) Object.assign(f, newFeather(false));
      drawFeather(f);
    }

    if (!shooting && time > nextShot) {
      shooting = {
        x: rand(width * 0.2, width),
        y: rand(0, height * 0.4),
        vx: rand(-9, -6),
        vy: rand(3, 5),
        life: 0,
      };
      nextShot = time + rand(6000, 14000);
    }
    if (shooting) {
      shooting.x += shooting.vx;
      shooting.y += shooting.vy;
      shooting.life += 1;
      const fade = Math.max(0, 1 - shooting.life / 50);
      const gradient = ctx.createLinearGradient(
        shooting.x,
        shooting.y,
        shooting.x - shooting.vx * 9,
        shooting.y - shooting.vy * 9,
      );
      gradient.addColorStop(0, `rgba(255,255,255,${fade})`);
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = 1;
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(shooting.x, shooting.y);
      ctx.lineTo(shooting.x - shooting.vx * 9, shooting.y - shooting.vy * 9);
      ctx.stroke();
      if (fade <= 0) shooting = null;
    }
    ctx.globalAlpha = 1;
  }

  function onPointerMove(event: PointerEvent) {
    pointer = { x: event.clientX / width - 0.5, y: event.clientY / height - 0.5 };
    if (event.pointerType === 'mouse') {
      glow.style.transform = `translate(${event.clientX}px, ${event.clientY}px) translate(-50%, -50%)`;
      glow.classList.add('on');
    }
  }

  function start() {
    if (running || reducedMotion()) return;
    running = true;
    canvas.hidden = false;
    resize();
    nextShot = performance.now() + 3000;
    frame = requestAnimationFrame(draw);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(frame);
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    canvas.hidden = true;
    glow.classList.remove('on');
  }

  const onResize = () => {
    if (running) resize();
  };
  const onVisibility = () => {
    if (document.hidden) {
      running = false;
      cancelAnimationFrame(frame);
    } else {
      start();
    }
  };

  window.addEventListener('resize', onResize);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  const offMotion = onMotionPreferenceChange(() => (reducedMotion() ? stop() : start()));
  if (reducedMotion()) stop();
  else start();

  return () => {
    window.removeEventListener('resize', onResize);
    window.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('visibilitychange', onVisibility);
    offMotion();
    stop();
  };
}
