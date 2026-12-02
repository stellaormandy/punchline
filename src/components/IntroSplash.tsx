/**
 * IntroSplash.tsx — the opening animation.
 *
 * When the app opens, a reel of magnetic tape rolls from left to right across
 * the middle of the screen, unrolling a strip of tape behind it, and the word
 * "punchline" appears on the tape as it passes. Then the tape and the white
 * cover fade away, revealing the room with the same "punchline" title in
 * exactly the same place.
 *
 * Exact placement: the splash is an SVG that uses the SAME viewBox as the
 * room's home camera and draws the word with the same class and anchor as the
 * room's CPU wordmark, so the word lines up pixel-for-pixel with the title
 * underneath.
 *
 * Skippable with any click, tap or key. Not shown at all under reduced motion.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { HOME_REGION, SCENE, frameRegion, viewBoxString } from '../lib/sceneLayout.js';
import { usePrefersReducedMotion } from './usePrefersReducedMotion.js';
import './IntroSplash.css';

/** Timeline (seconds). */
const REEL_IN = 0.25;
const ROLL = 1.15;
const HOLD = 0.35;
const FADE = 0.45;

const TAPE = '#E4CFB4';
const TAPE_EDGE = '#B4B4B4';
const REEL = '#1B1A18';
const HUB = '#F8F7F2';

export interface IntroSplashProps {
  /** Called once the intro has finished (or was skipped / not shown). */
  onDone(): void;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function IntroSplash({ onDone }: IntroSplashProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [phase, setPhase] = useState<'roll' | 'fade'>('roll');
  const doneRef = useRef(false);
  const textRef = useRef<SVGTextElement | null>(null);

  const finish = useMemo(
    () => () => {
      if (doneRef.current) return;
      doneRef.current = true;
      onDone();
    },
    [onDone],
  );

  // Same camera as the room's home view.
  const viewBox = useMemo(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth || 1440 : 1440;
    const vh = typeof window !== 'undefined' ? window.innerHeight || 900 : 900;
    return viewBoxString(frameRegion(HOME_REGION, vw, vh));
  }, []);

  const word = SCENE.find((s) => s.id === 'cpu')?.wordmarkPos ?? { x: 0, y: 0 };

  // Measure the word so the tape fits it. Falls back to an estimate when the
  // browser can't measure (e.g. in tests).
  const [box, setBox] = useState<Box>(() => ({
    x: word.x - 140,
    y: word.y - 44,
    w: 280,
    h: 56,
  }));
  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el || typeof el.getBBox !== 'function') return;
    try {
      const b = el.getBBox();
      if (b.width > 0) setBox({ x: b.x, y: b.y, w: b.width, h: b.height });
    } catch {
      /* keep the estimate */
    }
  }, []);

  // Skip under reduced motion.
  useEffect(() => {
    if (reducedMotion) finish();
  }, [reducedMotion, finish]);

  // Run the timeline.
  useEffect(() => {
    if (reducedMotion) return;
    const t1 = window.setTimeout(() => setPhase('fade'), (REEL_IN + ROLL + HOLD) * 1000);
    const t2 = window.setTimeout(finish, (REEL_IN + ROLL + HOLD + FADE) * 1000);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [reducedMotion, finish]);

  // Any key skips.
  useEffect(() => {
    const onKey = () => finish();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finish]);

  if (reducedMotion) return null;

  // Tape strip sits behind the letters, a little taller and wider than the word.
  const padX = box.h * 0.6;
  const tape = {
    x: box.x - padX,
    y: box.y + box.h * 0.12,
    w: box.w + padX * 2,
    h: box.h * 0.86,
  };
  const reelR = tape.h * 0.95;
  const reelCy = tape.y + tape.h / 2;
  const startX = tape.x;
  const endX = tape.x + tape.w;
  const roll = { duration: ROLL, delay: REEL_IN, ease: [0.45, 0, 0.25, 1] as const };

  return (
    <motion.div
      className="intro-splash room-scope"
      data-testid="intro-splash"
      aria-hidden="true"
      onClick={finish}
      initial={{ opacity: 1 }}
      animate={{ opacity: phase === 'fade' ? 0 : 1 }}
      transition={{ duration: FADE, ease: 'easeOut' }}
    >
      <svg
        className="intro-splash__scene"
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid meet"
        width="100%"
        height="100%"
      >
        <defs>
          <clipPath id="intro-reveal">
            <motion.rect
              x={startX}
              y={tape.y - reelR * 2}
              height={tape.h + reelR * 4}
              initial={{ width: 0 }}
              animate={{ width: tape.w }}
              transition={roll}
            />
          </clipPath>
        </defs>

        {/* Tape strip + word, revealed left to right behind the reel. */}
        <g clipPath="url(#intro-reveal)">
          <motion.g
            initial={{ opacity: 1 }}
            animate={{ opacity: phase === 'fade' ? 0 : 1 }}
            transition={{ duration: FADE * 0.6 }}
          >
            <rect x={tape.x} y={tape.y} width={tape.w} height={tape.h} rx={6} fill={TAPE} />
            <rect x={tape.x} y={tape.y + 4} width={tape.w} height={2} fill={TAPE_EDGE} opacity={0.6} />
            <rect
              x={tape.x}
              y={tape.y + tape.h - 6}
              width={tape.w}
              height={2}
              fill={TAPE_EDGE}
              opacity={0.6}
            />
          </motion.g>
          <text
            ref={textRef}
            className="room__wordmark"
            x={word.x}
            y={word.y}
            textAnchor="middle"
          >
            punchline
          </text>
        </g>

        {/* The reel: rolls from the left end to the right end, spinning. */}
        <motion.g
          initial={{ x: startX, opacity: 0, scale: 0.6 }}
          animate={{
            x: endX,
            opacity: phase === 'fade' ? 0 : [0, 1, 1, 0],
            scale: 1,
          }}
          transition={{
            x: roll,
            scale: { duration: REEL_IN, ease: 'easeOut' },
            opacity:
              phase === 'fade'
                ? { duration: 0.1 }
                : { duration: REEL_IN + ROLL + 0.2, times: [0, 0.15, 0.85, 1] },
          }}
        >
          <motion.g
            className="intro-splash__reel"
            initial={{ rotate: 0 }}
            animate={{ rotate: 540 }}
            transition={roll}
          >
            <circle cx={0} cy={reelCy} r={reelR} fill={REEL} />
            <circle cx={0} cy={reelCy} r={reelR * 0.78} fill="none" stroke={TAPE} strokeWidth={reelR * 0.18} />
            {[0, 60, 120].map((deg) => (
              <rect
                key={deg}
                x={-reelR * 0.06}
                y={reelCy - reelR * 0.7}
                width={reelR * 0.12}
                height={reelR * 1.4}
                rx={reelR * 0.06}
                fill={TAPE_EDGE}
                transform={`rotate(${deg} 0 ${reelCy})`}
              />
            ))}
            <circle cx={0} cy={reelCy} r={reelR * 0.28} fill={HUB} />
          </motion.g>
        </motion.g>
      </svg>
      <span className="visually-hidden">Loading Punchline</span>
    </motion.div>
  );
}
