/**
 * TapeStorageStation.tsx — the Tape storage station's controls (Requirement 11).
 *
 * The rack is the library of filed reels. A freshly wound reel from the Tape
 * drive can be filed here two ways:
 *   - drag it onto the rack drop target, or
 *   - press "Store" (the button alternative to the drag).
 * Tapping a stored reel loads it back onto the Tape drive so it can be read
 * again.
 *
 * Accessibility: the drag has a button alternative ("Store"); every stored reel
 * is a real <button> so it is keyboard- and screen-reader-reachable. Under
 * reduced motion the reel simply appears on the rack with no fly-in animation.
 */

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Archive, Disc3 } from 'lucide-react';
import { useRoomState } from '../RoomStateProvider.js';
import { usePrefersReducedMotion } from '../usePrefersReducedMotion.js';

export function TapeStorageStation() {
  const room = useRoomState();
  const reducedMotion = usePrefersReducedMotion();
  const { tape, reels } = room;

  const [dragReady, setDragReady] = useState(false);
  const [dropActive, setDropActive] = useState(false);

  const canStore = tape !== null;

  const doStore = () => {
    if (!canStore) return;
    room.storeReel();
    setDropActive(false);
  };

  return (
    <div className="tape-storage-station">
      {/* The pending reel (just wound at the drive), draggable onto the rack. */}
      {canStore ? (
        <div className="tape-storage-station__pending">
          <p className="tape-storage-station__pending-text">
            A fresh reel for <strong>{tape!.message || '(blank)'}</strong> is
            ready. Drag it onto the rack, or press Store.
          </p>
          <div className="tape-storage-station__pending-row">
            <div
              className="reel-chip"
              role="img"
              aria-label={`Fresh tape reel for ${tape!.message}`}
              draggable
              onDragStart={() => setDragReady(true)}
              onDragEnd={() => setDragReady(false)}
            >
              <Disc3 size={28} aria-hidden="true" />
            </div>
            <button type="button" className="btn btn--primary" onClick={doStore}>
              <Archive size={18} aria-hidden="true" />
              Store
            </button>
          </div>
        </div>
      ) : (
        <p className="tape-storage-station__empty">
          No reel waiting. Wind a loaded deck to tape at the Tape drive to make
          a reel you can file here.
        </p>
      )}

      {/* The rack: a drop target + the filed reels. */}
      <div
        className={`tape-rack${dropActive ? ' is-drop-active' : ''}`}
        onDragOver={(e) => {
          if (!canStore) return;
          e.preventDefault();
          setDropActive(true);
        }}
        onDragLeave={() => setDropActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          if (dragReady) doStore();
        }}
        aria-label="Tape storage rack"
      >
        {reels.length === 0 ? (
          <p className="tape-rack__empty">The rack is empty.</p>
        ) : (
          <ul className="tape-rack__reels">
            {reels.map((reel) => (
              <li key={reel.id}>
                <motion.button
                  type="button"
                  className="tape-rack__reel"
                  onClick={() => room.loadReel(reel.id)}
                  aria-label={`Load reel back onto the drive: ${reel.message || '(blank)'}`}
                  initial={reducedMotion ? false : { opacity: 0, y: -8, scale: 0.8 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 260, damping: 20 }}
                >
                  <Disc3 size={26} aria-hidden="true" />
                  <span className="tape-rack__reel-label">
                    {truncate(reel.message || '(blank)', 14)}
                  </span>
                </motion.button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}
