import type { Limits } from '../../shared/contract';
import { useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { setUnauthorizedHandler } from '../../shared/api/client';
import {
  DEFAULT_LIMITS,
  endSession,
  queryKeys,
  useLogout,
  useSessionQuery,
} from '../../shared/api/queries';
import type { Session } from '../../shared/contract';
import { LoginDialog } from './LoginDialog';

const SESSION_ENDED = 'Twoja sesja wygasła. Zaloguj się ponownie.';

interface AuthContextValue {
  /** Zalogowany użytkownik albo `null` dla gościa. */
  user: string | null;
  limits: Limits;
  /** Czy odpowiedź `GET /api/session` już dotarła. */
  ready: boolean;
  openLogin: (notice?: string) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth wymaga AuthProvider');
  return value;
}

/**
 * Trzyma stan logowania: kto jest zalogowany, okno logowania i reakcję na wygasłą sesję.
 * Odrzucona zmiana z powodu braku sesji (401) odsyła do widoku gościa i prosi o ponowne logowanie.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const sessionQuery = useSessionQuery();
  const logoutMutation = useLogout();
  const [loginOpen, setLoginOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [lastUsername, setLastUsername] = useState('');

  const openLogin = useCallback((message = '') => {
    setNotice(message);
    setLoginOpen(true);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      const session = client.getQueryData<Session>(queryKeys.session);
      if (!session?.user) return;
      endSession(client);
      openLogin(SESSION_ENDED);
    });
    return () => setUnauthorizedHandler(null);
  }, [client, openLogin]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: sessionQuery.data?.user ?? null,
      limits: sessionQuery.data?.limits ?? DEFAULT_LIMITS,
      ready: sessionQuery.isSuccess || sessionQuery.isError,
      openLogin,
      logout: () => logoutMutation.mutate(),
    }),
    [sessionQuery.data, sessionQuery.isSuccess, sessionQuery.isError, openLogin, logoutMutation],
  );

  return (
    <AuthContext value={value}>
      {children}
      <LoginDialog
        open={loginOpen}
        notice={notice}
        defaultUsername={lastUsername}
        onRememberUsername={setLastUsername}
        onClose={() => setLoginOpen(false)}
      />
    </AuthContext>
  );
}
