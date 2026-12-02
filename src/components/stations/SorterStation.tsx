/**
 * SorterStation.tsx — the card sorter.
 *
 * Sorting animation in two steps, like the real machine:
 *  1. Pass: the brush reads column 1 of each deck and the deck drops into one
 *     of the 13 pockets (12, 11, 0–9, reject).
 *  2. Gather: the pockets are gathered back up and the stack comes out in the
 *     chosen order (newest, oldest, A–Z or shortest first).
 * The room's sorter machine animates at the same time.
 */

import { useEffect, useRef, useState } from 'react';
import { LayoutGroup, motion } from 'framer-motion';
import { ArrowDownUp, CheckCircle2 } from 'lucide-react';
import { POCKETS, pocketForMessage, type Pocket } from '../../lib/machines.js';
import type { SortKey } from '../../lib/savedDecks.js';
import { useDeckStore } from '../DeckStoreProvider.js';
import { useRoomState } from '../RoomStateProvider.js';
import { usePrefersReducedMotion } from '../usePrefersReducedMotion.js';

const DROP_MS = 1700;
const GATHER_MS = 1000;
const MAX_SHOWN = 12;

const KEYS: { key: SortKey; label: string }[] = [
  { key: 'newest', label: 'Newest first' },
  { key: 'oldest', label: 'Oldest first' },
  { key: 'az', label: 'A–Z' },
  { key: 'length', label: 'Shortest first' },
];

type Phase = 'idle' | 'drop' | 'gather';

export function SorterStation() {
  const room = useRoomState();
  const store = useDeckStore();
  const reducedMotion = usePrefersReducedMotion();
  const [phase, setPhase] = useState<Phase>('idle');
  const [lastKey, setLastKey] = useState<SortKey | null>(null);
  const timers = useRef<number[]>([]);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const decks = store.decks.slice(0, MAX_SHOWN);
  const spring = reducedMotion ? { duration: 0 } : { type: 'spring' as const, stiffness: 260, damping: 26 };

  const onSort = (key: SortKey) => {
    if (phase !== 'idle' || store.decks.length === 0) return;
    setLastKey(null);
    room.addLog(`Sorter: sorting ${store.decks.length} ${store.decks.length === 1 ? 'deck' : 'decks'} (${labelFor(key)})`);
    if (reducedMotion) {
      store.sortDecks(key);
      setLastKey(key);
      return;
    }
    room.pulse('sorter', 'sort', DROP_MS + GATHER_MS);
    setPhase('drop');
    timers.current.push(
      window.setTimeout(() => {
        store.sortDecks(key);
        setPhase('gather');
      }, DROP_MS),
      window.setTimeout(() => {
        setPhase('idle');
        setLastKey(key);
      }, DROP_MS + GATHER_MS),
    );
  };

  const chip = (id: string, message: string) => (
    <motion.div key={id} layoutId={`sort-${id}`} layout transition={spring} className="sort-chip" title={message}>
      <span className="sort-chip__char">{message[0] ?? '·'}</span>
      <span className="sort-chip__text">{message || '(blank)'}</span>
    </motion.div>
  );

  return (
    <div className="machine-station">
      {store.decks.length === 0 ? (
        <p className="machine-station__empty">
          The card stack is empty. Punch a few decks at the Keypunch, then
          sort them here.
        </p>
      ) : (
        <>
          <div className="machine-station__buttons" role="group" aria-label="Sort the card stack">
            {KEYS.map((k) => (
              <button
                key={k.key}
                type="button"
                className="btn btn--secondary"
                onClick={() => onSort(k.key)}
                disabled={phase !== 'idle'}
              >
                <ArrowDownUp size={16} aria-hidden="true" />
                {k.label}
              </button>
            ))}
          </div>

          <LayoutGroup>
            {phase === 'drop' ? (
              <div className="sort-pockets" aria-label="Cards dropping into the sorter's 13 pockets">
                <p className="machine-station__note">Reading column 1 of each deck…</p>
                <div className="sort-pockets__row">
                  {POCKETS.map((p) => (
                    <div key={String(p)} className="sort-pocket">
                      <div className="sort-pocket__cards">
                        {decks.filter((d) => pocketForMessage(d.message) === p).map((d) => chip(d.id, d.message))}
                      </div>
                      <span className="sort-pocket__label">{pocketLabel(p)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="sort-list" aria-live="polite">
                {decks.map((d) => chip(d.id, d.message))}
                {store.decks.length > MAX_SHOWN && (
                  <p className="machine-station__note">…and {store.decks.length - MAX_SHOWN} more</p>
                )}
              </div>
            )}
          </LayoutGroup>

          {lastKey && (
            <p className="notice notice--success" role="status">
              <CheckCircle2 size={16} aria-hidden="true" /> Stack sorted: {labelFor(lastKey)}.
            </p>
          )}
          <p className="machine-station__note">
            A real sorter only read one column per pass, so sorting a long value
            meant running the deck through once for every column.
          </p>
        </>
      )}
    </div>
  );
}

function labelFor(key: SortKey): string {
  return KEYS.find((k) => k.key === key)?.label ?? key;
}

function pocketLabel(p: Pocket): string {
  return p === 'R' ? 'R' : String(p);
}
