/**
 * CardOutputStation.tsx — the punch side of the reader/punch cabinet.
 *
 * Cards made by the COMPUTER come out here (people's cards come from the
 * keypunch). The computer punches whatever is in its memory (a deck read in at
 * the card reader, or a tape loaded on the tape drive) out as a fresh deck,
 * which then goes onto the card stack marked "From tape" or "Received".
 */

import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Layers } from 'lucide-react';
import { buildDeck } from '../../lib/deck.js';
import { useDeckStore } from '../DeckStoreProvider.js';
import { useRoomState } from '../RoomStateProvider.js';
import { usePrefersReducedMotion } from '../usePrefersReducedMotion.js';

const PUNCH_MS = 2400;

export function CardOutputStation() {
  const room = useRoomState();
  const store = useDeckStore();
  const reducedMotion = usePrefersReducedMotion();
  const [punching, setPunching] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);

  const fromTape = room.tape !== null;
  const message = room.tape?.message ?? room.memory ?? null;
  const cards = message ? buildDeck(message).length : 0;

  const finish = (msg: string) => {
    store.addDeck(msg, fromTape ? 'tape' : 'received');
    room.pulse('stack', 'add', 900);
    room.addLog(`Card output → Card stack: punched ${cards} ${cards === 1 ? 'card' : 'cards'}`);
    setPunching(false);
    setDone(cards);
  };

  const onPunch = () => {
    if (!message || punching) return;
    setDone(null);
    room.addLog(`CPU → Card output: punching "${short(message)}"`);
    if (reducedMotion) {
      finish(message);
      return;
    }
    setPunching(true);
    room.pulse('cardOutput', 'punch', PUNCH_MS);
    room.pulse('cpu', 'busy', PUNCH_MS);
    timer.current = window.setTimeout(() => finish(message), PUNCH_MS);
  };

  return (
    <div className="machine-station">
      {message ? (
        <p className="machine-station__status">
          In the computer&rsquo;s memory{fromTape ? ' (from tape)' : ''}:{' '}
          <strong>{message}</strong>
        </p>
      ) : (
        <p className="machine-station__empty">
          The computer&rsquo;s memory is empty. Read a deck at the Card reader, or
          load a reel onto the Tape drive, then come back to punch it out as
          fresh cards.
        </p>
      )}

      <button
        type="button"
        className="btn btn--primary"
        onClick={onPunch}
        disabled={!message || punching}
      >
        <Layers size={18} aria-hidden="true" />
        {punching ? `Punching ${cards} ${cards === 1 ? 'card' : 'cards'}…` : 'Punch to cards'}
      </button>

      {punching && (
        <div className="machine-progress" aria-hidden="true">
          <div className="machine-progress__bar" style={{ animationDuration: `${PUNCH_MS}ms` }} />
        </div>
      )}

      {done !== null && (
        <div className="notice notice--success" role="status">
          <CheckCircle2 size={16} aria-hidden="true" /> {done} fresh{' '}
          {done === 1 ? 'card' : 'cards'} punched and placed on the Card stack.
          <button type="button" className="link-btn" onClick={() => room.setFocusedId('stack')}>
            See the stack
          </button>
        </div>
      )}
    </div>
  );
}

function short(s: string): string {
  return s.length > 24 ? `${s.slice(0, 23)}…` : s;
}
