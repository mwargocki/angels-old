import type { KeyboardEventHandler, MouseEventHandler, ReactNode, Ref } from 'react';
import { useCallback, useEffect, useRef } from 'react';
import { useLatest } from '../lib/useLatest';

interface ModalProps {
  open: boolean;
  /** Okno zostało zamknięte (Esc, `close()` albo przycisk). Rodzic ma wtedy ustawić `open={false}`. */
  onClose: () => void;
  /** Esc. Żeby zablokować zamknięcie i obsłużyć je samemu, wywołaj `event.preventDefault()`. */
  onCancel?: (event: Event) => void;
  className?: string;
  onKeyDown?: KeyboardEventHandler<HTMLDialogElement>;
  onClick?: MouseEventHandler<HTMLDialogElement>;
  ref?: Ref<HTMLDialogElement>;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'aria-label'?: string;
  children: ReactNode;
}

/**
 * Natywny `<dialog>` otwierany jako okno modalne. Przeglądarka sama zajmuje się fokusem,
 * blokadą reszty strony i klawiszem Esc. Element z `data-autofocus` dostaje fokus po otwarciu.
 */
export function Modal({
  open,
  onClose,
  onCancel,
  className,
  onKeyDown,
  onClick,
  ref,
  children,
  ...aria
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const handlers = useLatest({ onClose, onCancel });

  const setRef = useCallback(
    (node: HTMLDialogElement | null) => {
      dialogRef.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => handlers.current.onClose();
    const handleCancel = (event: Event) => handlers.current.onCancel?.(event);
    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('cancel', handleCancel);
    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
    };
  }, [handlers]);

  return (
    <dialog ref={setRef} className={className} onKeyDown={onKeyDown} onClick={onClick} {...aria}>
      {children}
    </dialog>
  );
}
