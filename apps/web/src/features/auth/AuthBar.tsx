import { useAuth } from './AuthProvider';

/** Pasek w prawym górnym rogu: kto jest zalogowany i przycisk logowania albo wylogowania. */
export function AuthBar() {
  const { user, ready, openLogin, logout } = useAuth();
  return (
    <div className="authbar">
      {!ready ? null : user ? (
        <>
          <span className="who">
            Zalogowano jako <strong>{user}</strong>
          </span>
          <button type="button" className="btn btn-small" onClick={logout}>
            Wyloguj się
          </button>
        </>
      ) : (
        <button type="button" className="btn btn-small" onClick={() => openLogin()}>
          Zaloguj się
        </button>
      )}
    </div>
  );
}
