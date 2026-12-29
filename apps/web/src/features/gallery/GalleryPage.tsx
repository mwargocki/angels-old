import type { Angel } from '../../shared/contract';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { messageFor } from '../../shared/api/messages';
import { useAngelsQuery, useDeleteAngel } from '../../shared/api/queries';
import { useConfirm } from '../../shared/ui/Confirm';
import { useToast } from '../../shared/ui/Toast';
import { AddAngelPanel } from '../angel-editor/AddAngelPanel';
import { EditDialog } from '../angel-editor/EditDialog';
import { useAuth } from '../auth/AuthProvider';
import type { Suggestions } from '../picker/suggestions';
import { matches, uniqueValues } from '../search/filter';
import { SearchPanel } from '../search/SearchPanel';
import { emptySearchInputs, toFilter } from '../search/searchInputs';
import type { ViewerRequest } from '../viewer/Viewer';
import { Viewer } from '../viewer/Viewer';
import { GalleryGrid } from './GalleryGrid';
import type { CardFx, CardPhoto, CardRegistry } from './types';

const DELETE_PROMPT = 'Usunąć tego anioła? Wszystkie jego zdjęcia również zostaną usunięte.';
const NO_ANGELS: Angel[] = [];

/** Strona główna: panel dodawania (dla zalogowanych), wyszukiwanie, siatka kart i podgląd. */
export function GalleryPage() {
  const { user } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const angelsQuery = useAngelsQuery();
  const deleteAngel = useDeleteAngel();
  const angels = angelsQuery.data ?? NO_ANGELS;

  const [searchInputs, setSearchInputs] = useState(emptySearchInputs);
  const [viewer, setViewer] = useState<ViewerRequest | null>(null);
  const [landingId, setLandingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fxById, setFxById] = useState<Record<string, CardFx>>({});
  const counter = useRef(0);
  const [registry] = useState<CardRegistry>(() => new Map());

  const filter = useMemo(() => toFilter(searchInputs), [searchInputs]);
  const isVisible = useCallback((angel: Angel) => matches(angel, filter), [filter]);
  const visibleAngels = useMemo(() => angels.filter(isVisible), [angels, isVisible]);
  const suggestions = useMemo<Suggestions>(
    () => ({
      color: uniqueValues(angels, 'color'),
      material: uniqueValues(angels, 'material'),
      kind: uniqueValues(angels, 'kind'),
    }),
    [angels],
  );

  useEffect(() => {
    if (angelsQuery.error) toast(messageFor(angelsQuery.error));
  }, [angelsQuery.error, toast]);

  // Po wylogowaniu (także przez wygaśnięcie sesji) okno edycji nie może zostać otwarte.
  // Stan dopasowujemy do zmiany użytkownika w trakcie renderu, a nie w efekcie.
  const [seenUser, setSeenUser] = useState(user);
  if (user !== seenUser) {
    setSeenUser(user);
    if (!user) setEditingId(null);
  }

  const register = useCallback(
    (id: string, refs: CardPhoto | null) => {
      if (refs) registry.set(id, refs);
      else registry.delete(id);
    },
    [registry],
  );

  // Efekt dostaje tylko karta, którą widać (spełnia filtr): ukrytej nie ma po co animować.
  const playFx = useCallback(
    (angel: Angel, kind: CardFx['kind']) => {
      if (!isVisible(angel)) return;
      counter.current += 1;
      setFxById((current) => ({ ...current, [angel.id]: { kind, token: counter.current } }));
    },
    [isVisible],
  );

  async function onDelete(angel: Angel) {
    if (!(await confirm({ message: DELETE_PROMPT, confirmLabel: 'Usuń' }))) return;
    try {
      await deleteAngel.mutateAsync(angel.id);
    } catch (err) {
      toast(messageFor(err));
    }
  }

  function onOpen(angel: Angel, from: DOMRect) {
    counter.current += 1;
    setViewer({ token: counter.current, angelId: angel.id, from });
  }

  const loaded = angelsQuery.isSuccess || angelsQuery.isError;
  const total = angels.length;
  const shown = visibleAngels.length;
  const editing = angels.find((angel) => angel.id === editingId) ?? null;

  return (
    <main>
      {user && (
        <AddAngelPanel suggestions={suggestions} onCreated={(angel) => playFx(angel, 'fall')} />
      )}
      <SearchPanel
        inputs={searchInputs}
        onChange={setSearchInputs}
        filter={filter}
        suggestions={suggestions}
        shown={shown}
        total={total}
      />
      <GalleryGrid
        angels={angels}
        isVisible={isVisible}
        fxById={fxById}
        landingId={landingId}
        canEdit={Boolean(user)}
        onOpen={onOpen}
        onEdit={(angel) => setEditingId(angel.id)}
        onDelete={onDelete}
        register={register}
      />
      {loaded && total === 0 && (
        <div className="empty" id="empty">
          <p id="empty-text">
            {user ? 'Galeria jest pusta. Dodaj pierwszego anioła powyżej.' : 'Galeria jest pusta.'}
          </p>
        </div>
      )}
      {loaded && total > 0 && shown === 0 && (
        <div className="empty" id="empty">
          <p id="empty-text">Żaden anioł nie pasuje do tych filtrów.</p>
          <button
            type="button"
            className="btn"
            id="empty-clear"
            onClick={() => setSearchInputs(emptySearchInputs())}
          >
            Wyczyść filtry
          </button>
        </div>
      )}

      <EditDialog
        angel={editing}
        suggestions={suggestions}
        onClose={() => setEditingId(null)}
        onSaved={(angel) => playFx(angel, 'pulse')}
      />
      <Viewer
        request={viewer}
        angels={angels}
        visibleAngels={visibleAngels}
        registry={registry}
        onClose={() => setViewer(null)}
        onLanding={setLandingId}
      />
    </main>
  );
}
