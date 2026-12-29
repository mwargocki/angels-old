import type { Angel } from '../../shared/contract';
import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '../../shared/lib/motion';
import { useLatest } from '../../shared/lib/useLatest';
import { AngelCard } from './AngelCard';
import styles from './GalleryGrid.module.css';
import type { CardFx, CardPhoto } from './types';

const ASCEND_MS = 800;

interface Leaving {
  angel: Angel;
  index: number;
}

/**
 * Usunięta figurka znika z danych od razu, ale karta jeszcze przez chwilę zostaje na swoim miejscu
 * i unosi się z iskrami. Zwraca takie "odchodzące" karty wraz z ich dawnymi pozycjami.
 */
function useLeavingCards(angels: Angel[], wasVisible: (angel: Angel) => boolean): Leaving[] {
  const previous = useRef(angels);
  const visibleRef = useLatest(wasVisible);
  const reduced = useReducedMotion();
  const [leaving, setLeaving] = useState<Leaving[]>([]);

  useEffect(() => {
    const ids = new Set(angels.map((angel) => angel.id));
    const gone = previous.current
      .map((angel, index) => ({ angel, index }))
      .filter(({ angel }) => !ids.has(angel.id) && visibleRef.current(angel));
    previous.current = angels;
    // Ukryta karta albo ograniczony ruch: nie ma czego animować.
    if (!gone.length || reduced) return;
    setLeaving((current) => [...current, ...gone]);
    setTimeout(
      () => setLeaving((current) => current.filter((entry) => !gone.includes(entry))),
      ASCEND_MS,
    );
  }, [angels, reduced, visibleRef]);

  return leaving;
}

interface GalleryGridProps {
  angels: Angel[];
  isVisible: (angel: Angel) => boolean;
  fxById: Record<string, CardFx>;
  landingId: string | null;
  canEdit: boolean;
  onOpen: (angel: Angel, from: DOMRect) => void;
  onEdit: (angel: Angel) => void;
  onDelete: (angel: Angel) => void;
  register: (id: string, refs: CardPhoto | null) => void;
}

export function GalleryGrid({
  angels,
  isVisible,
  fxById,
  landingId,
  canEdit,
  onOpen,
  onEdit,
  onDelete,
  register,
}: GalleryGridProps) {
  const leaving = useLeavingCards(angels, isVisible);

  const items = angels.map((angel) => ({ angel, leaving: false }));
  for (const entry of [...leaving].sort((a, b) => a.index - b.index)) {
    items.splice(Math.min(entry.index, items.length), 0, { angel: entry.angel, leaving: true });
  }

  return (
    <section id="gallery" className={styles.grid} aria-label="Anioły">
      {items.map(({ angel, leaving: isLeaving }, index) => (
        <AngelCard
          key={angel.id}
          angel={angel}
          index={index}
          visible={isLeaving || isVisible(angel)}
          leaving={isLeaving}
          fx={fxById[angel.id]}
          landing={landingId === angel.id}
          canEdit={canEdit && !isLeaving}
          onOpen={onOpen}
          onEdit={onEdit}
          onDelete={onDelete}
          register={register}
        />
      ))}
    </section>
  );
}
