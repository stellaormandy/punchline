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
import { Archive, Check, Disc3, Trash2, X } from 'lucide-react';
import { useRoomState } from '../RoomStateProvider.js';
import { usePrefersReducedMotion } from '../usePrefersReducedMotion.js';

export function TapeStorageStation() {
  const room = useRoomState();
  const reducedMotion = usePrefersReducedMotion();
  const { tape, reels } = room;

  const [dragReady, setDragReady] = useState(false);
  const [dropActive, setDropActive] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [loadedMsg, setLoadedMsg] = useState<string | null>(null);

  const canStore = tape !== null;

  const doStore = () => {
    if (!canStore) return;
    const reel = room.storeReel();
    setDropActive(false);
    setLoadedMsg(null);
    if (reel) {
      room.pulse('tapeStorage', 'store', 900);
      room.pulse('tape', 'rewind', 1600);
      room.addLog(`Tape drive → Tape storage: filed a reel ("${short(reel.message)}")`);
    }
  };

  const doLoad = (id: string, message: string) => {
    room.loadReel(id);
    setConfirmDelete(null);
    setLoadedMsg(message);
    room.pulse('tapeStorage', 'load', 900);
    room.pulse('tape', 'rewind', 1600);
    room.pulse('cpu', 'busy', 1600);
    room.addLog(`Tape storage → Tape drive → CPU memory: loaded "${short(message)}"`);
  };

  const doDelete = (id: string, message: string) => {
    room.deleteReel(id);
    setConfirmDelete(null);
    room.pulse('tapeStorage', 'delete', 900);
    room.addLog(`Tape storage: threw away a reel ("${short(message)}")`);
  };

  return (
    <div className="tape-storage-station">
      {loadedMsg && (
        <div className="notice notice--success" role="status">
          <Check size={16} aria-hidden="true" />
          <span>
            Mounted on the tape drive and read into memory. You can print it,
            punch it out as cards, or wind it again.
          </span>
          <button type="button" className="link-btn" onClick={() => room.setFocusedId('tape')}>
            Go to the tape drive
          </button>
        </div>
      )}
      {/* The pending reel (just wound at the drive), draggable onto the rack. */}
      {canStore ? (
        <div className="tape-storage-station__pending">
          <p className="tape-storage-station__pending-text">
            The reel on the tape drive (<strong>{tape!.message || '(blank)'}</strong>)
            can be filed here. Drag it onto the rack, or press Store.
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
          a reel you can file here. Tap a filed reel to load it back onto the
          drive.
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
              <li key={reel.id} className="tape-rack__item">
                <motion.button
                  type="button"
                  className="tape-rack__reel"
                  onClick={() => doLoad(reel.id, reel.message)}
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
                {confirmDelete === reel.id ? (
                  <span className="tape-rack__confirm">
                    <button
                      type="button"
                      className="icon-btn icon-btn--danger"
                      onClick={() => doDelete(reel.id, reel.message)}
                      aria-label={`Yes, delete reel ${reel.message}`}
                    >
                      <Check size={16} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => setConfirmDelete(null)}
                      aria-label="Keep this reel"
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setConfirmDelete(reel.id)}
                    aria-label={`Delete reel ${reel.message || '(blank)'}`}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function short(s: string): string {
  return s.length > 24 ? `${s.slice(0, 23)}…` : s;
}

function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}
