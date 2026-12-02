/**
 * IntroSplash.tsx — the opening animation.
 *
 * When the app opens, a reel of magnetic tape rolls along the "floor" from left
 * to right under the title, leaving a thin black line of tape behind it (seen
 * edge-on), and the word "punchline" appears above the tape as it passes. Then the tape and the white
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
import { HOME_REGION, HOME_REGION_MOBILE, SCENE, SCENE_MOBILE, frameRegion, viewBoxString } from '../lib/sceneLayout.js';
import { usePrefersReducedMotion } from './usePrefersReducedMotion.js';
import { playPunchClick } from '../lib/sound.js';
import './IntroSplash.css';

/** Below this viewport width the intro uses the phone room arrangement. */
const MOBILE_BREAKPOINT = 768;

/** Timeline (seconds). */
const REEL_IN = 0.25;
const ROLL = 1.2;
/** Each title letter punches in this far apart, once the tape stops. */
const LETTER_GAP = 0.07;
const LETTERS = 9 * LETTER_GAP + 0.15;
/** The reel hops up to become the dot on the i. */
const HOP = 0.5;
const HOLD = LETTERS + HOP + 0.3;
/** The reel shrinks as it pays out tape (to this fraction of its size). */
const UNSPOOLED = 0.78;
const FADE = 0.45;

const TAPE_LINE = '#48484c';
const TAPE_THICK = 3;
const REEL = '#1B1A18';
const REEL_RIM = '#E4CFB4';
const SPOKE = '#B4B4B4';
const HUB = '#F8F7F2';

export interface IntroSplashProps {
  /** Called once the intro has finished (or was skipped / not shown). */
  onDone(): void;
  /** Called when the intro starts fading into the room (title letters pop then). */
  onFadeStart?(): void;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function IntroSplash({ onDone, onFadeStart }: IntroSplashProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [phase, setPhase] = useState<'roll' | 'fade'>('roll');
  const doneRef = useRef(false);
  const fadeStartRef = useRef(onFadeStart);
  fadeStartRef.current = onFadeStart;
  const textRef = useRef<SVGTextElement | null>(null);

  const finish = useMemo(
    () => () => {
      if (doneRef.current) return;
      doneRef.current = true;
      onDone();
    },
    [onDone],
  );

  // Same camera as the room's home view (phone-aware, computed once at mount).
  const { frame, word } = useMemo(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth || 1440 : 1440;
    const vh = typeof window !== 'undefined' ? window.innerHeight || 900 : 900;
    const isPhone = typeof window !== 'undefined' && window.innerWidth < MOBILE_BREAKPOINT;
    const region = isPhone ? HOME_REGION_MOBILE : HOME_REGION;
    const scene = isPhone ? SCENE_MOBILE : SCENE;
    const w = scene.find((s) => s.id === 'cpu')?.wordmarkPos ?? { x: 0, y: 0 };
    return { frame: frameRegion(region, vw, vh), word: w };
  }, []);
  const viewBox = viewBoxString(frame);

  // Measure the word so the tape fits it. Falls back to an estimate when the
  // browser can't measure (e.g. in tests).
  const [box, setBox] = useState<Box>(() => ({
    x: word.x - 140,
    y: word.y - 44,
    w: 280,
    h: 56,
  }));
  const [letters, setLetters] = useState<number[] | null>(null);
  const [iDot, setIDot] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
   const measure = () => {
    const el = textRef.current;
    if (!el || typeof el.getBBox !== 'function') return;
    try {
      const b = el.getBBox();
      if (b.width > 0) setBox({ x: b.x, y: b.y, w: b.width, h: b.height });
      if (typeof el.getStartPositionOfChar === 'function') {
        setLetters(Array.from('punchline', (_, i) => el.getStartPositionOfChar(i).x));
      }
      if (typeof el.getExtentOfChar === 'function') {
        const e = el.getExtentOfChar(6); // the "i"
        setIDot({ x: e.x + e.width / 2, y: e.y + e.height * 0.255 });
      }
    } catch {
      /* keep the estimate */
    }
   };
    measure();
    // Measure again once the title font has loaded.
    void document.fonts?.ready.then(measure);
  }, []);

  // A punch click for each letter as it appears.
  useEffect(() => {
    if (reducedMotion) return;
    const start = (REEL_IN + ROLL) * 1000;
    const timers = Array.from('punchline', (_, i) =>
      window.setTimeout(playPunchClick, start + i * LETTER_GAP * 1000 + 60),
    );
    // A last click as the reel lands as the i's dot.
    timers.push(window.setTimeout(playPunchClick, (REEL_IN + ROLL + LETTERS + HOP) * 1000 - 40));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [reducedMotion]);

  // Skip under reduced motion.
  useEffect(() => {
    if (reducedMotion) finish();
  }, [reducedMotion, finish]);

  // Run the timeline.
  useEffect(() => {
    if (reducedMotion) return;
    const t1 = window.setTimeout(() => {
      setPhase('fade');
      fadeStartRef.current?.();
    }, (REEL_IN + ROLL + HOLD) * 1000);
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

  // The tape lies on the "floor" just under the word, seen edge-on as a thin
  // black line. The reel sits on that line and rolls along it, left to right,
  // leaving the tape behind it; the letters appear above the tape as it passes.
  const lineY = word.y + box.h * 0.22;
  const reelR = box.h * 0.28;
  // The tape runs a little past each end of the word: a clean solid line with
  // rounded ends; the reel comes to rest on its right end.
  const padX = box.h * 0.4;
  const tape = { x: box.x - padX, w: box.w + padX * 2 };
  const reelCy = lineY - reelR;
  const startX = tape.x;
  const endX = tape.x + tape.w;
  // Rolling without slipping: turn by distance / radius.
  const spin = ((endX - startX) / reelR) * (180 / Math.PI);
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
              y={box.y - box.h}
              height={box.h * 3}
              initial={{ width: 0 }}
              animate={{ width: tape.w }}
              transition={roll}
            />
          </clipPath>
        </defs>

        {/* Tape line on the floor + the word, revealed left to right behind the reel. */}
        <g clipPath="url(#intro-reveal)">
          <motion.rect
            className="intro-splash__tape"
            x={tape.x}
            y={lineY - TAPE_THICK / 2}
            width={tape.w}
            height={TAPE_THICK}
            rx={TAPE_THICK / 2}
            fill={TAPE_LINE}
            initial={{ opacity: 1 }}
            animate={{ opacity: phase === 'fade' ? 0 : 1 }}
            transition={{ duration: FADE * 0.6 }}
          />
          {/* Measured only (invisible); the letters below punch in one by one
              once the tape stops. */}
          <text
            ref={textRef}
            className="room__wordmark"
            x={word.x}
            y={word.y}
            textAnchor="middle"
            opacity={letters ? 0 : 1}
          >
            punchline
          </text>
        </g>

        {/* Title letters, punched in left to right after the tape stops. */}
        {letters?.map((lx, i) => (
          <text
            key={i}
            className="room__wordmark room__wordmark-letter is-pop"
            x={lx}
            y={word.y}
            style={{ animationDelay: `${Math.round((REEL_IN + ROLL + i * LETTER_GAP) * 1000)}ms` }}
          >
            {'punchline'[i]}
          </text>
        ))}

        {/* The reel rolls from left to right paying out tape (shrinking as it
            unspools), waits while the letters punch in, then hops up and
            shrinks into the dot on the "i". */}
        {(() => {
          const total = REEL_IN + ROLL + LETTERS + HOP;
          const times = [0, REEL_IN / total, (REEL_IN + ROLL) / total, (REEL_IN + ROLL + LETTERS) / total, 1];
          const ease = ['easeOut', [0.45, 0, 0.25, 1], 'linear', [0.5, 0, 0.3, 1]] as const;
          const r = reelR * UNSPOOLED;
          const dot = iDot ?? { x: endX, y: lineY - r };
          const dy = dot.y - (lineY - r);
          const sDot = Math.min(1, (box.h * 0.036) / r);
          return (
            <motion.g
              initial={{ x: startX, y: 0, opacity: 0 }}
              animate={{
                x: [startX, startX, endX, endX, dot.x],
                y: [0, 0, 0, 0, dy],
                opacity: phase === 'fade' ? 0 : [0, 1, 1, 1, 1],
              }}
              transition={
                phase === 'fade'
                  ? { opacity: { duration: FADE * 0.6 } }
                  : { duration: total, times, ease: ease as never }
              }
            >
              {/* Hop: shrink down to the size of the i's dot. */}
              <motion.g
                style={{ originX: 0.5, originY: 0.5 }}
                initial={{ scale: 0.6 }}
                animate={{ scale: [0.6, 1, 1, 1, sDot] }}
                transition={{ duration: total, times, ease: ease as never }}
              >
                {/* Unspool: the reel gets smaller as tape pays out (sits on the line). */}
                <motion.g
                  style={{ originX: 0.5, originY: 1 }}
                  initial={{ scale: 1 }}
                  animate={{ scale: [1, 1, UNSPOOLED, UNSPOOLED, UNSPOOLED] }}
                  transition={{ duration: total, times, ease: ease as never }}
                >
                  <motion.g
                    className="intro-splash__reel"
                    initial={{ rotate: 0 }}
                    animate={{ rotate: [0, 0, spin, spin, spin + 200] }}
                    transition={{ duration: total, times, ease: ease as never }}
                  >
                    <circle cx={0} cy={reelCy} r={reelR} fill={REEL} />
                    <circle cx={0} cy={reelCy} r={reelR * 0.78} fill="none" stroke={REEL_RIM} strokeWidth={reelR * 0.16} />
                    {[0, 60, 120].map((deg) => (
                      <rect
                        key={deg}
                        x={-reelR * 0.06}
                        y={reelCy - reelR * 0.7}
                        width={reelR * 0.12}
                        height={reelR * 1.4}
                        rx={reelR * 0.06}
                        fill={SPOKE}
                        transform={`rotate(${deg} 0 ${reelCy})`}
                      />
                    ))}
                    <circle cx={0} cy={reelCy} r={reelR * 0.28} fill={HUB} />
                  </motion.g>
                </motion.g>
              </motion.g>
            </motion.g>
          );
        })()}
      </svg>
      <span className="visually-hidden">Loading Punchline</span>
    </motion.div>
  );
}
