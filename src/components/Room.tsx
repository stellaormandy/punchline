/**
 * Room.tsx — the computer room (Requirement 1).
 *
 * The room is ONE inline `<svg class="room__scene">`. Every machine
 * illustration, label, the CPU's "punchline" wordmark, and every data-flow
 * arrow live inside it in the same world coordinate space, so nothing can
 * drift apart.
 *
 * The "camera" is the svg's `viewBox`:
 *  - Home_View: frames `HOME_REGION` (zoomed in on the CPU, with the outer
 *    machines partly in frame), matched to the screen's aspect ratio so it is
 *    never letterboxed.
 *  - Focus_Mode: clicking a machine (or Enter/Space on it) animates the
 *    viewBox to frame that machine, centered in the space left of the info
 *    panel (desktop) or above the bottom sheet (mobile). Clicking blank space,
 *    pressing Escape, or the hidden "Back to room" control returns home.
 *    Clicking another machine while focused moves straight to it.
 *
 * Station info + controls render in an HTML panel OUTSIDE the svg, so they can
 * never squash or clip the machine art.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { motion } from 'framer-motion';
import { RestartButton } from './RestartButton.js';
import { playPunchClick } from '../lib/sound.js';
import { ArrowLeft, ExternalLink, Landmark, Lightbulb } from 'lucide-react';
import { FLOW_ARROWS, FLOW_ARROWS_MOBILE, type FlowArrow, type StationId } from '../lib/stations.js';
import {
  SCENE,
  SCENE_MOBILE,
  MOBILE_HOME_EXTRA,
  withTextScale,
  homeRegion,
  calloutAvoid,
  focusRegionWithCallouts,
  placeCalloutDetail,
  arrowRects,
  nameRect,
  type CalloutDetailGeometry,
  frameRegion,
  layoutCallouts,
  sceneFor,
  viewBoxString,
  type CalloutGeometry,
  CALLOUT_MARKER_W,
  DETAIL_LINE_H,
  type StationLayout,
} from '../lib/sceneLayout.js';
import { STATION_CONTENT } from '../content/stations.js';
import { STATION_ILLUSTRATIONS } from './illustrations/index.js';
import { usePrefersReducedMotion } from './usePrefersReducedMotion.js';
import { FlowArrows } from './FlowArrows.js';
import { KeypunchStation } from './stations/KeypunchStation.js';
import { CardStackStation } from './stations/CardStackStation.js';
import { CardReaderStation } from './stations/CardReaderStation.js';
import { TapeDriveStation } from './stations/TapeDriveStation.js';
import { TapeStorageStation } from './stations/TapeStorageStation.js';
import { CardOutputStation } from './stations/CardOutputStation.js';
import { PrinterStation } from './stations/PrinterStation.js';
import { SorterStation } from './stations/SorterStation.js';
import { CpuStation } from './stations/CpuStation.js';
import { useRoomState } from './RoomStateProvider.js';
import '../styles/room-anim.css';

/** Framer Motion spring for camera moves (when motion is allowed). */
/**
 * "Follow your deck": which arrows light up while a machine works, and
 * whether the data moves against the arrow's drawn direction.
 */
const TRAILS: Record<string, [string, boolean][]> = {
  'keypunch:punch': [['keypunch->stack', false]],
  'reader:read': [
    ['stack->reader', false],
    ['cpu->reader', true],
  ],
  'printer:print': [['cpu->printer', false]],
  'cardOutput:punch': [
    ['cpu->cardOutput', false],
    ['cardOutput->stack', false],
  ],
  'tape:wind': [['tape->cpu', true]],
  'tapeStorage:store': [['tape->tapeStorage', false]],
  'tapeStorage:load': [['tape->tapeStorage', true]],
  'sorter:sort': [['stack->sorter', false]],
};

/**
 * Where to put a tour hint for a machine: above it (or above the CPU's title),
 * else below it, choosing the first spot that doesn't touch an arrow or
 * another machine. Returns the text baseline y.
 */
function tourHintY(
  st: StationLayout,
  hint: string,
  scene: readonly StationLayout[],
  arrows: readonly FlowArrow[],
  preferBelow: boolean,
): number {
  const w = hint.length * 12.5 + 16;
  const cx = st.content.x + st.content.w / 2;
  const above = st.wordmarkPos ? st.wordmarkPos.y - 62 : st.content.y - 14;
  const below = st.labelPos.y;
  const candidates = preferBelow ? [below, above, below + 30, above - 30] : [above, below, above - 30, below + 30];
  const blockers = [
    ...arrowRects(scene, undefined, arrows),
    ...scene.filter((x) => x.id !== st.id).map((x) => x.occupied),
  ];
  const hit = (y: number) => {
    const r = { x: cx - w / 2, y: y - 20, w, h: 26 };
    return blockers.some(
      (b) => r.x < b.x + b.w && r.x + r.w > b.x && r.y < b.y + b.h && r.y + r.h > b.y,
    );
  };
  return candidates.find((y) => !hit(y)) ?? candidates[0]!;
}

/** Gap between machines waking up after the intro (ms). */
const WAKE_STEP_MS = 95;

/** Order of machines along the data path (arrow keys move along it). */
export const FLOW_ORDER: readonly StationId[] = [
  'keypunch',
  'stack',
  'sorter',
  'reader',
  'cpu',
  'printer',
  'cardOutput',
  'tape',
  'tapeStorage',
];

/** Keyboard Tab order of the machines on the home view (data-flow order). */
export const TAB_ORDER: readonly StationId[] = [
  'keypunch',
  'stack',
  'reader',
  'cpu',
  'tape',
  'tapeStorage',
  'cardOutput',
  'printer',
  'sorter',
];

/** Guided first run: where to go next, and what finishes each stop. */
export const TOUR_KEY = 'punchline.tour.v1';
export const TOUR: readonly {
  id: StationId;
  hint: string;
  when: 'focus' | string;
  below?: boolean;
  /** What to do at this machine (shown in the side panel). */
  todo?: string;
}[] = [
  { id: 'keypunch', hint: 'Start here', when: 'punch', todo: 'Type a message (or tap Surprise me), then press Punch it.' },
  { id: 'stack', hint: 'Next: your deck', when: 'focus', below: true },
  { id: 'reader', hint: 'Next: read it', when: 'read', todo: 'Insert your deck from the Card stack (or try the sample deck) to read it.' },
  { id: 'cpu', hint: 'Next: see memory', when: 'focus' },
  { id: 'printer', hint: 'Next: print it', when: 'print', todo: 'Press Print to print your message.' },
];

const CAMERA_SPRING = { type: 'spring', stiffness: 120, damping: 22, mass: 0.9 } as const;

/** Below this width the info panel becomes a bottom sheet. */
const MOBILE_BREAKPOINT = 768;

/** Fallback viewport when the container cannot be measured (e.g. jsdom). */
const FALLBACK_SIZE = { w: 1440, h: 900 };

/** Per-station interactive controls shown in the info panel. */
function stationControls(id: StationId) {
  switch (id) {
    case 'keypunch':
      return <KeypunchStation />;
    case 'stack':
      return <CardStackStation />;
    case 'reader':
      return <CardReaderStation />;
    case 'tape':
      return <TapeDriveStation />;
    case 'tapeStorage':
      return <TapeStorageStation />;
    case 'cardOutput':
      return <CardOutputStation />;
    case 'printer':
      return <PrinterStation />;
    case 'sorter':
      return <SorterStation />;
    case 'cpu':
      return <CpuStation />;
    default:
      return <p className="room__panel-soon">Hands-on controls for this machine are coming soon.</p>;
  }
}

/** Track an element's size in CSS px (falls back when it measures 0). */
function useElementSize<T extends Element>() {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState(FALLBACK_SIZE);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setSize({ w: r.width, h: r.height });
    };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, size };
}

export interface RoomProps {
  scene?: readonly StationLayout[];
  /** False while the intro covers the room; when it turns true the title's
   *  letters pop in one by one. Defaults to true (title shown at once). */
  titleReady?: boolean;
  /** False while the intro covers the room; when it turns true the machines
   *  wake up one by one along the data path. Defaults to true (all shown). */
  awake?: boolean;
}

/**
 * The "punchline" title. When `ready` turns true after the intro, each letter
 * pops in left to right, like being punched, with a soft click.
 */
function Wordmark({ x, y, ready }: { x: number; y: number; ready: boolean }) {
  const ref = useRef<SVGTextElement | null>(null);
  const [letters, setLetters] = useState<{ ch: string; x: number }[] | null>(null);
  const wasReady = useRef(ready);
  const [popping, setPopping] = useState(false);
  const WORD = 'punchline';

  // Measure each letter's position so they can animate on their own.
  useLayoutEffect(() => {
    const measure = () => {
      const el = ref.current;
      if (!el || typeof el.getStartPositionOfChar !== 'function') return;
      try {
        setLetters(Array.from(WORD, (ch, i) => ({ ch, x: el.getStartPositionOfChar(i).x })));
      } catch {
        /* keep the plain title */
      }
    };
    measure();
    // Measure again once the title font has loaded.
    void document.fonts?.ready.then(measure);
  }, [x, y]);

  useEffect(() => {
    if (ready && !wasReady.current) {
      setPopping(true);
      const timers = Array.from(WORD, (_, i) => window.setTimeout(playPunchClick, 90 + i * 70));
      return () => timers.forEach((t) => window.clearTimeout(t));
    }
    wasReady.current = ready;
    return undefined;
  }, [ready]);

  const state = !ready ? ' is-waiting' : popping ? ' is-pop' : '';
  return (
    <g aria-hidden="true">
      <text
        ref={ref}
        className="room__wordmark"
        x={x}
        y={y}
        textAnchor="middle"
        opacity={letters ? 0 : ready ? 1 : 0}
      >
        {WORD}
      </text>
      {letters?.map((l, i) => (
        <text
          key={i}
          className={`room__wordmark room__wordmark-letter${state}`}
          x={l.x}
          y={y}
          style={{ animationDelay: `${i * 70}ms` }}
        >
          {l.ch}
        </text>
      ))}
    </g>
  );
}

export function Room({ scene, titleReady = true, awake = true }: RoomProps) {
  // Wake-up sequence after the intro: machines appear along the data path.
  const [waking, setWaking] = useState(false);
  const wasAwake = useRef(awake);
  useEffect(() => {
    if (awake && !wasAwake.current) {
      wasAwake.current = true;
      setWaking(true);
      const timers = FLOW_ORDER.map((_, i) => window.setTimeout(playPunchClick, 120 + i * WAKE_STEP_MS));
      const done = window.setTimeout(() => setWaking(false), 120 + FLOW_ORDER.length * WAKE_STEP_MS + 700);
      return () => {
        timers.forEach((t) => window.clearTimeout(t));
        window.clearTimeout(done);
      };
    }
    return undefined;
  }, [awake]);
  const reducedMotion = usePrefersReducedMotion();
  // Focus lives in shared room state so stations can send the user to
  // another machine (e.g. "Feed to card reader").
  const room = useRoomState();
  const { focusedId, setFocusedId, activity } = room;
  const busy = Object.keys(activity).length > 0;
  const { ref: roomRef, size } = useElementSize<HTMLDivElement>();
  const isMobile = size.w < MOBILE_BREAKPOINT;

  // The active room arrangement: an injected scene (tests) always wins; else
  // the phone layout below the breakpoint, the desktop layout above it.
  const activeScene = scene ?? (isMobile ? SCENE_MOBILE : SCENE);
  // Phones zoom further in, so callout labels and subtext are drawn larger.
  const textK = isMobile ? 1.7 : 1;
  const activeArrowGraph = isMobile ? FLOW_ARROWS_MOBILE : FLOW_ARROWS;

  const focused = focusedId ? sceneFor(focusedId, activeScene) : null;
  const focusedContent = focusedId ? STATION_CONTENT[focusedId] : null;

  // Callouts for the focused station, resolved to world geometry. Placed so no
  // label box overlaps the machine, its name, or another label box.
  const callouts = useMemo<CalloutGeometry[]>(() => {
    if (!focused || !focusedContent) return [];
    return withTextScale(textK, () =>
      layoutCallouts(focused, focusedContent.callouts, calloutAvoid(focused, activeScene, activeArrowGraph)),
    );
  }, [focused, focusedContent, activeScene, activeArrowGraph, textK]);

  // Which callout's "more info" box is open (one at a time). Closed whenever
  // the focused machine changes.
  const [openCallout, setOpenCallout] = useState<string | null>(null);
  useEffect(() => setOpenCallout(null), [focusedId]);

  // Camera: a viewBox with the screen's aspect ratio. In focus mode it frames
  // the machine AND all its callouts (and any open detail box), so nothing is
  // cut off.
  const viewBox = useMemo(() => {
    if (focusedId === null)
      return frameRegion(homeRegion(activeScene, activeArrowGraph, isMobile ? MOBILE_HOME_EXTRA : {}), size.w, size.h);
    const region = focusRegionWithCallouts(focusedId, callouts, activeScene);
    if (isMobile) {
      const sheet = Math.round(size.h * 0.58);
      return frameRegion(region, size.w, size.h, { x: 0, y: 0, w: size.w, h: size.h - sheet });
    }
    const panel = Math.min(Math.max(size.w * 0.38, 360), 560) + 32;
    return frameRegion(region, size.w, size.h, { x: 0, y: 0, w: size.w - panel, h: size.h });
  }, [focusedId, callouts, activeScene, activeArrowGraph, size, isMobile]);

  // The part of the scene the user can actually see (left of the info panel on
  // desktop, above the bottom sheet on mobile), in world coordinates.
  const visible = useMemo(() => {
    const k = viewBox.w / size.w; // world px per screen px
    if (focusedId === null) return { x: viewBox.x, y: viewBox.y, w: viewBox.w, h: viewBox.h };
    if (isMobile) {
      const sheet = Math.round(size.h * 0.58);
      return { x: viewBox.x, y: viewBox.y, w: viewBox.w, h: (size.h - sheet) * k };
    }
    const panel = Math.min(Math.max(size.w * 0.38, 360), 560) + 32;
    return { x: viewBox.x, y: viewBox.y, w: (size.w - panel) * k, h: viewBox.h };
  }, [viewBox, size, focusedId, isMobile]);

  // The open callout's subtext box: placed in the visible area so the camera
  // never has to move, covering no machine and no other label.
  // Phones: bring the label's text (top of the panel) into view.
  useEffect(() => {
    if (!isMobile || !openCallout) return;
    document.querySelector('.room__panel')?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [isMobile, openCallout]);

  const detail = useMemo<CalloutDetailGeometry | null>(() => {
    // Phones show the label's text at the top of the info panel instead.
    if (!openCallout || !focusedContent || isMobile) return null;
    const c = callouts.find((x) => x.label === openCallout);
    const spec = focusedContent.callouts.find((x) => x.label === openCallout);
    if (!c || !spec) return null;
    const machines = [...activeScene.map((st) => st.occupied), ...activeScene.map(nameRect)];
    const soft = [
      ...callouts.filter((x) => x.label !== openCallout).map((x) => x.box),
      ...arrowRects(activeScene, undefined, activeArrowGraph),
    ];
    const pad = 12;
    const area = { x: visible.x + pad, y: visible.y + pad, w: visible.w - pad * 2, h: visible.h - pad * 2 };
    const own = focused ? [focused.occupied, nameRect(focused)] : [];
    return withTextScale(textK, () => placeCalloutDetail(c, spec.text, machines, area, soft, own));
  }, [openCallout, focusedContent, callouts, activeScene, activeArrowGraph, visible, textK, isMobile]);

  const openStation = useCallback((id: StationId) => setFocusedId(id), [setFocusedId]);
  const goHome = useCallback(() => setFocusedId(null), [setFocusedId]);

  // Escape anywhere returns home.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && focusedId !== null) {
        e.preventDefault();
        if (openCallout) setOpenCallout(null);
        else goHome();
        return;
      }
      // ← / → move along the data path (not while typing).
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      const i = focusedId ? FLOW_ORDER.indexOf(focusedId) : -1;
      const n = FLOW_ORDER.length;
      const next =
        e.key === 'ArrowRight' ? FLOW_ORDER[(i + 1 + n) % n]! : FLOW_ORDER[i <= 0 ? n - 1 : i - 1]!;
      setOpenCallout(null);
      setFocusedId(next);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusedId, goHome, openCallout, setFocusedId]);

  // Any click on the scene that is not on a machine is "blank space".
  const onSceneClick = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (focusedId === null) return;
      const target = e.target;
      if (target instanceof Element && target.closest('.room__station, .room__callout, .room__detail')) return;
      // Blank space closes an open detail box first, then goes home.
      if (openCallout) setOpenCallout(null);
      else goHome();
    },
    [focusedId, goHome, openCallout],
  );

  const onStationKey = useCallback(
    (id: StationId) => (e: ReactKeyboardEvent<SVGGElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openStation(id);
      }
    },
    [openStation],
  );

  // ── Guided first run ──────────────────────────────────────────────────
  const [tourStep, setTourStep] = useState<number>(() => {
    try {
      const v = Number(globalThis.localStorage?.getItem(TOUR_KEY));
      return Number.isFinite(v) ? v : 0;
    } catch {
      return 0;
    }
  });
  useEffect(() => {
    const stop = TOUR[tourStep];
    if (!stop) return;
    const done =
      stop.when === 'focus' ? focusedId === stop.id : activity[stop.id] === stop.when;
    if (!done) return;
    const next = tourStep + 1;
    setTourStep(next);
    try {
      globalThis.localStorage?.setItem(TOUR_KEY, String(next));
    } catch {
      /* ignore */
    }
  }, [tourStep, focusedId, activity]);
  const tourStop = TOUR[tourStep] ?? null;
  const skipTour = useCallback(() => {
    setTourStep(TOUR.length);
    try {
      globalThis.localStorage?.setItem(TOUR_KEY, String(TOUR.length));
    } catch {
      /* ignore */
    }
  }, []);

  const activeArrows = useMemo(() => {
    const m = new Map<string, boolean>();
    for (const [station, kind] of Object.entries(activity)) {
      for (const [key, rev] of TRAILS[`${station}:${kind}`] ?? []) m.set(key, rev);
    }
    return m;
  }, [activity]);

  const transition = reducedMotion ? { duration: 0 } : CAMERA_SPRING;

  return (
    <div
      ref={roomRef}
      className={`room room-scope${isMobile ? ' room--mobile' : ''}`}
      data-busy={busy ? 'true' : undefined}
      data-focused={focusedId ?? 'none'}
      data-wake={!awake ? 'asleep' : waking ? 'waking' : undefined}
    >
      <motion.svg
        className="room__scene"
        role="application"
        aria-label="Punchline room: the computer-room machines"
        initial={false}
        animate={{ viewBox: viewBoxString(viewBox) }}
        transition={transition}
        preserveAspectRatio="xMidYMid meet"
        width="100%"
        height="100%"
        onClick={onSceneClick}
      >
        {/* Arrows first, so they sit behind the machines. */}
        <FlowArrows scene={activeScene} arrows={activeArrowGraph} active={activeArrows} />

        {[...activeScene].sort((a, b) => TAB_ORDER.indexOf(a.id) - TAB_ORDER.indexOf(b.id)).map((s) => {
          const Illustration = STATION_ILLUSTRATIONS[s.id];
          const hit = s.occupied;
          return (
            <g
              key={s.id}
              className={`room__station${focusedId === s.id ? ' is-focused' : ''}`}
              style={{ '--wake-delay': `${120 + Math.max(0, FLOW_ORDER.indexOf(s.id)) * WAKE_STEP_MS}ms` } as React.CSSProperties}
              data-activity={activity[s.id]}
              role="button"
              tabIndex={0}
              aria-label={`Open ${s.label}`}
              aria-current={focusedId === s.id ? 'true' : undefined}
              data-station={s.id}
              data-testid={`station-${s.id}`}
              onClick={(e) => {
                e.stopPropagation();
                openStation(s.id);
              }}
              onKeyDown={onStationKey(s.id)}
            >
              {/* Invisible hit area (also draws the keyboard focus ring). */}
              <rect
                className="room__hit"
                x={hit.x - 16}
                y={hit.y - 16}
                width={hit.w + 32}
                height={hit.h + 32}
                rx={28}
              />
              {s.wordmarkPos && <Wordmark x={s.wordmarkPos.x} y={s.wordmarkPos.y} ready={titleReady} />}
              <svg
                className="room__art"
                data-role="machine"
                x={s.drawn.x}
                y={s.drawn.y}
                width={s.drawn.w}
                height={s.drawn.h}
                aria-hidden="true"
              >
                <Illustration className="room__art-svg" />
              </svg>
              <text
                className={`room__label${s.id === 'cpu' ? ' room__label--cpu' : ''}`}
                data-testid={`station-label-${s.id}`}
                x={s.labelPos.x}
                y={s.labelPos.y}
                textAnchor="middle"
              >
                {s.label}
              </text>
            </g>
          );
        })}

        {/* Guided first run: a grey hint above the next machine to try, with a
            soft pulsing outline (home view only). */}
        {tourStop && (() => {
          const st = activeScene.find((x) => x.id === tourStop.id);
          if (!st) return null;
          const o = st.occupied;
          const topY = tourHintY(st, tourStop.hint, activeScene, activeArrowGraph, !!tourStop.below);
          return (
            <g className="room__tour" data-testid="tour-hint" data-step={tourStop.id}>
              <rect
                className="room__tour-ring"
                x={o.x - 18}
                y={(st.wordmarkPos ? st.content.y : o.y) - 18}
                width={o.w + 36}
                height={(st.wordmarkPos ? st.content.y + st.content.h - st.content.y : st.content.h) + 36}
                rx={26}
              />
              <text
                className="room__start"
                data-testid="start-here"
                x={st.content.x + st.content.w / 2}
                y={topY}
                textAnchor="middle"
              >
                {tourStop.hint}
              </text>
            </g>
          );
        })()}

        {/* Callouts for the focused station: thin grey leader lines to the
            machine parts + short labels in light boxes. Inside the scene SVG so
            they move with the camera. Fade in on focus; static (shown at once)
            under reduced motion. */}
        {focusedId && focusedContent && (
          <CalloutLayer
            key={focusedId}
            callouts={callouts}
            reducedMotion={reducedMotion}
            explanations={Object.fromEntries(
              focusedContent.callouts.map((c) => [c.label, c.text]),
            )}
            openLabel={openCallout}
            onToggle={(label) => setOpenCallout((cur) => (cur === label ? null : label))}
            detail={detail}
            textK={textK}
          />
        )}
      </motion.svg>

      {/* Restart (top-left) and watermark (bottom-left). */}
      <RestartButton onSkipTour={tourStop ? skipTour : undefined} />
      <p className="room__watermark" aria-label="Made by Stella Ormandy, 2026">
        © Stella Ormandy 2026
      </p>

      {focused && focusedContent && (
        <motion.aside
          key={focused.id}
          className="room__panel"
          initial={reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={reducedMotion ? { duration: 0 } : { duration: 0.25 }}
        >
          <section className="room__panel-inner" role="region" aria-label={focused.label}>
            {/* Phones: the open label's extra text, at the top of the panel. */}
            {isMobile && openCallout && (
              <div className="room__panel-subtext" data-testid="panel-subtext" role="status">
                <p>
                  <strong>{openCallout}:</strong>{' '}
                  {focusedContent.callouts.find((c) => c.label === openCallout)?.text}
                </p>
                <button type="button" aria-label="Close" onClick={() => setOpenCallout(null)}>
                  ×
                </button>
              </div>
            )}
            <button
              type="button"
              className="visually-hidden"
              onClick={goHome}
              data-testid="back-to-room"
            >
              <ArrowLeft size={18} aria-hidden="true" />
              <span>Back to room</span>
            </button>
            <h2 className="room__panel-title">{focused.label}</h2>

            {/* The station's main interaction. */}
            <div className="room__panel-controls">{stationControls(focused.id)}</div>

            {/* Guided tour: what to do here, or a button straight to the next machine. */}
            {tourStop && (
              <div className="room__tour-chip" data-testid="tour-chip">
                <span className="room__tour-step">
                  Tour {tourStep + 1} of {TOUR.length}
                </span>
                {tourStop.id === focused.id ? (
                  <span className="room__tour-todo">{tourStop.todo ?? 'Have a look around.'}</span>
                ) : (
                  <button
                    type="button"
                    className="room__tour-next"
                    data-testid="tour-next"
                    onClick={() => openStation(tourStop.id)}
                  >
                    Next: {activeScene.find((x) => x.id === tourStop.id)?.label ?? tourStop.id} →
                  </button>
                )}
                <button type="button" className="room__tour-skip" onClick={skipTour}>
                  Skip tour
                </button>
              </div>
            )}
            {/* How it really worked (plain language, no trademarks). */}
            <p className="room__panel-text">{focusedContent.howItWorked}</p>

            {/* Fun fact. */}
            <p className="room__panel-fact">
              <Lightbulb size={16} aria-hidden="true" />
              <span>
                <strong>Fun fact:</strong> {focusedContent.funFact}
              </span>
            </p>

            {/* Extra history from the Computer History Museum. */}
            {focusedContent.history && (
              <p className="room__panel-history" data-testid="panel-history">
                <Landmark size={16} aria-hidden="true" />
                <span>
                  <strong>History:</strong> {focusedContent.history}
                </span>
              </p>
            )}

            {/* Learn more at the Computer History Museum (new tab). */}
            <p className="room__panel-link">
              <a
                href={focusedContent.learnMore.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Learn more at the Computer History Museum
                <ExternalLink size={14} aria-hidden="true" />
              </a>
            </p>

          </section>
        </motion.aside>
      )}
    </div>
  );
}

/**
 * Draws the focused station's callouts inside the scene SVG: a thin grey leader
 * line from each machine part to a light label box. Fades in on focus; under
 * reduced motion everything appears at once (no fade).
 */
function CalloutLayer({
  callouts,
  reducedMotion,
  explanations,
  openLabel,
  onToggle,
  detail,
  textK = 1,
}: {
  textK?: number;
  callouts: CalloutGeometry[];
  reducedMotion: boolean;
  explanations: Record<string, string>;
  openLabel: string | null;
  onToggle(label: string): void;
  detail: CalloutDetailGeometry | null;
}) {
  return (
    <g className="room__callouts">
      {/* Subtext first, so its thin line sits BEHIND the label boxes. */}
      {detail && (
        <motion.g
          key={`detail-${detail.label}`}
          className="room__detail"
          data-testid="callout-detail"
          data-callout={detail.label}
          role="note"
          aria-label={`${detail.label}: ${detail.lines.join(' ')}`}
          initial={reducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={reducedMotion ? { duration: 0 } : { duration: 0.2 }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Thin arrow from the label to the detail box. */}
          <line
            className="room__detail-arrow"
            x1={detail.from.x}
            y1={detail.from.y}
            x2={detail.to.x}
            y2={detail.to.y}
          />
          <rect
            className="room__detail-box"
            x={detail.box.x}
            y={detail.box.y}
            width={detail.box.w}
            height={detail.box.h}
            rx={7}
          />
          <text className="room__detail-text" x={detail.box.x + 7 * textK} y={detail.box.y + 7 * textK} aria-hidden="true">
            {detail.lines.map((line, i) => (
              <tspan key={i} x={detail.box.x + 7 * textK} dy={(i === 0 ? 9 : DETAIL_LINE_H) * textK}>
                {line}
              </tspan>
            ))}
          </text>
        </motion.g>
      )}
      {callouts.map((c, i) => {
        const open = openLabel === c.label;
        const textX = c.box.x + (c.box.w - CALLOUT_MARKER_W) / 2;
        const textY = c.box.y + c.box.h / 2;
        return (
          <motion.g
            key={c.label}
            className={`room__callout${open ? ' is-open' : ''}`}
            role="button"
            tabIndex={0}
            aria-expanded={open}
            aria-label={`${c.label}: ${open ? 'hide' : 'show'} more about this`}
            onClick={(e) => {
              e.stopPropagation();
              onToggle(c.label);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                onToggle(c.label);
              }
            }}
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={reducedMotion ? { duration: 0 } : { duration: 0.25, delay: i * 0.06 }}
          >
            <title>{`${c.label}: ${explanations[c.label] ?? ''}`}</title>
            {/* Leader line: anchor (on the machine) → elbow (at the box). */}
            <line
              className="room__callout-leader"
              x1={c.anchor.x}
              y1={c.anchor.y}
              x2={c.elbow.x}
              y2={c.elbow.y}
            />
            {/* A small dot right on the machine part. */}
            <circle className="room__callout-dot" cx={c.anchor.x} cy={c.anchor.y} r={3} />
            {/* The label (clickable); grows slightly on hover and when open. */}
            <g className="room__callout-label">
            <rect
              className="room__callout-box"
              data-testid="callout-box"
              data-callout={c.label}
              x={c.box.x}
              y={c.box.y}
              width={c.box.w}
              height={c.box.h}
              rx={6}
            />
            <text
              className="room__callout-text"
              x={textX}
              y={textY}
              textAnchor="middle"
              dominantBaseline="central"
              aria-hidden="true"
            >
              {c.label}
            </text>
            </g>
          </motion.g>
        );
      })}

    </g>
  );
}
