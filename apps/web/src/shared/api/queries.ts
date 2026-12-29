import type { Angel, AngelInput, Limits, LoginInput, Session } from '@angels/shared';
import { MAX_PHOTOS } from '@angels/shared';
import type { QueryClient } from '@tanstack/react-query';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { setCsrfToken } from './client';
import { api } from './endpoints';

export const queryKeys = {
  session: ['session'] as const,
  angels: ['angels'] as const,
};

/** Limity do czasu, aż serwer poda własne (te same wartości domyślne co po stronie API). */
export const DEFAULT_LIMITS: Limits = { maxPhotos: MAX_PHOTOS, maxPhotoBytes: 5 * 1024 * 1024 };

const guestSession = (limits: Limits = DEFAULT_LIMITS): Session => ({
  user: null,
  csrfToken: null,
  limits,
});

// ---- odczyt ----

export function useSessionQuery() {
  return useQuery({
    queryKey: queryKeys.session,
    queryFn: async () => {
      const session = await api.session();
      setCsrfToken(session.csrfToken);
      return session;
    },
  });
}

export function useAngelsQuery() {
  return useQuery({ queryKey: queryKeys.angels, queryFn: api.list });
}

// ---- pomocnicze aktualizacje pamięci podręcznej ----

/** Odpowiedź serwera zastępuje figurkę (albo dopisuje nową na końcu), bez ponownego pobierania listy. */
export function upsertAngel(client: QueryClient, angel: Angel): void {
  client.setQueryData<Angel[]>(queryKeys.angels, (old = []) =>
    old.some((candidate) => candidate.id === angel.id)
      ? old.map((candidate) => (candidate.id === angel.id ? angel : candidate))
      : [...old, angel],
  );
}

function dropAngel(client: QueryClient, id: string): void {
  client.setQueryData<Angel[]>(queryKeys.angels, (old = []) =>
    old.filter((candidate) => candidate.id !== id),
  );
}

/** Wraca do widoku gościa: sesja przepadła albo użytkownik się wylogował. */
export function endSession(client: QueryClient): void {
  setCsrfToken(null);
  client.setQueryData<Session>(queryKeys.session, (old) => guestSession(old?.limits));
}

// ---- sesja ----

export function useLogin() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginInput) => api.login(input),
    onSuccess: ({ user, csrfToken }) => {
      setCsrfToken(csrfToken);
      client.setQueryData<Session>(queryKeys.session, (old) => ({
        user,
        csrfToken,
        limits: old?.limits ?? DEFAULT_LIMITS,
      }));
    },
  });
}

export function useLogout() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      try {
        await api.logout();
      } catch {
        // sesję i tak porzucamy lokalnie
      }
    },
    onSettled: () => endSession(client),
  });
}

// ---- figurki ----

export interface CreateAngelVariables {
  fields: AngelInput;
  files: File[];
  /** Wołane przed wysłaniem każdego pliku (numeracja od 1). */
  onProgress?: (current: number, total: number) => void;
}

export interface CreateAngelResult {
  angel: Angel;
  /** Pierwsze zdjęcie, którego nie udało się dodać (figurka i tak powstała). */
  failure: { number: number; error: unknown } | null;
}

export function useCreateAngel() {
  const client = useQueryClient();
  return useMutation({
    // Pierwsze zdjęcie tworzy figurkę, kolejne są dopisywane osobnymi żądaniami.
    mutationFn: async ({
      fields,
      files,
      onProgress,
    }: CreateAngelVariables): Promise<CreateAngelResult> => {
      onProgress?.(1, files.length);
      let latest = await api.create(fields, files[0]!);
      let failure: CreateAngelResult['failure'] = null;
      for (let i = 1; i < files.length; i += 1) {
        onProgress?.(i + 1, files.length);
        try {
          latest = await api.addPhoto(latest.id, files[i]!);
        } catch (error) {
          failure = { number: i + 1, error };
          break;
        }
      }
      return { angel: latest, failure };
    },
    onSuccess: ({ angel }) => upsertAngel(client, angel),
  });
}

export function useUpdateAngel() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, fields }: { id: string; fields: AngelInput }) => api.update(id, fields),
    onSuccess: (angel) => upsertAngel(client, angel),
  });
}

export function useDeleteAngel() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.remove(id),
    onSuccess: (_result, id) => dropAngel(client, id),
  });
}

export function useAddPhoto() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => api.addPhoto(id, file),
    onSuccess: (angel) => upsertAngel(client, angel),
  });
}

export function useRemovePhoto() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, imageId }: { id: string; imageId: string }) => api.removePhoto(id, imageId),
    onSuccess: (angel) => upsertAngel(client, angel),
  });
}
