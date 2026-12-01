/**
 * Room.tsx — the single pannable "computer room" canvas.
 *
 * Renders all six stations from the one `StationDef[]` layout constant on a
 * single canvas (Requirement 1.1). The layout is deliberately compact; the
 * initial view is the Home_View — the whole room fit to the viewport at a
 * computed `homeScale` and centred on the "punchline" title (1.2, 1.5) — so
 * most of every (large) machine is visible at once (1.4, 5.5). Directional
 * arrow hints point toward each station while the view rests at Home (1.6).
 *
 * The world transform (`translate3d(x, y, 0) scale(s)`) is driven entirely by
 * the `usePan` hook's live `offset`/`scale`. `usePan` owns drag panning with an
 * elastic rubber-band clamp and the magnetic snap-on-release that settles the
 * view on a station (at `focusScale`) or back on Home (at `homeScale`). The
 * Room learns the settled focus through `usePan`'s `onSnap` callback and keeps
 * its `focusedId` in sync (1.9–1.16).
 *
 * The Room is a small Home_View ↔ Panning ↔ Focused state machine. Three routes
 * return a focused station to the Home_View, all easing to the same Home_View
 * transform:
 *  - a blank-canvas click/tap where the pointer moved < 5 px (a click, not a
 *    drag) — a movement of ≥ 5 px is a pan and never recentres (1.17, 1.18);
 *  - the Escape key (2.4);
 *  - a visually hidden "Back to room" control for keyboard / screen-reader
 *    users, since there is no visible recenter button (2.2, 2.3).
 *
 * Keyboard navigation (Requirement 4): the canvas world element is focusable
 * (`tabIndex=0`) and arrow keys pan it a fixed step via `usePan().panTo` (4.1).
 * The six station tiles form a roving-tabindex group so Tab reaches them once
 * and arrow keys move focus to the spatially nearest station in that direction,
 * easing the view toward whichever station has focus (4.3). Enter on a focused
 * tile opens it, the same as a tap, handled natively by the overview
 * `<button>` (4.2). Under reduced motion every transition is applied instantly
 * (14.6).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ArrowDownRight,
  type LucideIcon,
} from 'lucide-react';
import {
  STATIONS,
  TITLE_POS,
  TITLE_TILE,
  layoutExtent,
  nextStationInDir,
  type NavDir,
  type StationDef,
  type StationDir,
  type StationId,
} from '../lib/stations.js';
import { fitScale, type Offset, type Viewport } from '../lib/pan.js';
import { usePan } from './usePan.js';
import { usePrefersReducedMotion } from './usePrefersReducedMotion.js';
import { StationFrame } from './StationFrame.js';
import { MiniMap } from './MiniMap.js';
import { KeypunchStation } from './stations/KeypunchStation.js';
import { CardStackStation } from './stations/CardStackStation.js';

/**
 * Per-station controls mounted inside a focused StationFrame, keyed by station
 * id. Stations not yet built fall back to a placeholder. The interactive
 * stations are wired in here as their tasks land.
 */
function stationControls(id: StationId) {
  switch (id) {
    case 'keypunch':
      return <KeypunchStation />;
    case 'stack':
      return <CardStackStation />;
    default:
      return (
        <div className="station-placeholder">
          <p className="station-placeholder__text">
            Controls arrive in a later step.
          </p>
        </div>
      );
  }
}

/**
 * Zoom scale applied to the world when a station is focused.
 *
 * Focusing a station must fill the screen with it. The bento tiles are ~360–640
 * world px across; at FOCUS_SCALE a ~560×440 tile is ~900×700 screen px, which
 * comfortably dominates a phone/desktop viewport, and `focusScale > homeScale`
 * holds for every realistic viewport (the home scale tops out around
 * `HOME_MAX_SCALE × HOME_ZOOM = 1.5`, and in practice is well below that on a
 * room this wide). A single constant keeps the zoom model simple per the design.
 */
const FOCUS_SCALE = 1.6;

/**
 * Home-zoom factor applied AFTER `fitScale` to derive the Home_View scale
 * (`homeScale = Fit_Scale × HOME_ZOOM`). The Home_View is intentionally a
 * partially-zoomed, title-centred view at ~1.5× the fit-to-screen scale, so the
 * user drags to explore the rest of the room rather than seeing it all at once
 * (Requirement 1.5, Home_Scale). This factor is applied here, not inside
 * `fitScale`, so the pure fit geometry stays unchanged; `homeScale` MAY exceed
 * 1 and is deliberately NOT clamped (the HOME_MAX_SCALE cap applies only to
 * `fitScale`'s own output, before the ×1.5).
 */
const HOME_ZOOM = 1.5;

/**
 * World-px breathing room added around the layout extent when computing the
 * Home_View fit scale, so the outermost tiles are not clipped at the viewport
 * edges. The bento extent is 1840×1320 world px; FIT_MARGIN ≈ a station
 * half-size, a sensible frame around that box.
 */
const FIT_MARGIN = 360;

/**
 * Cap passed to `fitScale`: its fit-to-viewport output never exceeds 1:1. This
 * bounds the *fit* scale only; the Home_View scale is `Fit_Scale × HOME_ZOOM`
 * and may exceed 1 by design (see HOME_ZOOM).
 */
const HOME_MAX_SCALE = 1;

/**
 * World-px radius around the title that the magnetic snap treats as "Home".
 * Generously large so a release anywhere near the centre settles on Home
 * rather than a station.
 */
const HOME_THRESHOLD = 220;

/** Fixed pan step (world px) for a single arrow-key press (Requirement 4.1). */
const ARROW_STEP = 120;

/** Framer Motion spring used for the zoom transition (motion allowed). */
const ZOOM_SPRING = { type: 'spring', stiffness: 220, damping: 30 } as const;

/** A pointer that moves less than this many px between down and up is a click. */
const CLICK_MOVE_THRESHOLD = 5;

/** Arrow-hint icon for each compass direction (Requirement 1.6). */
const DIR_ARROW: Record<StationDir, LucideIcon> = {
  left: ArrowLeft,
  up: ArrowUp,
  right: ArrowRight,
  down: ArrowDown,
  'top-right': ArrowUpRight,
  'bottom-right': ArrowDownRight,
};

/**
 * Short, plain-language notes about each real 1960s machine. No company names,
 * logos, or trademarks (Requirement 2.6). These are placeholders that the
 * per-station tasks may refine.
 */
const HOW_IT_WORKED: Record<StationId, string> = {
  keypunch:
    'An operator typed at a keypunch, which pressed rectangular holes into stiff paper cards — one card per line of up to 80 characters. Each key press punched the pattern of holes that stood for one letter.',
  reader:
    'A card reader pulled cards through one at a time and shone light at each of the 80 columns. Where a hole let the light through, the machine recorded a punch, turning the pattern back into characters.',
  stack:
    'Programs and data lived as boxes of cards. A rubber band or a sequence number in the last columns kept a deck in order, because dropping a box could scramble the whole thing.',
  tape:
    'Reels of magnetic tape stored far more than cards and could be read back quickly. The reels spun as data was written or read, winding from one reel to the other.',
  printer:
    'A line printer hammered a whole line of characters at once onto continuous fan-fold paper, so results came out as a long printed strip rather than on a screen.',
  sorter:
    'A sorting machine read one column of every card and dropped each card into a bin by its value. Running the deck through once per column put thousands of cards into order.',
};

export interface RoomProps {
  /** The stations to place on the canvas. Defaults to the layout constant. */
  stations?: readonly StationDef[];
}

export function Room({ stations = STATIONS }: RoomProps) {
  const reducedMotion = usePrefersReducedMotion();

  // Track the Room viewport size so the Home_View fit scale and the mini-map
  // viewport rectangle both follow resizes (Requirements 1.5, 3.3). The Room
  // fills the window, so the window inner size is the viewport size.
  const [viewport, setViewport] = useState<Viewport>(() => ({
    width: typeof window === 'undefined' ? 0 : window.innerWidth,
    height: typeof window === 'undefined' ? 0 : window.innerHeight,
  }));
  useEffect(() => {
    const onResize = () =>
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const [focusedId, setFocusedId] = useState<StationId | null>(null);

  const extent = useMemo(() => layoutExtent(stations), [stations]);

  // Home_View scale = the fit-to-viewport scale (the tile extent grown by
  // FIT_MARGIN, capped at 1:1) × HOME_ZOOM, so Home loads partially zoomed in
  // (~1.5× fit) and the user drags to explore (Requirement 1.5). The ×1.5 is
  // applied AFTER fitScale, so `homeScale` may exceed 1 — intentional, not
  // clamped. The home transform centres the title: offset = -TITLE_POS *
  // homeScale (TITLE_POS is the world origin, so this is ≈ {0,0}), which is
  // always inside boundsAt(extent, homeScale) since the extent straddles the
  // origin.
  const homeScale = useMemo(
    () => fitScale(extent, viewport, FIT_MARGIN, HOME_MAX_SCALE) * HOME_ZOOM,
    [extent, viewport],
  );
  const homeOffset = useMemo<Offset>(
    () => ({ x: -TITLE_POS.x * homeScale, y: -TITLE_POS.y * homeScale }),
    [homeScale],
  );

  // The live world transform (drag + snap-on-release easing) comes from usePan;
  // `onSnap` reports the magnetic snap result so focusedId tracks the view.
  const { offset, scale, bind, panTo } = usePan({
    stations,
    titlePos: TITLE_POS,
    extent,
    viewport,
    homeScale,
    focusScale: FOCUS_SCALE,
    homeThreshold: HOME_THRESHOLD,
    reducedMotion,
    onSnap: (id) => setFocusedId(id),
  });

  // Centering offset for a station at `focusScale`: offset = -pos * scale so the
  // station lands at the viewport centre.
  const stationOffset = useCallback(
    (s: StationDef): Offset => ({
      x: -s.pos.x * FOCUS_SCALE,
      y: -s.pos.y * FOCUS_SCALE,
    }),
    [],
  );

  // Ease to a focused station and mark it focused (tap / Enter / mini-map).
  const openStation = useCallback(
    (id: StationId) => {
      const s = stations.find((st) => st.id === id);
      if (!s) return;
      setFocusedId(id);
      panTo(stationOffset(s), FOCUS_SCALE);
    },
    [stations, panTo, stationOffset],
  );

  // Ease back to the Home_View and clear focus (blank-click / Escape / hidden
  // Back_To_Room_Control).
  const goHome = useCallback(() => {
    setFocusedId(null);
    panTo(homeOffset, homeScale);
  }, [panTo, homeOffset, homeScale]);

  // Roving-tabindex group over the station overview tiles: exactly one tile is
  // tabbable (`tabIndex={0}`) at a time and the others are `-1`, so Tab reaches
  // the station group once and arrow keys roam within it (Requirement 4.3).
  const [activeStationIndex, setActiveStationIndex] = useState(0);
  const stationRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // The view rests at the Home_View when no station is focused and the live
  // offset is at (or essentially at) the home offset — that is when we show the
  // directional arrow hints (Requirement 1.6).
  const atHome =
    focusedId === null &&
    Math.abs(offset.x - homeOffset.x) < 1 &&
    Math.abs(offset.y - homeOffset.y) < 1;

  // Focusing a station overview tile makes it the active roving member and eases
  // the view toward that station so the focused station is visible (4.3). We do
  // not change focusedId here (focus-follow vs. open are distinct); the view
  // simply drifts toward the tile the keyboard is on.
  const onStationFocus = useCallback(
    (index: number) => {
      setActiveStationIndex(index);
      if (focusedId !== null) return; // zoomed view owns the transform
      const s = stations[index];
      if (s) panTo({ x: -s.pos.x * homeScale, y: -s.pos.y * homeScale }, homeScale);
    },
    [stations, focusedId, panTo, homeScale],
  );

  // Arrow keys on a focused station move focus to the spatially nearest station
  // in that direction (roving tabindex). We stop propagation so the canvas pan
  // handler does not also pan the view on the same key press.
  const onStationKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
      const dir: NavDir | null =
        e.key === 'ArrowLeft'
          ? 'left'
          : e.key === 'ArrowRight'
            ? 'right'
            : e.key === 'ArrowUp'
              ? 'up'
              : e.key === 'ArrowDown'
                ? 'down'
                : null;
      if (dir === null) return; // let Enter/Space activate the button natively

      e.preventDefault();
      e.stopPropagation();
      const target = nextStationInDir(stations, index, dir);
      if (target === null) return; // nothing that way: keep focus put
      setActiveStationIndex(target);
      stationRefs.current[target]?.focus();
    },
    [stations],
  );

  // World transform target: the live pan offset/scale from usePan, which covers
  // the Home_View, drag + snap-on-release, station zoom, and programmatic panTo.
  const worldAnimate = { x: offset.x, y: offset.y, scale };

  // Spring the zoom when a station is focused and motion is allowed; otherwise
  // (Home_View, panning, reduced motion) apply the transform instantly so the
  // world tracks usePan's live offset with no competing animation (2.4, 14.6).
  const worldTransition =
    focusedId !== null && !reducedMotion ? ZOOM_SPRING : { duration: 0 };

  // Arrow-key panning (Requirement 4.1): pan a fixed step via the clamped panTo
  // so a single press observably moves the view in its direction and stays put.
  const onCanvasKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        goHome();
        return;
      }
      if (focusedId !== null) return; // arrow panning only at Home
      const delta =
        e.key === 'ArrowLeft'
          ? { x: ARROW_STEP, y: 0 }
          : e.key === 'ArrowRight'
            ? { x: -ARROW_STEP, y: 0 }
            : e.key === 'ArrowUp'
              ? { x: 0, y: ARROW_STEP }
              : e.key === 'ArrowDown'
                ? { x: 0, y: -ARROW_STEP }
                : null;
      if (delta === null) return;
      e.preventDefault();
      panTo({ x: offset.x + delta.x, y: offset.y + delta.y }, scale);
    },
    [focusedId, goHome, panTo, offset, scale],
  );

  // Escape anywhere in the Room returns to the Home_View (2.4), even when focus
  // is inside a focused station's panel (so the canvas keydown would not fire).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && focusedId !== null) {
        e.preventDefault();
        goHome();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusedId, goHome]);

  // ----- Blank-canvas click → Home (1.17, 1.18). -----
  //
  // We record the pointer-down screen position on the canvas and, on pointer-up,
  // treat the interaction as a click only if the pointer moved < 5 px (a drag of
  // ≥ 5 px is a pan and must never recentre). A click counts only when it lands
  // on blank room space — the canvas, the world, the title, or an arrow hint —
  // not on a station illustration/button or a focused station's controls panel.
  const pointerDownPos = useRef<Offset | null>(null);

  const isBlankTarget = useCallback((target: EventTarget | null): boolean => {
    if (!(target instanceof Element)) return false;
    // Inside a station tile or its focused panel → not blank room space.
    if (target.closest('.station-frame')) return false;
    return (
      target.closest('.room__canvas') !== null ||
      target.closest('.room__world') !== null ||
      target.closest('.room__title') !== null ||
      target.closest('.room__hints') !== null
    );
  }, []);

  const onCanvasPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      pointerDownPos.current = { x: e.clientX, y: e.clientY };
      bind.onPointerDown?.(e);
    },
    [bind],
  );

  const onCanvasPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      bind.onPointerUp?.(e);
      const start = pointerDownPos.current;
      pointerDownPos.current = null;
      if (!start) return;
      const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
      // A drag of ≥ 5 px is a pan, handled by usePan's snap-on-release (1.18).
      if (moved >= CLICK_MOVE_THRESHOLD) return;
      // A click on blank room space returns to the Home_View (1.17).
      if (focusedId !== null && isBlankTarget(e.target)) goHome();
    },
    [bind, focusedId, isBlankTarget, goHome],
  );

  const onCanvasPointerCancel = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      pointerDownPos.current = null;
      bind.onPointerCancel?.(e);
    },
    [bind],
  );

  return (
    <div className="room room-scope" data-focused={focusedId ?? 'none'}>
      <div
        className="room__canvas"
        role="application"
        aria-label="Punchline room: pan to explore the machines"
        tabIndex={0}
        onKeyDown={onCanvasKeyDown}
        style={bind.style}
        onPointerDown={onCanvasPointerDown}
        onPointerMove={bind.onPointerMove}
        onPointerUp={onCanvasPointerUp}
        onPointerCancel={onCanvasPointerCancel}
      >
        <motion.div
          className="room__world"
          animate={worldAnimate}
          transition={worldTransition}
          initial={false}
        >
          {/* Centre title — a bento tile rendered at TITLE_TILE's rect (world
              px top-left + size), holding the directional arrow hints. */}
          <div
            className="room__title room__tile"
            style={{
              left: TITLE_TILE.x,
              top: TITLE_TILE.y,
              width: TITLE_TILE.w,
              height: TITLE_TILE.h,
            }}
          >
            <span className="room__title-text">punchline</span>
            {atHome && (
              <ul className="room__hints" aria-label="Directions to the machines">
                {stations.map((s) => {
                  const Arrow = DIR_ARROW[s.dir];
                  return (
                    <li
                      key={s.id}
                      className={`room__hint room__hint--${s.dir}`}
                    >
                      <Arrow size={20} />
                      <span className="room__hint-label">{s.label}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Stations — each rendered as a bento tile at its world-space rect
              (top-left `tile.x`/`tile.y`, size `tile.w`×`tile.h`). The rect's
              x/y is the tile's top-left corner, so no translate(-50%,-50%)
              centring is applied here; the `.room__world` element establishes
              the world coordinate space. CSS task 15.4 styles `.room__tile`
              (rounded rect, soft shadow, illustration filling the tile, name in
              a corner). */}
          {stations.map((s, i) => (
            <div
              key={s.id}
              className="room__station room__tile"
              style={{
                left: s.tile.x,
                top: s.tile.y,
                width: s.tile.w,
                height: s.tile.h,
              }}
            >
              <StationFrame
                def={s}
                focused={focusedId === s.id}
                onOpen={() => openStation(s.id)}
                onBack={goHome}
                howItWorked={HOW_IT_WORKED[s.id]}
                overviewTabIndex={i === activeStationIndex ? 0 : -1}
                overviewRef={(el) => {
                  stationRefs.current[i] = el;
                }}
                onOverviewFocus={() => onStationFocus(i)}
                onOverviewKeyDown={(e) => onStationKeyDown(e, i)}
              >
                {stationControls(s.id)}
              </StationFrame>
            </div>
          ))}
        </motion.div>
      </div>

      {/* Mini-map overview + jump-to (Requirement 3). It receives the live pan
          offset/scale so its viewport box tracks during a pan. Its `onJump`
          hands Room the station's centering offset (`-pos * scale`); Room maps
          that back to the station and focuses + zooms it like opening it, so a
          mini-map jump behaves like a tap. MiniMap's one-argument `onJump`
          contract is unchanged. */}
      <MiniMap
        stations={stations}
        offset={offset}
        scale={scale}
        viewport={viewport}
        onJump={(target) => {
          // target = -pos * scale, so the station's world position is
          // -target / scale. Match it to a station and open (focus + zoom) it.
          const s = scale !== 0 ? scale : 1;
          const wx = -target.x / s;
          const wy = -target.y / s;
          const hit = stations.find(
            (st) => Math.abs(st.pos.x - wx) < 0.5 && Math.abs(st.pos.y - wy) < 0.5,
          );
          if (hit) {
            openStation(hit.id);
          } else {
            panTo(target);
          }
        }}
      />
    </div>
  );
}
