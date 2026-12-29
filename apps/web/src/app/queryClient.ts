import { QueryClient } from '@tanstack/react-query';

/**
 * Dane zmieniają się tylko przez tę aplikację, a odpowiedzi serwera wpisujemy do cache po każdej
 * zmianie, więc nie odświeżamy ich w tle ani nie ponawiamy nieudanych żądań.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  });
}
