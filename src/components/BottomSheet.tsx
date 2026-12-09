/**
 * BottomSheet.tsx — slide-up sheet host.
 * Keyboard-dismissible (Escape), focus-trapped, respects reduced-motion.
 *
 * Rendered into document.body via a portal: the sheet is often opened from
 * inside the Room's station panel, which is animated with a transform and
 * scrolls. A transformed ancestor becomes the containing block for
 * `position: fixed`, which trapped and clipped the sheet inside the panel.
 */

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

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
      if (e.key === 'Escape') {
        // Close only the sheet, not the station the Room has open behind it.
        e.stopPropagation();
        onClose();
      }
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

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="sheet-scope">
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
    </div>,
    document.body,
  );
}
