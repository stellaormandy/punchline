/**
 * IntroSplash.tsx — the opening animation (about 6 seconds, skippable).
 *
 * 1. A white room with no machines visible. The word "punchline" types out one
 *    letter at a time in exactly the room's title place (same font, size and
 *    position as the CPU wordmark), with a thin blinking blue cursor after the
 *    last letter.
 * 2. When the word is complete the cursor fades and a blue data arrow draws out
 *    from the CPU along the existing data path (the same FLOW_ARROWS routes the
 *    room uses). Each machine fades and scales in softly as the arrow reaches
 *    it, following the "wake up along the data path" order.
 * 3. The arrows fade back to their normal resting colour and the overlay fades
 *    out, revealing the finished room underneath.
 *
 * Exact placement: the splash is an SVG that uses the SAME viewBox as the
 * room's home camera and reuses the room's scene layout, so the title and every
 * machine line up pixel-for-pixel with the room underneath.
 *
 * Skippable with any click, tap or key. Under reduced motion it renders nothing
 * and finishes immediately, so the finished room shows at once.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion, type TargetAndTransition } from 'framer-motion';
import {
  HOME_REGION,
  HOME_REGION_MOBILE,
  SCENE,
  SCENE_MOBILE,
  arrowGeometry,
  frameRegion,
  roundedPath,
  viewBoxString,
  type ArrowGeometry,
} from '../lib/sceneLayout.js';
import { FLOW_ARROWS, FLOW_ARROWS_MOBILE, type StationId } from '../lib/stations.js';
import { STATION_ILLUSTRATIONS } from './illustrations/index.js';
import { usePrefersReducedMotion } from './usePrefersReducedMotion.js';
import { playPunchClick } from '../lib/sound.js';
import './IntroSplash.css';

/** Below this viewport width the intro uses the phone room arrangement. */
const MOBILE_BREAKPOINT = 768;

const WORD = 'punchline';

/** Timeline (seconds). */
/** Each letter of the title types in this far apart. */
const LETTER_GAP = 0.15;
/** Time the whole word takes to type. */
const TYPE = WORD.length * LETTER_GAP;
/** Pause after the word is complete, cursor blinking, before the arrow starts. */
const AFTER_TYPE = 0.7;
/** Each hop of the data arrow to the next machine takes this long. */
const HOP = 0.28;
/** Once every machine is awake, the glowing path holds this long before fading. */
const HOLD = 0.6;
/** The overlay cross-fades to the finished room over this long. */
const FADE = 0.7;

const FLOW_BLUE = '#1d49a7';

export interface IntroSplashProps {
  /** Called once the intro has finished (or was skipped / not shown). */
  onDone(): void;
  /** Called when the intro starts fading into the room. */
  onFadeStart?(): void;
}

interface Hop {
  /** The arrow drawn for this hop, oriented from the woken machine outward. */
  points: { x: number; y: number }[];
  dotted: boolean;
  /** The machine this hop wakes up. */
  wakes: StationId;
}

/**
 * Build the "wake up along the data path" sequence: a breadth-first spanning
 * tree of the flow graph rooted at the CPU. Each hop carries the arrow to draw
 * (oriented so it leaves the already-woken machine) and the machine it wakes.
 * The CPU wakes first (no hop); every other machine wakes once, in BFS order,
 * which matches the room's existing data-path order.
 */
function wakeSequence(geometry: readonly ArrowGeometry[]): { root: StationId; hops: Hop[] } {
  const root: StationId = 'cpu';
  const woken = new Set<StationId>([root]);
  const hops: Hop[] = [];
  let frontier: StationId[] = [root];
  while (frontier.length > 0) {
    const next: StationId[] = [];
    for (const node of frontier) {
      // Every connector touching this node whose other end is still asleep.
      for (const a of geometry) {
        const other = a.from === node ? a.to : a.to === node ? a.from : null;
        if (!other || woken.has(other)) continue;
        woken.add(other);
        next.push(other);
        // Orient the arrow so it leaves `node` (the woken machine) toward `other`.
        const points = a.from === node ? a.points : [...a.points].reverse();
        hops.push({ points, dotted: a.dotted, wakes: other });
      }
    }
    frontier = next;
  }
  return { root, hops };
}

export function IntroSplash({ onDone, onFadeStart }: IntroSplashProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [phase, setPhase] = useState<'type' | 'flow' | 'fade'>('type');
  const doneRef = useRef(false);
  const fadeStartRef = useRef(onFadeStart);
  fadeStartRef.current = onFadeStart;

  const finish = useMemo(
    () => () => {
      if (doneRef.current) return;
      doneRef.current = true;
      onDone();
    },
    [onDone],
  );

  // Same camera, scene and flow graph as the room's home view (phone-aware,
  // computed once at mount), so everything lines up with the room underneath.
  const { frame, scene, word, hops, root } = useMemo(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth || 1440 : 1440;
    const vh = typeof window !== 'undefined' ? window.innerHeight || 900 : 900;
    const isPhone = typeof window !== 'undefined' && window.innerWidth < MOBILE_BREAKPOINT;
    const sc = isPhone ? SCENE_MOBILE : SCENE;
    const region = isPhone ? HOME_REGION_MOBILE : HOME_REGION;
    const arrows = isPhone ? FLOW_ARROWS_MOBILE : FLOW_ARROWS;
    const geometry = arrowGeometry(sc, arrows);
    const w = sc.find((s) => s.id === 'cpu')?.wordmarkPos ?? { x: 0, y: 0 };
    const seq = wakeSequence(geometry);
    return { frame: frameRegion(region, vw, vh), scene: sc, word: w, hops: seq.hops, root: seq.root };
  }, []);
  const viewBox = viewBoxString(frame);

  // When each machine wakes (seconds from the start of the flow phase): the
  // CPU is awake from the start; every other machine wakes as its hop draws.
  const wakeAt = useMemo(() => {
    const at = new Map<StationId, number>();
    at.set(root, 0);
    hops.forEach((h, i) => at.set(h.wakes, (i + 1) * HOP));
    return at;
  }, [hops, root]);
  const flowDuration = (hops.length + 1) * HOP + HOLD;

  // Measure the title so the blinking cursor sits just after the last letter.
  const textRef = useRef<SVGTextElement | null>(null);
  const [letters, setLetters] = useState<number[] | null>(null);
  const [wordEnd, setWordEnd] = useState<number>(word.x + 120);
  // The title's font size in scene units (read from the CSS, so it follows any
  // media query). The cursor is sized from it so it matches the letters on
  // every device.
  const [fontSize, setFontSize] = useState<number>(122);
  useLayoutEffect(() => {
    const measure = () => {
      const el = textRef.current;
      if (!el) return;
      const fs = parseFloat(window.getComputedStyle(el).fontSize);
      if (Number.isFinite(fs) && fs > 0) setFontSize(fs);
      if (typeof el.getStartPositionOfChar !== 'function') return;
      try {
        setLetters(Array.from(WORD, (_, i) => el.getStartPositionOfChar(i).x));
        if (typeof el.getEndPositionOfChar === 'function') {
          setWordEnd(el.getEndPositionOfChar(WORD.length - 1).x);
        }
      } catch {
        /* keep the estimate */
      }
    };
    measure();
    void document.fonts?.ready.then(measure);
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // How many letters have typed in so far (drives both the letters and the
  // cursor position while typing).
  const [typed, setTyped] = useState(0);

  // A soft punch click for each letter as it types in.
  useEffect(() => {
    if (reducedMotion) return;
    const timers = Array.from(WORD, (_, i) =>
      window.setTimeout(() => {
        setTyped(i + 1);
        playPunchClick();
      }, i * LETTER_GAP * 1000),
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [reducedMotion]);

  // Skip under reduced motion.
  useEffect(() => {
    if (reducedMotion) finish();
  }, [reducedMotion, finish]);

  // Run the timeline: type → flow → fade → done.
  useEffect(() => {
    if (reducedMotion) return;
    const toFlow = window.setTimeout(() => setPhase('flow'), (TYPE + AFTER_TYPE) * 1000);
    const toFade = window.setTimeout(() => {
      setPhase('fade');
      fadeStartRef.current?.();
    }, (TYPE + AFTER_TYPE + flowDuration) * 1000);
    const toDone = window.setTimeout(finish, (TYPE + AFTER_TYPE + flowDuration + FADE) * 1000);
    return () => {
      window.clearTimeout(toFlow);
      window.clearTimeout(toFade);
      window.clearTimeout(toDone);
    };
  }, [reducedMotion, finish, flowDuration]);

  // Any key skips.
  useEffect(() => {
    const onKey = () => finish();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finish]);

  if (reducedMotion) return null;

  const typing = phase === 'type';
  // Cursor x: after the last typed letter while typing, after the whole word
  // once complete.
  const cursorX = typing
    ? letters && typed > 0
      ? (letters[typed] ?? wordEnd)
      : letters?.[0] ?? word.x
    : wordEnd;
  // Cursor spans ascender to baseline (like the "l" and "h"), with a little
  // gap after the last letter, all proportional to the title's font size.
  const cursorH = fontSize * 0.78;
  const cursorW = Math.max(2, fontSize * 0.035);
  const cursorGap = fontSize * 0.06;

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
          {/* Soft blue glow under the data arrow while it draws. */}
          <filter
            id="intro-glow"
            filterUnits="userSpaceOnUse"
            x={frame.x - 200}
            y={frame.y - 200}
            width={frame.w + 400}
            height={frame.h + 400}
          >
            <feGaussianBlur stdDeviation="8" />
          </filter>
        </defs>
        {/* Machines, hidden until the data arrow reaches them, then fading and
            scaling in softly (0.96 → 1). The CPU is awake from the start. */}
        {scene.map((s) => {
          const Illustration = STATION_ILLUSTRATIONS[s.id];
          const delay = wakeAt.get(s.id);
          const awake = phase !== 'type' && delay !== undefined;
          return (
            <motion.g
              key={s.id}
              style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={awake ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.96 }}
              transition={{ duration: HOP * 1.4, delay: awake ? delay : 0, ease: 'easeOut' }}
            >
              <svg
                x={s.drawn.x}
                y={s.drawn.y}
                width={s.drawn.w}
                height={s.drawn.h}
                aria-hidden="true"
              >
                <Illustration />
              </svg>
              <text
                className="room__label"
                x={s.labelPos.x}
                y={s.labelPos.y}
                textAnchor="middle"
              >
                {s.label}
              </text>
            </motion.g>
          );
        })}

        {/* The blue data arrow, drawing hop by hop from the CPU along the data
            path, then fading back to the arrows' resting grey. */}
        {phase !== 'type' &&
          hops.map((h, i) => (
            <FlowHop
              key={i}
              points={h.points}
              dotted={h.dotted}
              delay={i * HOP}
              resting={phase === 'fade'}
            />
          ))}

        {/* Measured, invisible reference copy of the title (for letter + cursor
            positions). */}
        <text
          ref={textRef}
          className="room__wordmark"
          x={word.x}
          y={word.y}
          textAnchor="middle"
          opacity={0}
        >
          {WORD}
        </text>

        {/* The title, typed in one letter at a time in the room's title place. */}
        {letters?.slice(0, typing ? typed : WORD.length).map((lx, i) => (
          <text key={i} className="room__wordmark room__wordmark-letter" x={lx} y={word.y}>
            {WORD[i]}
          </text>
        ))}

        {/* Thin blinking blue cursor after the last letter; fades when the word
            is complete and the data arrow begins. */}
        <motion.rect
          className="intro-splash__cursor"
          x={cursorX + cursorGap}
          y={word.y - fontSize * 0.72}
          width={cursorW}
          height={cursorH}
          rx={cursorW / 2}
          fill={FLOW_BLUE}
          animate={{ opacity: typing ? [1, 1, 0, 0, 1] : 0 }}
          transition={
            typing
              ? { duration: 1, repeat: Infinity, ease: 'linear' }
              : { duration: FADE * 0.5, ease: 'easeOut' }
          }
        />
      </svg>
      <span className="visually-hidden">Loading Punchline</span>
    </motion.div>
  );
}

const RESTING_GREY = '#B4B4B4';
const DOTTED_DASH = '2 12';

/**
 * One hop of the data arrow: a blue line that draws itself from the woken
 * machine toward the next one (animated stroke dash), then fades to the arrows'
 * resting grey once the whole path is done.
 */
function FlowHop({
  points,
  dotted,
  delay,
  resting,
}: {
  points: { x: number; y: number }[];
  dotted: boolean;
  delay: number;
  resting: boolean;
}) {
  const d = roundedPath(points);
  // Approximate length of the polyline, so the line can draw itself with a
  // moving stroke dash (motion's `pathLength` trips a TS union blow-up on
  // `motion.path`, so we animate `strokeDashoffset` by hand instead).
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y);
  }
  len = Math.max(len, 1);
  // When resting, show a dotted line as the room does; otherwise draw solid.
  const restDash = dotted ? DOTTED_DASH : 'none';
  const animate: TargetAndTransition = {
    strokeDashoffset: 0,
    opacity: 1,
    stroke: resting ? RESTING_GREY : FLOW_BLUE,
    strokeDasharray: resting ? restDash : `${len} ${len}`,
  };
  const draw = { duration: HOP, delay, ease: 'easeInOut' } as const;
  return (
    <g>
      {/* Glow: a wide blurred copy of the line that draws with it, then fades
          away when the path settles to its resting grey. */}
      <motion.path
        d={d}
        fill="none"
        stroke={FLOW_BLUE}
        strokeWidth={14}
        strokeLinecap="round"
        strokeLinejoin="round"
        filter="url(#intro-glow)"
        initial={{ strokeDashoffset: len, opacity: 0 }}
        animate={{ strokeDashoffset: 0, opacity: resting ? 0 : 0.7 }}
        style={{ strokeDasharray: `${len} ${len}` }}
        transition={{
          strokeDashoffset: draw,
          opacity: resting ? { duration: FADE * 0.6 } : { duration: HOP * 0.4, delay },
        }}
      />
    <motion.path
      d={d}
      fill="none"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      initial={{
        strokeDashoffset: len,
        opacity: 0,
        stroke: FLOW_BLUE,
        strokeDasharray: `${len} ${len}`,
      }}
      animate={animate}
      transition={{
        strokeDashoffset: draw,
        opacity: { duration: HOP * 0.4, delay },
        stroke: { duration: FADE * 0.6 },
        strokeDasharray: { duration: 0, delay: resting ? FADE * 0.3 : 0 },
      }}
    />
    </g>
  );
}
