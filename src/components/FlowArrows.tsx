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

const ARROW_GREY = '#B4B4B4';
const STROKE_WIDTH = 3;
const HEAD_LEN = 14;
const HEAD_HALF = 7;
const DOTTED_DASH = '2 12';
const MARKER = 'flow-arrowhead';

export interface FlowArrowsProps {
  scene?: readonly StationLayout[];
}

export function FlowArrows({ scene = SCENE }: FlowArrowsProps) {
  const arrows = useMemo(() => arrowGeometry(scene), [scene]);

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
      </defs>

      {arrows.map((a) => (
        <path
          key={a.key}
          className="room__flow-line"
          data-arrow={a.key}
          d={roundedPath(trimEnds(a.points, a.bidirectional ? HEAD_LEN : 0, HEAD_LEN))}
          fill="none"
          stroke={ARROW_GREY}
          strokeWidth={STROKE_WIDTH}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={a.dotted ? DOTTED_DASH : undefined}
          markerEnd={`url(#${MARKER})`}
          markerStart={a.bidirectional ? `url(#${MARKER})` : undefined}
        />
      ))}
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
