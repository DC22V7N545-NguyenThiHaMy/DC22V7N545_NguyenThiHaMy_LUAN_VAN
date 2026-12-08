import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { CircleAlert, Info } from 'lucide-react';

export interface ConfirmationOptions {
  title: string;
  description?: string;
  confirmLabel: string;
  danger?: boolean;
}

interface ConfirmationRequest {
  id: number;
  options: ConfirmationOptions;
  resolve: (confirmed: boolean) => void;
}

export function useConfirmation(locationKey: string) {
  const [confirmation, setConfirmation] = useState<ConfirmationRequest | null>(null);
  const active = useRef<ConfirmationRequest | null>(null);
  const nextId = useRef(0);

  const confirmAction = useCallback((options: ConfirmationOptions): Promise<boolean> => {
    if (active.current) return Promise.resolve(false);
    return new Promise(resolve => {
      const request = { id: ++nextId.current, options, resolve };
      active.current = request;
      setConfirmation(request);
    });
  }, []);

  const answerConfirmation = useCallback((confirmed: boolean) => {
    const request = active.current;
    if (!request) return;
    active.current = null;
    setConfirmation(null);
    request.resolve(confirmed);
  }, []);

  useEffect(() => { answerConfirmation(false); }, [locationKey, answerConfirmation]);
  useEffect(() => () => {
    active.current?.resolve(false);
    active.current = null;
  }, []);

  return { confirmAction, confirmation, answerConfirmation };
}

export function ConfirmationDialog({ title, description, confirmLabel, danger, onAnswer }: ConfirmationOptions & {
  onAnswer: (confirmed: boolean) => void;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const Indicator = danger ? CircleAlert : Info;

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const opener = document.activeElement;
    element.showModal();
    cancelButton.current?.focus();
    return () => {
      element.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog ref={dialog} className="confirmation-dialog" role="alertdialog" aria-modal="true"
      aria-labelledby={`${id}-title`} aria-describedby={description ? `${id}-description` : undefined}
      data-danger={danger || undefined}
      onCancel={event => { event.preventDefault(); onAnswer(false); }}
      onKeyDown={event => {
        if (event.key === 'Escape' || event.key === 'Tab') event.stopPropagation();
        if (event.key !== 'Tab') return;
        const from = event.shiftKey ? cancelButton : confirmButton;
        const to = event.shiftKey ? confirmButton : cancelButton;
        if (document.activeElement === from.current) {
          event.preventDefault();
          to.current?.focus();
        }
      }}>
      <div className="confirmation-indicator" aria-hidden="true"><Indicator size={21} strokeWidth={1.8} /></div>
      <h2 id={`${id}-title`}>{title}</h2>
      {description && <p id={`${id}-description`}>{description}</p>}
      <div className="confirmation-actions">
        <button ref={cancelButton} type="button" className="confirmation-cancel" onClick={() => onAnswer(false)}>Hủy</button>
        <button ref={confirmButton} type="button" className="confirmation-accept" onClick={() => onAnswer(true)}>{confirmLabel}</button>
      </div>
    </dialog>
  );
}
