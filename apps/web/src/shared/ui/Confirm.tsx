import type { ReactNode } from 'react';
import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Modal } from './Modal';

interface ConfirmOptions {
  message: string;
  confirmLabel: string;
}

type Ask = (options: ConfirmOptions) => Promise<boolean>;
const ConfirmContext = createContext<Ask>(() => Promise.resolve(false));

/**
 * Zastępuje `window.confirm`, którego przyciski ma w swoim języku przeglądarka.
 * `const ok = await confirm({ message, confirmLabel })`. Fokus ma najpierw "Anuluj".
 */
export const useConfirm = (): Ask => useContext(ConfirmContext);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const settle = useRef<((answer: boolean) => void) | null>(null);

  const ask = useCallback<Ask>((next) => {
    return new Promise<boolean>((resolve) => {
      settle.current = resolve;
      setOptions(next);
    });
  }, []);

  const finish = (answer: boolean) => {
    const done = settle.current;
    settle.current = null;
    setOptions(null);
    done?.(answer);
  };

  return (
    <ConfirmContext value={ask}>
      {children}
      <Modal
        open={options !== null}
        onClose={() => finish(false)}
        onCancel={(event) => {
          event.preventDefault();
          finish(false);
        }}
        className="modal"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-text"
      >
        {options && (
          <>
            <h2 id="confirm-title">Potwierdź</h2>
            <p id="confirm-text" className="modal-text">
              {options.message}
            </p>
            <div className="modal-actions">
              <button type="button" className="btn" data-autofocus onClick={() => finish(false)}>
                Anuluj
              </button>
              <button type="button" className="btn btn-danger" onClick={() => finish(true)}>
                {options.confirmLabel}
              </button>
            </div>
          </>
        )}
      </Modal>
    </ConfirmContext>
  );
}
