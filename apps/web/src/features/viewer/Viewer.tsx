import type { Angel } from '../../shared/contract';
import type { KeyboardEvent, MouseEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import { imageUrl } from '../../shared/api/endpoints';
import { cx } from '../../shared/lib/cx';
import { reducedMotion } from '../../shared/lib/motion';
import { preload } from '../../shared/lib/preload';
import { useCountUp } from '../../shared/lib/useCountUp';
import { ColorList } from '../../shared/ui/ColorSwatch';
import { Modal } from '../../shared/ui/Modal';
import { fly } from '../effects/fx';
import type { CardRegistry } from '../gallery/types';
import { wrap } from './rotation';
import { useTurntable } from './useTurntable';
import styles from './Viewer.module.css';

const AUTO_ROTATE_MS = 700;
const SWAP_MS = 600;
const DECODE_TIMEOUT_MS = 350;

/** Prośba o otwarcie podglądu. `token` odróżnia kolejne otwarcia tej samej figurki. */
export interface ViewerRequest {
  token: number;
  angelId: string;
  /** Prostokąt okładki na karcie, z którego startuje lot zdjęcia. */
  from: DOMRect | null;
}

interface ViewerProps {
  request: ViewerRequest | null;
  /** Wszystkie figurki (skąd bierzemy oglądaną). */
  angels: Angel[];
  /** Figurki spełniające filtr: tylko między nimi można się przełączać. */
  visibleAngels: Angel[];
  registry: CardRegistry;
  onClose: () => void;
  /** Zdjęcie wraca na kartę: karta na czas lotu ukrywa swoje. */
  onLanding: (angelId: string | null) => void;
}

/** Każde otwarcie to osobna sesja z własnym stanem, więc podgląd zawsze zaczyna od okładki. */
export function Viewer({ request, ...rest }: ViewerProps) {
  return request ? <ViewerSession key={request.token} request={request} {...rest} /> : null;
}

const inViewport = (rect: DOMRect) => rect.width > 0 && rect.bottom > 0 && rect.top < innerHeight;

function ViewerSession({
  request,
  angels,
  visibleAngels,
  registry,
  onClose,
  onLanding,
}: ViewerProps & { request: ViewerRequest }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const flightLayerRef = useRef<HTMLDivElement>(null);
  const flight = useRef<{ cancel(): void } | null>(null);
  const closed = useRef(false);

  const [angelId, setAngelId] = useState(request.angelId);
  const [viewIndex, setViewIndex] = useState(0);
  const [auto, setAuto] = useState(false);
  const [swap, setSwap] = useState(false);
  const [dragging, setDragging] = useState(false);
  // Zdjęcie leci z karty do podglądu. Do końca lotu prawdziwe jest przezroczyste.
  const [flying, setFlying] = useState(
    () => request.from !== null && inViewport(request.from) && !reducedMotion(),
  );

  const angel = angels.find((candidate) => candidate.id === angelId) ?? null;
  const count = angel?.images.length ?? 0;
  const index = count ? wrap(viewIndex, count) : 0;
  const position = Math.max(
    0,
    visibleAngels.findIndex((candidate) => candidate.id === angelId),
  );
  const canNavigate = visibleAngels.length > 1;

  // ---- otwieranie i zamykanie ----

  // Zamknięcie nigdy nie czeka na animację: okno znika od razu, a wracające zdjęcie to osobna,
  // samosprzątająca się kopia.
  function close(animate = true) {
    if (closed.current) return;
    closed.current = true;
    flight.current?.cancel();
    flight.current = null;
    const from = imgRef.current?.getBoundingClientRect();
    const card = angel ? registry.get(angel.id) : undefined;
    dialogRef.current?.close();
    onClose();
    if (animate && angel && card && from?.width && !reducedMotion()) {
      const to = card.img.getBoundingClientRect();
      if (inViewport(to)) {
        onLanding(angel.id);
        // Karta pokazuje okładkę, więc to ona ląduje na karcie.
        fly(card.img.currentSrc || card.img.src, from, to, { duration: 420 }).finished.then(() =>
          onLanding(null),
        );
      }
    }
  }

  useEffect(() => {
    if (angel) preload(angel);
    document.documentElement.classList.add('modal-open');
    return () => document.documentElement.classList.remove('modal-open');
    // tylko przy otwarciu
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Figurka zniknęła spod podglądu (np. została usunięta): zamykamy.
  useEffect(() => {
    if (!angel) close(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [angel]);

  // Lot zdjęcia z karty. Czekamy na zdekodowanie obrazu, ale nie dłużej niż chwilę.
  useEffect(() => {
    const from = request.from;
    const img = imgRef.current;
    if (!flying || !from || !img) return;
    let cancelled = false;
    void (async () => {
      await Promise.race([
        img.decode().catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, DECODE_TIMEOUT_MS)),
      ]);
      if (cancelled) return;
      const to = img.getBoundingClientRect();
      if (!to.width) {
        setFlying(false);
        return;
      }
      const mine = fly(img.currentSrc || img.src, from, to, {
        parent: flightLayerRef.current ?? dialogRef.current ?? document.body,
      });
      flight.current = mine;
      await mine.finished;
      if (flight.current === mine) {
        flight.current = null;
        setFlying(false);
      }
    })();
    return () => {
      cancelled = true;
      flight.current?.cancel();
      flight.current = null;
    };
    // lot jest jednorazowy, dla okładki z chwili otwarcia
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- obracanie i przechodzenie między figurkami ----

  useEffect(() => {
    if (!auto || count < 2) return;
    const timer = setInterval(() => setViewIndex((i) => wrap(i + 1, count)), AUTO_ROTATE_MS);
    return () => clearInterval(timer);
  }, [auto, count]);

  useEffect(() => {
    if (!swap) return;
    const timer = setTimeout(() => setSwap(false), SWAP_MS);
    return () => clearTimeout(timer);
  }, [swap]);

  function manualTurn(direction: number) {
    setAuto(false);
    if (count > 1) setViewIndex(wrap(index + direction, count));
  }

  function go(delta: number) {
    if (!canNavigate) return;
    const next = visibleAngels[wrap(position + delta, visibleAngels.length)];
    if (!next) return;
    setAuto(false);
    flight.current?.cancel();
    flight.current = null;
    setFlying(false);
    setAngelId(next.id);
    setViewIndex(0);
    setSwap(true);
    preload(next);
  }

  function turnOrGo(direction: number) {
    if (count > 1) manualTurn(direction);
    else go(direction);
  }

  function toggleAuto() {
    if (auto) {
      setAuto(false);
      return;
    }
    if (!angel || count < 2) return;
    preload(angel);
    setAuto(true);
  }

  const turntableRef = useTurntable({
    getCount: () => count,
    getIndex: () => index,
    setIndex: setViewIndex,
    onInteract: () => angel && preload(angel),
    onTurn: () => setAuto(false),
    onDraggingChange: setDragging,
  });

  function onKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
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
  }

  function onClick(event: MouseEvent<HTMLDialogElement>) {
    const target = event.target as HTMLElement;
    if (target === event.currentTarget || target.dataset.layout !== undefined) close();
  }

  return (
    <Modal
      open
      ref={dialogRef}
      className={styles.viewer}
      aria-label="Podgląd anioła"
      onClose={() => close(false)}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onKeyDown={onKeyDown}
      onClick={onClick}
    >
      {angel && (
        <div className={styles.layout} data-layout>
          <button
            type="button"
            className={cx(styles.btn, styles.close)}
            aria-label="Zamknij"
            onClick={() => close()}
          >
            ×
          </button>
          <button
            type="button"
            className={cx(styles.btn, styles.nav, styles.prev)}
            aria-label="Poprzedni anioł"
            hidden={!canNavigate}
            onClick={() => go(-1)}
          >
            ‹
          </button>
          <figure className={styles.stage}>
            <div
              key={angel.id}
              ref={turntableRef}
              className={cx(styles.photo, swap && styles.swap, dragging && styles.dragging)}
              data-testid="viewer-photo"
            >
              <img
                ref={imgRef}
                src={imageUrl(angel.id, angel.images[index]!.id)}
                alt={`Figurka anioła, widok ${index + 1} z ${count}`}
                draggable={false}
                style={flying ? { opacity: 0 } : undefined}
              />
            </div>
            <div className={styles.controls} hidden={count < 2}>
              <button
                type="button"
                className={styles.btn}
                aria-label="Obróć w lewo"
                onClick={() => manualTurn(-1)}
              >
                ↺
              </button>
              <div className={styles.dots} role="group" aria-label="Zdjęcia">
                {angel.images.map((image, dotIndex) => (
                  <button
                    key={image.id}
                    type="button"
                    className={styles.dot}
                    aria-label={`Pokaż zdjęcie ${dotIndex + 1}`}
                    aria-current={dotIndex === index ? 'true' : undefined}
                    onClick={() => {
                      setAuto(false);
                      setViewIndex(dotIndex);
                    }}
                  />
                ))}
              </div>
              <button
                type="button"
                className={styles.btn}
                aria-label="Obróć w prawo"
                onClick={() => manualTurn(1)}
              >
                ↻
              </button>
              <button
                type="button"
                className={styles.btn}
                aria-label={auto ? 'Zatrzymaj automatyczny obrót' : 'Włącz automatyczny obrót'}
                aria-pressed={auto}
                onClick={toggleAuto}
              >
                {auto ? '❚❚' : '▶'}
              </button>
              <span className={styles.viewLabel} aria-live="polite">
                Widok {index + 1} / {count}
              </span>
            </div>
          </figure>
          <aside key={angel.id} className={cx(styles.panel, swap && styles.swap)}>
            <ViewerFacts angel={angel} />
            <p className={styles.position} aria-live="polite">
              {position + 1} / {visibleAngels.length}
            </p>
          </aside>
          <button
            type="button"
            className={cx(styles.btn, styles.nav, styles.next)}
            aria-label="Następny anioł"
            hidden={!canNavigate}
            onClick={() => go(1)}
          >
            ›
          </button>
        </div>
      )}
      <div ref={flightLayerRef} />
    </Modal>
  );
}

function ViewerFacts({ angel }: { angel: Angel }) {
  const height = useCountUp(angel.height);
  return (
    <dl className={styles.facts}>
      <div>
        <dt>Wysokość</dt>
        <dd className={styles.height}>{height} cm</dd>
      </div>
      <div>
        <dt>Kolor</dt>
        <dd>
          <ColorList color={angel.color} />
        </dd>
      </div>
      <div>
        <dt>Materiał</dt>
        <dd>{angel.material}</dd>
      </div>
      <div hidden={!angel.kind}>
        <dt>Rodzaj</dt>
        <dd>{angel.kind}</dd>
      </div>
    </dl>
  );
}
