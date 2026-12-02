/**
 * PrinterStation.tsx — the line printer.
 *
 * Prints a message onto a strip of fan-fold paper, a WHOLE LINE at a time
 * (that is what made line printers fast). The source is either what is in the
 * computer's memory or the deck selected on the card stack.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Printer } from 'lucide-react';
import { printLines } from '../../lib/machines.js';
import { useDeckStore } from '../DeckStoreProvider.js';
import { useRoomState } from '../RoomStateProvider.js';
import { usePrefersReducedMotion } from '../usePrefersReducedMotion.js';

const LINE_MS = 380;

export function PrinterStation() {
  const room = useRoomState();
  const store = useDeckStore();
  const reducedMotion = usePrefersReducedMotion();

  const selected = store.decks.find((d) => d.id === store.selectedId) ?? store.decks[0] ?? null;
  const sources = [
    room.memory ? { key: 'memory', label: 'Computer memory', message: room.memory } : null,
    selected ? { key: 'stack', label: 'Selected deck on the stack', message: selected.message } : null,
  ].filter((s): s is { key: string; label: string; message: string } => s !== null);

  const [sourceKey, setSourceKey] = useState<string | null>(null);
  const source = sources.find((s) => s.key === sourceKey) ?? sources[0] ?? null;

  const [printed, setPrinted] = useState<string[] | null>(null);
  const [shown, setShown] = useState(0);
  const timer = useRef<number | null>(null);

  useEffect(() => () => {
    if (timer.current !== null) window.clearInterval(timer.current);
  }, []);

  const header = useMemo(() => {
    const d = new Date();
    return `PUNCHLINE LISTING  ${d.toISOString().slice(0, 10)}`;
  }, []);

  const onPrint = () => {
    if (!source) return;
    const lines = [header, '', ...printLines(source.message)];
    setPrinted(lines);
    room.addLog(`CPU → Printer: printed ${lines.length - 2} ${lines.length - 2 === 1 ? 'line' : 'lines'}`);
    if (reducedMotion) {
      setShown(lines.length);
      return;
    }
    setShown(0);
    const total = lines.length * LINE_MS + 400;
    room.pulse('printer', 'print', Math.max(total, 3200));
    room.pulse('cpu', 'busy', total);
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = window.setInterval(() => {
      setShown((n) => {
        if (n + 1 >= lines.length && timer.current !== null) {
          window.clearInterval(timer.current);
          timer.current = null;
        }
        return n + 1;
      });
    }, LINE_MS);
  };

  const printing = printed !== null && shown < printed.length;

  return (
    <div className="machine-station">
      {sources.length === 0 ? (
        <p className="machine-station__empty">
          Nothing to print yet. Punch a deck at the Keypunch or read one at the
          Card reader first.
        </p>
      ) : (
        <fieldset className="machine-station__choice">
          <legend>Print from</legend>
          {sources.map((s) => (
            <label key={s.key} className="machine-station__radio">
              <input
                type="radio"
                name="print-source"
                checked={source?.key === s.key}
                onChange={() => setSourceKey(s.key)}
              />
              <span>
                {s.label}: <strong>{short(s.message)}</strong>
              </span>
            </label>
          ))}
        </fieldset>
      )}

      <button type="button" className="btn btn--primary" onClick={onPrint} disabled={!source || printing}>
        <Printer size={18} aria-hidden="true" />
        {printing ? 'Printing…' : 'Print'}
      </button>

      {printed && (
        <div className="printout" aria-label="Printout" role="img">
          <div className="printout__paper">
            {printed.slice(0, shown).map((line, i) => (
              <motion.div
                key={i}
                className={`printout__line${i === 0 ? ' printout__line--header' : ''}`}
                initial={reducedMotion ? false : { opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.12 }}
              >
                {line || ' '}
              </motion.div>
            ))}
          </div>
          <span className="visually-hidden">{printed.join(' ')}</span>
        </div>
      )}

      {printed && !printing && (
        <p className="machine-station__note">
          A real line printer hammered a whole line at once, over 600 lines a
          minute, onto continuous folded paper.
        </p>
      )}
    </div>
  );
}

function short(s: string): string {
  return s.length > 28 ? `${s.slice(0, 27)}…` : s;
}
