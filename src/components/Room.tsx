/**
 * Room.tsx — the single pannable "computer room" canvas.
 *
 * Renders all six stations from the one `StationDef[]` layout constant on a
 * single canvas (Requirement 1.1), centres the initial view on the "punchline"
 * title (1.2), and shows directional arrow hints toward each station while the
 * view is centred on the title (1.3). Panning is handled by the `usePan` hook,
 * whose `bind` handlers are spread onto the canvas and whose offset/scale are
 * applied as `transform: translate3d(x, y, 0) scale(s)` on the inner world
 * element. The pan bounds are derived from the station layout so the view
 * cannot move into empty space beyond the outermost stations (1.8).
 *
 * The Room is a small overview↔focused state machine: tapping a station (or
 * pressing Enter on a focused station) zooms to it via a Framer Motion spring
 * and mounts its controls panel (2.1); the panel's Back control returns to the
 * overview (2.2, 2.3). Under reduced motion the zoom transform is applied with
 * no transition (2.4). The per-station controls are placeholders here; the
 * interactive stations are built in later tasks (12–19).
 *
 * Keyboard navigation (Requirement 4): the canvas world element is focusable
 * (`tabIndex=0`) and arrow keys pan it a fixed step via `usePan().nudge` (4.1).
 * The six station tiles form a roving-tabindex group — exactly one is tabbable
 * at a time — so Tab reaches the stations once and arrow keys move focus to the
 * spatially nearest station in that direction, easing the view toward whichever
 * station has focus (4.3). Enter on a focused station opens it, the same as a
 * tap, handled natively by the overview `<button>` (4.2).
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
  layoutExtent,
  nextStationInDir,
  type NavDir,
  type StationDef,
  type StationDir,
  type StationId,
} from '../lib/stations.js';
import type { PanBounds } from '../lib/pan.js';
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

/** Zoom scale applied to the world when a station is focused. */
const FOCUS_SCALE = 1.6;

/** Framer Motion spring used for the zoom transition (motion allowed). */
const ZOOM_SPRING = { type: 'spring', stiffness: 220, damping: 30 } as const;

/** Arrow-hint icon for each compass direction (Requirement 1.3). */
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

/** Derive the pan bounds from the station layout (Requirement 1.8). */
function boundsFromLayout(stations: readonly StationDef[]): PanBounds {
  const extent = layoutExtent(stations);
  // The centering offset for a station at world position p is -p, so the
  // reachable offset range is the negated extent. Panning is thus limited to
  // the span of the outermost stations — no empty space beyond them.
  return {
    minX: -extent.maxX,
    maxX: -extent.minX,
    minY: -extent.maxY,
    maxY: -extent.minY,
  };
}

export interface RoomProps {
  /** The stations to place on the canvas. Defaults to the layout constant. */
  stations?: readonly StationDef[];
}

export function Room({ stations = STATIONS }: RoomProps) {
  const reducedMotion = usePrefersReducedMotion();
  const bounds = useMemo(() => boundsFromLayout(stations), [stations]);
  const { offset, scale, bind, panTo, nudge } = usePan(bounds, reducedMotion);

  // Track the Room viewport size so the mini-map can draw a correctly-scaled
  // rectangle for the part of the world currently in view (Requirement 3.3).
  // The Room fills the window, so the window inner size is the viewport size.
  const [viewport, setViewport] = useState<{ width: number; height: number }>(
    () => ({
      width: typeof window === 'undefined' ? 0 : window.innerWidth,
      height: typeof window === 'undefined' ? 0 : window.innerHeight,
    }),
  );
  useEffect(() => {
    const onResize = () =>
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const [focusedId, setFocusedId] = useState<StationId | null>(null);

  // Roving-tabindex group over the station overview tiles: exactly one tile is
  // tabbable (`tabIndex={0}`) at a time and the others are `-1`, so Tab reaches
  // the station group once and arrow keys roam within it (Requirement 4.3).
  const [activeStationIndex, setActiveStationIndex] = useState(0);
  const stationRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const focusedStation = useMemo(
    () => stations.find((s) => s.id === focusedId) ?? null,
    [stations, focusedId],
  );

  // The view is "centred on the title" when the offset is at the origin and no
  // station is focused — that is when we show the directional arrow hints (1.3).
  const centredOnTitle =
    focusedId === null &&
    Math.abs(offset.x - TITLE_POS.x) < 1 &&
    Math.abs(offset.y - TITLE_POS.y) < 1;

  const openStation = useCallback((id: StationId) => {
    setFocusedId(id);
  }, []);

  const backToOverview = useCallback(() => {
    setFocusedId(null);
  }, []);

  // Focusing a station overview tile makes it the active roving member and eases
  // the view toward that station so the focused station is visible (4.3). The
  // station centres at offset -pos under scale 1 in overview.
  const onStationFocus = useCallback(
    (index: number) => {
      setActiveStationIndex(index);
      if (focusedId !== null) return; // zoomed view owns the transform
      const s = stations[index];
      if (s) panTo({ x: -s.pos.x, y: -s.pos.y });
    },
    [stations, focusedId, panTo],
  );

  // Arrow keys on a focused station move focus to the spatially nearest station
  // in that direction (roving tabindex). We stop propagation so the canvas pan
  // handler does not also nudge the view on the same key press.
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

  // World transform target: the live pan offset in overview, or the station-
  // centring zoom when focused. Centring a station at world pos p under scale s
  // needs offset -p*s so the station lands at the viewport centre.
  const worldAnimate = focusedStation
    ? {
        x: -focusedStation.pos.x * FOCUS_SCALE,
        y: -focusedStation.pos.y * FOCUS_SCALE,
        scale: FOCUS_SCALE,
      }
    : { x: offset.x, y: offset.y, scale: 1 };

  // Spring the zoom when motion is allowed; apply instantly under reduced
  // motion (2.4). During overview panning we want the world to track the drag
  // with no lag, so there we also use an instant transition.
  const worldTransition =
    reducedMotion || focusedId === null ? { duration: 0 } : ZOOM_SPRING;

  const onCanvasKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (focusedId !== null) return; // arrow panning only in overview
      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault();
          nudge('left');
          break;
        case 'ArrowRight':
          e.preventDefault();
          nudge('right');
          break;
        case 'ArrowUp':
          e.preventDefault();
          nudge('up');
          break;
        case 'ArrowDown':
          e.preventDefault();
          nudge('down');
          break;
        default:
          break;
      }
    },
    [focusedId, nudge],
  );

  return (
    <div className="room room-scope" data-focused={focusedId ?? 'none'}>
      <div
        className="room__canvas"
        role="application"
        aria-label="Punchline room: pan to explore the machines"
        tabIndex={0}
        onKeyDown={onCanvasKeyDown}
        {...bind}
      >
        <motion.div
          className="room__world"
          animate={worldAnimate}
          transition={worldTransition}
          initial={false}
        >
          {/* Centre title */}
          <div
            className="room__title"
            style={{ left: TITLE_POS.x, top: TITLE_POS.y }}
          >
            <span className="room__title-text">punchline</span>
            {centredOnTitle && (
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

          {/* Stations */}
          {stations.map((s, i) => (
            <div
              key={s.id}
              className="room__station"
              style={{ left: s.pos.x, top: s.pos.y }}
            >
              <StationFrame
                def={s}
                focused={focusedId === s.id}
                onOpen={() => openStation(s.id)}
                onBack={backToOverview}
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

      {/* Jump back to the overview centre from anywhere while panning. */}
      {focusedId === null && !centredOnTitle && (
        <button
          type="button"
          className="room__recenter"
          onClick={() => panTo({ x: TITLE_POS.x, y: TITLE_POS.y })}
        >
          Back to centre
        </button>
      )}

      {/* Mini-map overview + jump-to (Requirement 3). It receives the live pan
          offset so its viewport box tracks during a pan, and a jump handler
          that eases the view to the selected station via the pan controller. */}
      <MiniMap
        stations={stations}
        offset={offset}
        scale={scale}
        viewport={viewport}
        onJump={(target) => {
          setFocusedId(null);
          panTo(target);
        }}
      />
    </div>
  );
}
