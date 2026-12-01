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
import { ArrowLeft } from 'lucide-react';
import type { StationId } from '../lib/stations.js';
import {
  HOME_REGION,
  SCENE,
  focusRegion,
  frameRegion,
  sceneFor,
  viewBoxString,
  type StationLayout,
} from '../lib/sceneLayout.js';
import { STATION_ILLUSTRATIONS } from './illustrations/index.js';
import { usePrefersReducedMotion } from './usePrefersReducedMotion.js';
import { FlowArrows } from './FlowArrows.js';
import { KeypunchStation } from './stations/KeypunchStation.js';
import { CardStackStation } from './stations/CardStackStation.js';

/** Framer Motion spring for camera moves (when motion is allowed). */
const CAMERA_SPRING = { type: 'spring', stiffness: 120, damping: 22, mass: 0.9 } as const;

/** Below this width the info panel becomes a bottom sheet. */
const MOBILE_BREAKPOINT = 768;

/** Fallback viewport when the container cannot be measured (e.g. jsdom). */
const FALLBACK_SIZE = { w: 1440, h: 900 };

/**
 * Short, plain-language notes about each real 1960s machine. No company
 * names, logos, model numbers, or trademarks.
 */
const HOW_IT_WORKED: Record<StationId, string> = {
  cpu:
    'The processor did arithmetic, made decisions, and copied or compared data one instruction at a time. It pulled data in from the card reader or tape drives and sent results out to the printer, the card punch, or back to tape.',
  keypunch:
    'An operator typed at a keypunch, which punched rectangular holes into stiff paper cards, one card per line of up to 80 characters. Each key press punched the pattern of holes that stood for one letter.',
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
    'A line printer printed a whole line of characters at once onto continuous folded paper, so results came out as a long printed strip rather than on a screen.',
  sorter:
    'A sorting machine read one column of every card and dropped each card into a pocket by its value. Running the deck through once per column put thousands of cards into order.',
};

/** Per-station controls shown in the info panel. */
function stationControls(id: StationId) {
  switch (id) {
    case 'keypunch':
      return <KeypunchStation />;
    case 'stack':
      return <CardStackStation />;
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
}

export function Room({ scene = SCENE }: RoomProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [focusedId, setFocusedId] = useState<StationId | null>(null);
  const { ref: roomRef, size } = useElementSize<HTMLDivElement>();
  const isMobile = size.w < MOBILE_BREAKPOINT;

  // Camera: a viewBox with the screen's aspect ratio.
  const viewBox = useMemo(() => {
    if (focusedId === null) return frameRegion(HOME_REGION, size.w, size.h);
    const region = focusRegion(focusedId, scene);
    if (isMobile) {
      const sheet = Math.round(size.h * 0.58);
      return frameRegion(region, size.w, size.h, { x: 0, y: 0, w: size.w, h: size.h - sheet });
    }
    const panel = Math.min(Math.max(size.w * 0.38, 360), 560) + 32;
    return frameRegion(region, size.w, size.h, { x: 0, y: 0, w: size.w - panel, h: size.h });
  }, [focusedId, scene, size, isMobile]);

  const openStation = useCallback((id: StationId) => setFocusedId(id), []);
  const goHome = useCallback(() => setFocusedId(null), []);

  // Escape anywhere returns home.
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

  // Any click on the scene that is not on a machine is "blank space".
  const onSceneClick = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (focusedId === null) return;
      const target = e.target;
      if (target instanceof Element && target.closest('.room__station')) return;
      goHome();
    },
    [focusedId, goHome],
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

  const transition = reducedMotion ? { duration: 0 } : CAMERA_SPRING;
  const focused = focusedId ? sceneFor(focusedId, scene) : null;

  return (
    <div
      ref={roomRef}
      className={`room room-scope${isMobile ? ' room--mobile' : ''}`}
      data-focused={focusedId ?? 'none'}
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
        <FlowArrows scene={scene} />

        {scene.map((s) => {
          const Illustration = STATION_ILLUSTRATIONS[s.id];
          const hit = s.occupied;
          return (
            <g
              key={s.id}
              className={`room__station${focusedId === s.id ? ' is-focused' : ''}`}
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
              {s.wordmarkPos && (
                <text
                  className="room__wordmark"
                  x={s.wordmarkPos.x}
                  y={s.wordmarkPos.y}
                  textAnchor="middle"
                  aria-hidden="true"
                >
                  punchline
                </text>
              )}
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
      </motion.svg>

      {focused && (
        <motion.aside
          key={focused.id}
          className="room__panel"
          initial={reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={reducedMotion ? { duration: 0 } : { duration: 0.25 }}
        >
          <section className="room__panel-inner" role="region" aria-label={focused.label}>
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
            <p className="room__panel-text">{HOW_IT_WORKED[focused.id]}</p>
            <div className="room__panel-controls">{stationControls(focused.id)}</div>
          </section>
        </motion.aside>
      )}
    </div>
  );
}
