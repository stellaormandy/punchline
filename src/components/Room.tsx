/**
 * Room.tsx — the fixed fit-to-screen Home_Scene (Requirement 1).
 *
 * The Home_View is ONE inline `<svg>` ("Home_Scene") with a fixed `viewBox`
 * equal to the padded `layoutExtent` and `preserveAspectRatio="xMidYMid meet"`,
 * sized `width/height: 100%` so the browser scales the whole scene uniformly to
 * fit the viewport and centers it. Because the arrows and every machine live in
 * the same SVG user space, nothing can drift apart (Requirements 1.1, 1.4, 1.5).
 * The scene does not pan or zoom (Requirement 1.6) and sits on the white
 * dot-grid background (`.room-scope`, Requirement 1.7).
 *
 * Inside the scene, in painting order:
 *  1. the static `FlowArrows` layer (drawn first, so arrows sit BEHIND the
 *     machines; Requirement 15.1);
 *  2. nine `<foreignObject>` elements, one per station at its world-px tile
 *     rect, each hosting the machine illustration + label + a focusable button
 *     (via `StationFrame`). Native DOM/Tab order of the nine buttons provides
 *     keyboard movement (Requirement 3.1); Enter opens the focused station
 *     (Requirements 2.2, 3.2).
 *
 * Focus_Mode is a transform on the scene wrapper: opening a station (click or
 * Enter) scales + translates the scene so the focused tile fills the viewport
 * (Framer Motion spring, or instant under reduced motion; Requirements 2.1,
 * 2.2, 2.7). Returning to the Home_View (blank-area click, Escape, or the
 * hidden Back_To_Room_Control) resets the transform to identity (Requirements
 * 2.3, 2.4, 2.5, 2.6). There is no pan controller, no mini-map, no drag.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  STATIONS,
  layoutExtent,
  type StationDef,
  type StationId,
} from '../lib/stations.js';
import { usePrefersReducedMotion } from './usePrefersReducedMotion.js';
import { StationFrame } from './StationFrame.js';
import { FlowArrows } from './FlowArrows.js';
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
 * World-px margin added around the tile AABB (`layoutExtent`) to form the
 * Home_Scene `viewBox`, so the arrows' outward endpoints and arrowhead geometry
 * at the edge tiles are never clipped (Requirement 1.5).
 */
const SCENE_PAD = 24;

/** Framer Motion spring used for the Focus_Mode zoom (motion allowed). */
const ZOOM_SPRING = { type: 'spring', stiffness: 220, damping: 30 } as const;

/**
 * Short, plain-language notes about each real 1960s machine, one per station
 * id. No company names, logos, model numbers, or trademarks (Requirement 2.9).
 * Adapted from `docs/station-content.md` "How it really worked", kept to ~1–2
 * sentences. `Record<StationId, string>` so tsc flags a missing id.
 */
const HOW_IT_WORKED: Record<StationId, string> = {
  cpu:
    'The processor did arithmetic, made decisions, and copied or compared data one instruction at a time. It pulled data in from the card reader or tape drives and sent results out to the printer, the card punch, or back to tape.',
  keypunch:
    'An operator typed at a keypunch, which pressed rectangular holes into stiff paper cards — one card per line of up to 80 characters. Each key press punched the pattern of holes that stood for one letter.',
  reader:
    'A card reader pulled cards through one at a time and turned each hole into an electrical signal for the processor. A single deck could be hundreds or thousands of cards, fed through at hundreds of cards a minute.',
  cardOutput:
    'The reader and the card punch were two halves of the same cabinet. Cards went in one side to be read, and the computer could punch fresh decks of results out the other side.',
  stack:
    'Programs and data lived as boxes of cards, each card holding one line of up to 80 characters. A sequence number in the last columns kept a deck in order, because dropping a box could scramble the whole thing.',
  tape:
    'Reels of magnetic tape stored far more than cards and could be read back quickly. The reels spun as data was written or read, with a loop of tape held in a vacuum column so it could start and stop without snapping.',
  tapeStorage:
    'Tapes were taken off the drive and filed on racks, sometimes for years, each reel labelled by hand. When a job needed old data, an operator found the right reel and mounted it back on a drive.',
  printer:
    'A line printer hammered a whole line of characters at once onto continuous fan-fold paper, so results came out as a long printed strip rather than on a screen.',
  sorter:
    'A sorting machine read one column of every card and dropped each card into a bin by its value. Running the deck through once per column put thousands of cards into order.',
};

export interface RoomProps {
  /** The stations to place in the scene. Defaults to the layout constant. */
  stations?: readonly StationDef[];
}

export function Room({ stations = STATIONS }: RoomProps) {
  const reducedMotion = usePrefersReducedMotion();

  const [focusedId, setFocusedId] = useState<StationId | null>(null);

  // The padded tile AABB drives the fixed Home_Scene viewBox.
  const extent = useMemo(() => layoutExtent(stations), [stations]);
  const viewBox = useMemo(() => {
    const x = extent.minX - SCENE_PAD;
    const y = extent.minY - SCENE_PAD;
    const w = extent.maxX - extent.minX + SCENE_PAD * 2;
    const h = extent.maxY - extent.minY + SCENE_PAD * 2;
    return { x, y, w, h, str: `${x} ${y} ${w} ${h}` };
  }, [extent]);

  // Focus_Mode transform: scale + translate (about the viewBox top-left) so the
  // focused tile fills the scene's user space. At Home the transform is
  // identity. The transform is applied to an inner <g> that wraps the whole
  // scene content, so arrows and machines zoom together as one unit.
  const zoom = useMemo(() => {
    if (focusedId === null) return { x: 0, y: 0, scale: 1 };
    const s = stations.find((st) => st.id === focusedId);
    if (!s) return { x: 0, y: 0, scale: 1 };
    const t = s.tile;
    // Scale so the focused tile fills the padded viewBox (keep a little margin).
    const scale = Math.min(
      viewBox.w / (t.w + SCENE_PAD * 2),
      viewBox.h / (t.h + SCENE_PAD * 2),
    );
    // Center the tile center in the viewBox: with `transform-origin: 0 0` the
    // group transform is `translate(x, y) scale(scale)`, so translate the
    // scaled tile center onto the viewBox center.
    const cx = t.x + t.w / 2;
    const cy = t.y + t.h / 2;
    const vcx = viewBox.x + viewBox.w / 2;
    const vcy = viewBox.y + viewBox.h / 2;
    return {
      x: round(vcx - scale * cx),
      y: round(vcy - scale * cy),
      scale: round(scale),
    };
  }, [focusedId, stations, viewBox]);

  const openStation = useCallback((id: StationId) => {
    setFocusedId(id);
  }, []);

  const goHome = useCallback(() => {
    setFocusedId(null);
  }, []);

  // Escape anywhere in the Room returns to the Home_View (2.4), even when focus
  // is inside a focused station's panel.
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

  // Blank-area click → Home (2.3). With no drag, any click that is NOT on a
  // station button/frame returns home. Clicks inside a `.station-frame` are the
  // station's own; everything else in the scene is blank space.
  const onSceneClick = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (focusedId === null) return;
      const target = e.target;
      if (target instanceof Element && target.closest('.station-frame')) return;
      goHome();
    },
    [focusedId, goHome],
  );

  // Spring the zoom when motion is allowed; apply instantly under reduced
  // motion so the view switches with no animation (2.7).
  const transition = reducedMotion ? { duration: 0 } : ZOOM_SPRING;

  return (
    <div className="room room-scope" data-focused={focusedId ?? 'none'}>
      <svg
        className="room__scene"
        role="application"
        aria-label="Punchline room: the computer-room machines"
        viewBox={viewBox.str}
        preserveAspectRatio="xMidYMid meet"
        width="100%"
        height="100%"
        onClick={onSceneClick}
      >
        {/* The whole scene zooms as one <g>: arrows + machines together, so
            they can never drift apart. At Home the transform is identity. */}
        <motion.g
          className="room__scene-zoom"
          animate={{ x: zoom.x, y: zoom.y, scale: zoom.scale }}
          transition={transition}
          initial={false}
        >
          {/* Static data-flow arrows, drawn FIRST so they sit behind the
              machines (Requirement 15.1). Same world space as the tiles. */}
          <FlowArrows stations={stations} />

          {/* Nine stations, each a <foreignObject> at its world-px tile rect.
              The hosted StationFrame renders the boxless machine + label + the
              focusable button whose hit area equals the tile rect (1.15). */}
          {stations.map((s) => (
            <foreignObject
              key={s.id}
              x={s.tile.x}
              y={s.tile.y}
              width={s.tile.w}
              height={s.tile.h}
              className="room__tile-fo"
            >
              <div className={`room__tile${s.id === 'cpu' ? ' room__tile--cpu' : ''}`}>
                {s.id === 'cpu' && (
                  // The CPU tile carries the "punchline" wordmark; the "CPU"
                  // label comes from StationFrame below the illustration. No
                  // directional arrow hint labels render (Requirement 1.8).
                  <span className="room__title-text" aria-hidden="true">
                    punchline
                  </span>
                )}
                <StationFrame
                  def={s}
                  focused={focusedId === s.id}
                  onOpen={() => openStation(s.id)}
                  onBack={goHome}
                  howItWorked={HOW_IT_WORKED[s.id]}
                >
                  {stationControls(s.id)}
                </StationFrame>
              </div>
            </foreignObject>
          ))}
        </motion.g>
      </svg>
    </div>
  );
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}
