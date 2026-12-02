/**
 * CpuStation.tsx — the processor console.
 *
 * Shows what is in the computer's memory right now (one box per character, like
 * memory positions) and a short log of data moving between machines. The
 * console lights in the room blink whenever any machine is working.
 */

import { useState } from 'react';
import { Cpu, Eraser } from 'lucide-react';
import { useRoomState } from '../RoomStateProvider.js';

/** The largest memory of this kind of 1960s business computer, in characters. */
const MAX_MEMORY = 16000;
const SHOWN = 72;

export function CpuStation() {
  const room = useRoomState();
  const memory = room.memory ?? '';
  const [confirming, setConfirming] = useState(false);

  const wipe = () => {
    room.clearMemory();
    room.pulse('cpu', 'busy', 600);
    room.addLog('CPU: memory cleared');
    setConfirming(false);
  };

  return (
    <div className="machine-station">
      <section className="inset-group cpu-memory" aria-label="Computer memory">
        <h3 className="cpu-memory__title">
          <Cpu size={16} aria-hidden="true" /> In memory
        </h3>
        {memory ? (
          <>
            <div className="cpu-memory__grid" role="img" aria-label={`Memory holds: ${memory}`}>
              {Array.from(memory.slice(0, SHOWN)).map((ch, i) => (
                <span key={i} className="cpu-memory__cell">
                  {ch === ' ' ? ' ' : ch}
                </span>
              ))}
            </div>
            <p className="machine-station__note">
              {memory.length} of {MAX_MEMORY.toLocaleString()} characters used
              {memory.length > SHOWN ? ` (showing the first ${SHOWN})` : ''}.
            </p>
            {confirming ? (
              <div className="cpu-memory__confirm" role="alertdialog" aria-label="Clear memory?">
                <span>Wipe the computer&rsquo;s memory? Decks and reels are kept.</span>
                <button type="button" className="btn btn--danger" onClick={wipe}>
                  Clear
                </button>
                <button type="button" className="btn btn--secondary" onClick={() => setConfirming(false)}>
                  Cancel
                </button>
              </div>
            ) : (
              <button type="button" className="btn btn--secondary cpu-memory__clear" onClick={() => setConfirming(true)}>
                <Eraser size={16} aria-hidden="true" />
                Clear memory
              </button>
            )}
          </>
        ) : (
          <p className="machine-station__empty">
            Memory is empty. Read a deck at the Card reader, or load a reel onto
            the Tape drive.
          </p>
        )}
      </section>

      <section className="inset-group cpu-log" aria-label="Recent activity">
        <h3 className="cpu-memory__title">Recent activity</h3>
        {room.log.length === 0 ? (
          <p className="machine-station__empty">Nothing has happened yet. Try punching a deck.</p>
        ) : (
          <ol className="cpu-log__list">
            {room.log.map((e) => (
              <li key={e.id}>{e.text}</li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
