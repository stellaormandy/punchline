/**
 * TapeDriveStation.tsx — the Tape drive station's controls (Requirement 8, 9).
 *
 * The drive takes the deck currently loaded onto it (put there by the Card
 * reader's "insert", or by loading a stored reel) and, on "Wind to tape",
 * writes it to magnetic tape: the two reels spin in bursts, the vacuum-column
 * tape loop moves, and the message appears as a strip of 7-track dots — one
 * stripe per character. The wound tape becomes a reel that the Tape storage
 * station can file on the rack.
 *
 * Accessibility: "Wind to tape" is a plain button (no drag needed). Under
 * reduced motion the reels and vacuum loop do not animate; the finished 7-track
 * strip is shown immediately (its end state).
 */

import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Archive, CheckCircle2, Disc3 } from 'lucide-react';
import { TAPE_DENSITY_CPI, tapeInches } from '../../lib/machines.js';
import { useRoomState, type WoundTape } from '../RoomStateProvider.js';
import { usePrefersReducedMotion } from '../usePrefersReducedMotion.js';

/** How long winding takes before the tape is confirmed ready (ms). */
const WIND_MS = 4000;

export function TapeDriveStation() {
  const room = useRoomState();
  const reducedMotion = usePrefersReducedMotion();
  const { loadedDeck, tape } = room;

  const [winding, setWinding] = useState(false);
  const [justWound, setJustWound] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  const onWind = () => {
    if (!loadedDeck || winding) return;
    const wound = room.windToTape();
    if (!wound) return;
    setJustWound(false);
    room.addLog(`CPU → Tape drive: writing ${wound.message.length} characters to tape`);
    if (reducedMotion) {
      setJustWound(true);
      return;
    }
    setWinding(true);
    room.pulse('tape', 'wind', WIND_MS);
    room.pulse('cpu', 'busy', WIND_MS);
    timer.current = window.setTimeout(() => {
      setWinding(false);
      setJustWound(true);
    }, WIND_MS);
  };

  return (
    <div className="tape-drive-station">
      {loadedDeck ? (
        <p className="tape-drive-station__loaded" aria-live="polite">
          Loaded: <strong>{loadedDeck.message || '(blank)'}</strong>
        </p>
      ) : (
        <p className="tape-drive-station__empty">
          Nothing is loaded. Read a deck at the Card reader, or load a reel
          from Tape storage, then come back to wind it to tape.
        </p>
      )}

      {/* The reels + vacuum loop, animated here in the panel. */}
      <ReelPair spinning={winding && !reducedMotion} />

      <button
        type="button"
        className="btn btn--primary"
        onClick={onWind}
        disabled={!loadedDeck || winding}
      >
        <Disc3 size={18} aria-hidden="true" />
        {winding ? 'Winding…' : tape ? 'Wind again' : 'Wind to tape'}
      </button>

      {winding && (
        <div className="machine-progress" role="progressbar" aria-label="Winding tape">
          <div className="machine-progress__bar" style={{ animationDuration: `${WIND_MS}ms` }} />
        </div>
      )}

      {tape && (
        <TapeStrip tape={tape} animated={winding && !reducedMotion} durationMs={WIND_MS} />
      )}

      {tape && justWound && !winding && (
        <div className="notice notice--success" role="status">
          <CheckCircle2 size={16} aria-hidden="true" />
          <span>
            Wound to tape: {tape.message.length} characters, about{' '}
            {formatInches(tapeInches(tape.message))} of tape at {TAPE_DENSITY_CPI} characters
            per inch.
          </span>
        </div>
      )}

      {tape && !winding && (
        <button type="button" className="btn btn--secondary" onClick={() => room.setFocusedId('tapeStorage')}>
          <Archive size={18} aria-hidden="true" />
          File this reel at Tape storage
        </button>
      )}
    </div>
  );
}

function formatInches(n: number): string {
  if (n < 0.01) return 'a hair';
  return `${n < 0.1 ? n.toFixed(2) : n.toFixed(1)} inches`;
}

/** Two reels over a vacuum column; spin in bursts while `spinning`. */
function ReelPair({ spinning }: { spinning: boolean }) {
  // "Bursts": alternate fast spin then pause, suggested by a variable spring.
  const spin = spinning
    ? { rotate: [0, 200, 230, 560, 590, 950, 975, 1320, 1440] }
    : { rotate: 0 };
  const transition = spinning
    ? {
        duration: WIND_MS / 1000,
        ease: 'easeInOut' as const,
        times: [0, 0.12, 0.2, 0.36, 0.44, 0.62, 0.7, 0.88, 1],
      }
    : { duration: 0 };
  return (
    <svg
      className="tape-drive-station__reels"
      viewBox="0 0 180 120"
      role="img"
      aria-label="Tape drive reels"
      aria-hidden="true"
    >
      {/* vacuum column */}
      <rect x="78" y="78" width="24" height="40" rx="6" fill="#CAD1D8" />
      <motion.rect
        x="86"
        y="82"
        width="8"
        height="32"
        rx="4"
        fill="#1D49A7"
        animate={spinning ? { y: [82, 92, 82] } : { y: 82 }}
        transition={spinning ? { duration: 0.8, repeat: 4, ease: 'easeInOut' } : { duration: 0 }}
      />
      {[66, 114].map((cx, i) => (
        <motion.g
          key={cx}
          style={{ originX: `${cx}px`, originY: '48px' }}
          animate={spin}
          transition={transition}
        >
          <circle cx={cx} cy={48} r={30} fill={i === 0 ? '#1B1A18' : '#E4CFB4'} />
          <circle cx={cx} cy={48} r={10} fill="#F8F7F2" />
          {[0, 45, 90, 135].map((deg) => {
            const r = (deg * Math.PI) / 180;
            return (
              <line
                key={deg}
                x1={cx - 26 * Math.cos(r)}
                y1={48 - 26 * Math.sin(r)}
                x2={cx + 26 * Math.cos(r)}
                y2={48 + 26 * Math.sin(r)}
                stroke={i === 0 ? '#545454' : '#B4B4B4'}
                strokeWidth={2}
              />
            );
          })}
        </motion.g>
      ))}
    </svg>
  );
}

/** The wound message as a strip of 7-track dots, one stripe per character. */
function TapeStrip({
  tape,
  animated,
  durationMs,
}: {
  tape: WoundTape;
  animated: boolean;
  durationMs: number;
}) {
  // Spread the stripes across the winding time so the tape fills as it winds.
  const step = tape.tracks.length > 0 ? (durationMs / 1000 - 0.3) / tape.tracks.length : 0;
  return (
    <section className="inset-group tape-strip" aria-label="Wound tape, 7-track dot strip">
      <h3 className="tape-strip__title">On tape ({tape.tracks.length} characters)</h3>
      <div className="tape-strip__scroll">
        <div className="tape-strip__grid" role="img" aria-label={`Magnetic tape of: ${tape.message}`}>
          {tape.tracks.map((stripe, ci) => (
            <div key={ci} className="tape-strip__col">
              {stripe.map((on, ri) => (
                <motion.span
                  key={ri}
                  className={`tape-strip__dot${on ? ' is-on' : ''}`}
                  initial={animated ? { opacity: 0, scale: 0.4 } : false}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={
                    animated ? { delay: ci * step, duration: 0.18 } : { duration: 0 }
                  }
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <p className="tape-strip__legend">
        6 data tracks + 1 parity track. One stripe of dots per character, just
        like a column on a card.
      </p>
    </section>
  );
}
