import { useEffect, useState } from 'react';

/**
 * The number between − and +, which can also be typed (owner, 05/12/2026). The typed value is applied on Enter or when
 * the field is left, kept within 1..max; an empty field goes back to the current quantity.
 */
export function QuantityInput({ value, max, label, id, disabled, onCommit, onOverMax }: {
  value: number; max: number; label: string; id?: string; disabled?: boolean; onCommit: (next: number) => void; onOverMax?: (max: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);

  function commit() {
    const typed = Number(draft);
    const next = draft ? Math.min(max, Math.max(1, typed)) : value;
    setDraft(String(next));
    if (typed > max) onOverMax?.(max);
    if (next !== value) onCommit(next);
  }

  return (
    <input id={id} className="quantity-input" type="text" inputMode="numeric" pattern="[0-9]*" maxLength={Math.max(2, String(max).length)} autoComplete="off"
      aria-label={label} value={draft} disabled={disabled}
      onFocus={e => e.target.select()} onChange={e => setDraft(e.target.value.replace(/\D/g, ''))} onBlur={commit}
      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} />
  );
}
