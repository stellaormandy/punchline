/**
 * HoleTooltip.tsx — explains a punched column via BottomSheet.
 * Explanation text comes from hollerith.ts — never duplicated here.
 */

import type { ColumnPunches } from '../lib/hollerith.js';
import { decodeCol, explainCol } from '../lib/hollerith.js';
import { BottomSheet } from './BottomSheet.js';

export interface HoleTooltipProps {
  open: boolean;
  onClose: () => void;
  col: number;
  row?: number;
  punches: ColumnPunches | null;
}

export function HoleTooltip({ open, onClose, col, punches }: HoleTooltipProps) {
  const ch = punches ? decodeCol(punches) : null;
  const explanation = punches ? explainCol(punches) : null;

  return (
    <BottomSheet open={open} onClose={onClose} title={`Column ${col}`}>
      {punches !== null ? (
        <div className="hole-tooltip">
          <div className="hole-tooltip__char" aria-label={`Character: ${ch ?? 'unknown'}`}>
            {ch ?? '?'}
          </div>
          <p className="hole-tooltip__explanation">
            {explanation ?? 'Unrecognised punch pattern'}
          </p>
          <p className="hole-tooltip__context">
            Each column on a punch card holds one character. The rows that are
            punched determine which character it is — just like a code.
          </p>
        </div>
      ) : (
        <p className="hole-tooltip__explanation">No column selected.</p>
      )}
    </BottomSheet>
  );
}
