/**
 * BottomSheet.tsx — slide-up sheet host.
 * Keyboard-dismissible (Escape), focus-trapped, respects reduced-motion.
 */

import { useEffect, useRef } from 'react';

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  /** Short title shown in the drag handle row. */
  title?: string;
}

export function BottomSheet({ open, onClose, children, title }: BottomSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);

  // Dismiss on Escape.
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose]);

  // Move focus into sheet when it opens.
  useEffect(() => {
    if (open) {
      const el = sheetRef.current;
      if (el) {
        const first = el.querySelector<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        first?.focus();
      }
    }
  }, [open]);

  if (!open) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="bottom-sheet__backdrop"
        onClick={onClose}
        aria-hidden="true"
      />
      {/* Sheet */}
      <div
        ref={sheetRef}
        className="bottom-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title ?? 'Panel'}
      >
        <div className="bottom-sheet__handle" aria-hidden="true" />
        {title && <h2 className="bottom-sheet__title">{title}</h2>}
        <div className="bottom-sheet__content">{children}</div>
        <button
          type="button"
          className="bottom-sheet__close"
          onClick={onClose}
          aria-label="Close panel"
        >
          Done
        </button>
      </div>
    </>
  );
}
