import type { ReactNode } from 'react';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

const TOAST_MS = 6000;

type ShowToast = (text: string) => void;
const ToastContext = createContext<ShowToast>(() => {});

/** Krótki komunikat u dołu ekranu, np. o błędzie wykonanej akcji. */
export const useToast = (): ShowToast => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [text, setText] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const show = useCallback<ShowToast>((message) => {
    setText(message);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setText(null), TOAST_MS);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <ToastContext value={show}>
      {children}
      <div className="toast" role="alert" hidden={text === null}>
        {text}
      </div>
    </ToastContext>
  );
}
