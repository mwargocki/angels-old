import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { ApiError } from '../../shared/api/client';
import { messageFor } from '../../shared/api/messages';
import { useLogin } from '../../shared/api/queries';
import { Modal } from '../../shared/ui/Modal';

const REQUIRED = 'Uzupełnij to pole.';

interface LoginDialogProps {
  open: boolean;
  /** Komunikat nad formularzem, np. o wygaśnięciu sesji. */
  notice: string;
  /** Ostatnio wpisana nazwa użytkownika, żeby po błędzie nie trzeba było jej wpisywać od nowa. */
  defaultUsername: string;
  onRememberUsername: (username: string) => void;
  onClose: () => void;
}

export function LoginDialog({
  open,
  notice,
  defaultUsername,
  onRememberUsername,
  onClose,
}: LoginDialogProps) {
  return (
    <Modal open={open} onClose={onClose} className="modal" aria-labelledby="login-title">
      {open && (
        <LoginForm
          notice={notice}
          defaultUsername={defaultUsername}
          onRememberUsername={onRememberUsername}
          onClose={onClose}
        />
      )}
    </Modal>
  );
}

interface LoginFields {
  username: string;
  password: string;
}

function LoginForm({
  notice,
  defaultUsername,
  onRememberUsername,
  onClose,
}: Omit<LoginDialogProps, 'open'>) {
  const login = useLogin();
  const {
    register,
    handleSubmit,
    resetField,
    setFocus,
    formState: { errors },
  } = useForm<LoginFields>({ defaultValues: { username: defaultUsername, password: '' } });

  // Nazwa użytkownika już jest (po błędzie): fokus od razu na haśle.
  useEffect(() => {
    setFocus(defaultUsername ? 'password' : 'username');
  }, [defaultUsername, setFocus]);

  const message = login.error ? messageFor(login.error) : notice;
  const usernameField = register('username', { required: REQUIRED });

  const onSubmit = handleSubmit(async (values) => {
    onRememberUsername(values.username);
    try {
      await login.mutateAsync(values);
      onClose();
    } catch (err) {
      resetField('password');
      setFocus('password');
      if (!(err instanceof ApiError)) throw err;
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate>
      <h2 id="login-title">Logowanie</h2>
      <p className="form-message" role="alert">
        {message}
      </p>
      <label className="field">
        <span>Nazwa użytkownika</span>
        <input
          type="text"
          autoComplete="username"
          autoCapitalize="off"
          spellCheck={false}
          aria-invalid={errors.username ? 'true' : undefined}
          {...usernameField}
        />
        {errors.username && <p className="field-error">{errors.username.message}</p>}
      </label>
      <label className="field">
        <span>Hasło</span>
        <input
          type="password"
          autoComplete="current-password"
          aria-invalid={errors.password ? 'true' : undefined}
          {...register('password', { required: REQUIRED })}
        />
        {errors.password && <p className="field-error">{errors.password.message}</p>}
      </label>
      <div className="modal-actions">
        <button type="button" className="btn" onClick={onClose}>
          Anuluj
        </button>
        <button type="submit" className="btn btn-primary" disabled={login.isPending}>
          Zaloguj się
        </button>
      </div>
    </form>
  );
}
