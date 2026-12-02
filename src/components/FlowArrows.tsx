/**
 * FlowArrows.tsx — the static data-flow connector layer (Requirement 15).
 *
 * A `<g>` that lives INSIDE the Home_Scene `<svg>`, drawn before the machines
 * so arrows sit behind them. Geometry comes from `sceneLayout.arrowGeometry`,
 * which attaches each connector to the area a machine VISIBLY occupies (its
 * drawn illustration plus its label, and the wordmark for the CPU), so arrows
 * meet the machines instead of floating in the gap between tile rects.
 *
 * Thin light-grey lines, small attached arrowheads, one dotted connector
 * (stack → reader). Bidirectional connectors get a head at both ends.
 * Always visible, no animation, `aria-hidden`, and `pointer-events: none` so
 * the layer never intercepts clicks meant for machines.
 */

import { useMemo } from 'react';
import {
  arrowGeometry,
  roundedPath,
  type Point,
  type StationLayout,
  SCENE,
} from '../lib/sceneLayout.js';
import { FLOW_ARROWS, type FlowArrow } from '../lib/stations.js';

const ARROW_GREY = '#B4B4B4';
const STROKE_WIDTH = 3;
const HEAD_LEN = 14;
const HEAD_HALF = 7;
const DOTTED_DASH = '2 12';
const MARKER = 'flow-arrowhead';

export interface FlowArrowsProps {
  scene?: readonly StationLayout[];
  /** Connector graph to route (defaults to `FLOW_ARROWS`); the phone layout
   *  passes `FLOW_ARROWS_MOBILE` to override per-connector route shapes. */
  arrows?: readonly FlowArrow[];
  /** Arrows data is moving along right now ("follow your deck"), keyed
   *  "from->to"; the value is true when data moves against the arrow's
   *  drawn direction (to → from). */
  active?: ReadonlyMap<string, boolean>;
}

const ACTIVE_BLUE = '#1d49a7';
const ACTIVE_MARKER = 'flow-arrowhead-active';

export function FlowArrows({ scene = SCENE, arrows = FLOW_ARROWS, active }: FlowArrowsProps) {
  const geometry = useMemo(() => arrowGeometry(scene, arrows), [scene, arrows]);

  return (
    <g className="room__flow" aria-hidden="true" pointerEvents="none">
      <defs>
        {/* The line is trimmed to stop at the head's BASE, and the marker is
            anchored there (refX = 0), so the head's tip lands exactly on the
            original end point and no line pokes out past the tip.
            `auto-start-reverse` points the same marker outward at the start of
            bidirectional connectors. */}
        <marker
          id={MARKER}
          viewBox={`0 0 ${HEAD_LEN} ${HEAD_HALF * 2}`}
          refX={0}
          refY={HEAD_HALF}
          markerWidth={HEAD_LEN}
          markerHeight={HEAD_HALF * 2}
          markerUnits="userSpaceOnUse"
          orient="auto-start-reverse"
        >
          <path d={`M 0 0 L ${HEAD_LEN} ${HEAD_HALF} L 0 ${HEAD_HALF * 2} z`} fill={ARROW_GREY} />
        </marker>
        <marker
          id={ACTIVE_MARKER}
          viewBox={`0 0 ${HEAD_LEN} ${HEAD_HALF * 2}`}
          refX={0}
          refY={HEAD_HALF}
          markerWidth={HEAD_LEN}
          markerHeight={HEAD_HALF * 2}
          markerUnits="userSpaceOnUse"
          orient="auto-start-reverse"
        >
          <path d={`M 0 0 L ${HEAD_LEN} ${HEAD_HALF} L 0 ${HEAD_HALF * 2} z`} fill={ACTIVE_BLUE} />
        </marker>
      </defs>

      {geometry.map((a) => {
        const on = active?.has(a.key) ?? false;
        const reverse = active?.get(a.key) ?? false;
        const d = roundedPath(trimEnds(a.points, a.bidirectional ? HEAD_LEN : 0, HEAD_LEN));
        const marker = `url(#${on ? ACTIVE_MARKER : MARKER})`;
        return (
          <g key={a.key}>
            <path
              className={`room__flow-line${on ? ' is-active' : ''}`}
              data-arrow={a.key}
              data-active={on ? 'true' : undefined}
              d={d}
              fill="none"
              stroke={on ? ACTIVE_BLUE : ARROW_GREY}
              strokeWidth={STROKE_WIDTH}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={a.dotted ? DOTTED_DASH : undefined}
              markerEnd={marker}
              markerStart={a.bidirectional ? marker : undefined}
            />
            {/* "Follow your deck": light dashes travel along the arrow while data moves. */}
            {on && (
              <path
                className={`room__flow-pulse${reverse ? ' is-reverse' : ''}`}
                d={d}
                fill="none"
                stroke="#ffffff"
                strokeWidth={STROKE_WIDTH - 1}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="6 22"
              />
            )}
          </g>
        );
      })}
    </g>
  );
}

/** Move a polyline's first/last point inward by the given lengths. */
function trimEnds(points: Point[], startBy: number, endBy: number): Point[] {
  if (points.length < 2) return points;
  const out = points.map((p) => ({ ...p }));
  const move = (from: Point, toward: Point, by: number): Point => {
    const len = Math.hypot(toward.x - from.x, toward.y - from.y);
    if (len === 0 || by <= 0) return from;
    const t = Math.min(by / len, 0.45);
    return { x: from.x + (toward.x - from.x) * t, y: from.y + (toward.y - from.y) * t };
  };
  out[0] = move(points[0]!, points[1]!, startBy);
  const n = points.length;
  out[n - 1] = move(points[n - 1]!, points[n - 2]!, endBy);
  return out;
}
