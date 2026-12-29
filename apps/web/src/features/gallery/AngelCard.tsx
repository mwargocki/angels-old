import type { Angel } from '../../shared/contract';
import type { CSSProperties } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { imageUrl } from '../../shared/api/endpoints';
import { cx } from '../../shared/lib/cx';
import { reducedMotion } from '../../shared/lib/motion';
import { preload } from '../../shared/lib/preload';
import { useCountUp } from '../../shared/lib/useCountUp';
import { ColorList } from '../../shared/ui/ColorSwatch';
import { sparkleAround } from '../effects/fx';
import styles from './AngelCard.module.css';
import type { CardFx, CardPhoto } from './types';
import { useFilterTransition } from './useFilterTransition';
import { useReveal } from './useReveal';

interface AngelCardProps {
  angel: Angel;
  /** Pozycja na liście: opóźnia animację unoszenia zdjęcia, żeby karty nie poruszały się zgodnie. */
  index: number;
  /** Czy karta spełnia bieżący filtr. */
  visible: boolean;
  /** Figurka właśnie usunięta: karta unosi się i znika (potem usuwa ją siatka). */
  leaving: boolean;
  fx: CardFx | undefined;
  /** Zdjęcie wraca z podglądu na tę kartę (lot trwa), więc na chwilę je ukrywamy. */
  landing: boolean;
  canEdit: boolean;
  onOpen: (angel: Angel, from: DOMRect) => void;
  onEdit: (angel: Angel) => void;
  onDelete: (angel: Angel) => void;
  register: (id: string, refs: CardPhoto | null) => void;
}

const FALL_MS = 1500;
const PULSE_MS = 1000;
const TILT_DEGREES = 14;

/** Karta figurki: okładka, właściwości, przyciski edycji (dla zalogowanych) i efekty najechania. */
export function AngelCard({
  angel,
  index,
  visible,
  leaving,
  fx,
  landing,
  canEdit,
  onOpen,
  onEdit,
  onDelete,
  register,
}: AngelCardProps) {
  const cardRef = useRef<HTMLElement | null>(null);
  const photoRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const tiltFrame = useRef(0);

  const { hidden, filtered } = useFilterTransition(visible);
  const { ref: revealRef, revealed, delay, reveal } = useReveal();
  const [tilt, setTilt] = useState<{ rx: number; ry: number } | null>(null);
  // Efekt zdarzenia trwa, dopóki jego token nie wygaśnie (timer poniżej).
  const [expiredFx, setExpiredFx] = useState(0);
  const liveFx = fx && fx.token !== expiredFx ? fx : null;
  const falling = liveFx?.kind === 'fall';
  const countDuration = falling ? 1400 : liveFx ? 600 : 900;
  const height = useCountUp(angel.height, {
    enabled: revealed || falling,
    duration: countDuration,
  });

  // Jeden stabilny ref: zmiana jego tożsamości przepinałaby obserwatora przy każdym renderze.
  const setCard = useCallback(
    (node: HTMLElement | null) => {
      cardRef.current = node;
      return revealRef(node);
    },
    [revealRef],
  );

  const count = angel.images.length;
  const label = `${angel.height} cm, ${angel.color}, ${angel.material}`;

  useEffect(() => {
    if (!photoRef.current || !imgRef.current) return;
    register(angel.id, { photo: photoRef.current, img: imgRef.current });
    return () => register(angel.id, null);
  }, [angel.id, register]);

  // Efekty zdarzeń: nowa karta spada z nieba, zmieniona pulsuje. Stan zmieniamy dopiero w timerach.
  const fxToken = liveFx?.token ?? 0;
  const fxKind = liveFx?.kind;
  useEffect(() => {
    const el = cardRef.current;
    if (!fxToken || !el) return;
    if (fxKind === 'fall') {
      // Najpierw przewijamy: gdy ruszy animacja spadania, karta jest przesunięta i źle by ją zmierzono.
      el.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'center' });
      const sparkles = setTimeout(() => sparkleAround(el, { count: 26 }), 750);
      const done = setTimeout(() => {
        reveal(0);
        setExpiredFx(fxToken);
      }, FALL_MS);
      return () => {
        clearTimeout(sparkles);
        clearTimeout(done);
      };
    }
    sparkleAround(el, { count: 14 });
    const done = setTimeout(() => setExpiredFx(fxToken), PULSE_MS);
    return () => clearTimeout(done);
  }, [fxToken, fxKind, reveal]);

  useEffect(() => {
    if (leaving && cardRef.current) sparkleAround(cardRef.current, { count: 22 });
  }, [leaving]);

  function open() {
    if (imgRef.current) onOpen(angel, imgRef.current.getBoundingClientRect());
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse' || reducedMotion()) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    cancelAnimationFrame(tiltFrame.current);
    tiltFrame.current = requestAnimationFrame(() =>
      setTilt({ ry: (x - 0.5) * TILT_DEGREES, rx: (0.5 - y) * TILT_DEGREES }),
    );
  }

  function onPointerLeave() {
    cancelAnimationFrame(tiltFrame.current);
    setTilt(null);
  }

  const cardStyle = {
    '--i': index,
    transitionDelay: delay ? `${delay}ms` : undefined,
  } as CSSProperties;
  const innerStyle = tilt
    ? ({ '--rx': `${tilt.rx}deg`, '--ry': `${tilt.ry}deg` } as CSSProperties)
    : undefined;

  return (
    <article
      ref={setCard}
      className={cx(
        styles.card,
        (revealed || falling) && styles.in,
        filtered && styles.isFiltered,
        falling && styles.fxFall,
        liveFx?.kind === 'pulse' && styles.fxPulse,
        leaving && styles.fxAscend,
      )}
      style={cardStyle}
      hidden={hidden}
      data-id={angel.id}
    >
      <div
        className={cx(styles.inner, tilt && styles.hover)}
        style={innerStyle}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
      >
        {/* Karta pokazuje okładkę. Obracanie zdjęć odbywa się w podglądzie. */}
        <div
          ref={photoRef}
          className={cx(styles.photo, landing && styles.isLanding)}
          role="button"
          tabIndex={0}
          aria-label={`Otwórz zdjęcie anioła: ${label}`}
          onClick={open}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            open();
          }}
          onPointerEnter={() => preload(angel)}
          onFocus={() => preload(angel)}
        >
          <img
            ref={imgRef}
            src={imageUrl(angel.id, angel.images[0]!.id)}
            alt="Figurka anioła, zdjęcie okładkowe"
            decoding="async"
            loading="lazy"
            draggable={false}
          />
          <span className={styles.badge} aria-hidden="true" hidden={count < 2}>
            ⟲ {count}
          </span>
        </div>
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
        <div className={styles.actions} hidden={!canEdit}>
          {canEdit && (
            <>
              <button
                type="button"
                className="btn btn-small"
                aria-label={`Edytuj anioła: ${label}`}
                onClick={() => onEdit(angel)}
              >
                Edytuj
              </button>
              <button
                type="button"
                className="btn btn-small btn-danger"
                aria-label={`Usuń anioła: ${label}`}
                onClick={() => onDelete(angel)}
              >
                Usuń
              </button>
            </>
          )}
        </div>
        <span className={styles.glare} aria-hidden="true" />
      </div>
    </article>
  );
}
