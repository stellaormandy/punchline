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
import { arrowGeometry, roundedPath, type StationLayout, SCENE } from '../lib/sceneLayout.js';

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
        {/* The head's tip sits exactly on the path end (refX = tip), so it is
            always attached. `auto-start-reverse` makes the same marker point
            outward at the start of bidirectional connectors. */}
        <marker
          id={MARKER}
          viewBox={`0 0 ${HEAD_LEN} ${HEAD_HALF * 2}`}
          refX={HEAD_LEN}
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
          d={roundedPath(a.points)}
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
