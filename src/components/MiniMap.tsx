/**
 * MiniMap.tsx — the Room's overview + jump-to menu (Requirement 3).
 *
 * A small, fixed-position schematic of the whole Room. It draws one dot per
 * station (placed from the single `StationDef[]` layout constant) plus a
 * rectangle marking the part of the Room currently in view. Because it is fed
 * the live pan `offset` from `usePan`, the viewport rectangle tracks the view
 * in real time while the user pans (3.3). Selecting a station dot computes that
 * station's centering offset and hands it to the pan controller via `onJump`,
 * which eases the view to the station (3.1, 3.2).
 *
 * Only presentation and the world↔mini-map coordinate mapping live here; the
 * pan math and easing stay in `usePan` / `src/lib/pan.ts`. The dots are real
 * `<button>`s with accessible labels so the mini-map is fully keyboard
 * operable, and it inherits the Room's always-light theme tokens because it is
 * rendered inside the `.room-scope` element.
 */

import { useMemo } from 'react';
import type { Offset } from '../lib/pan.js';
import {
  STATIONS,
  TITLE_POS,
  layoutExtent,
  type StationDef,
} from '../lib/stations.js';

/**
 * Rendered size of the mini-map schematic, in CSS px. Deliberately small so
 * the mini-map reads as a quiet overlay in the bottom-right corner rather than
 * a competing panel, and never overlaps the top-right Card Stack tile
 * (Requirements 3.5, 3.6). The world↔mini-map fit math below derives entirely
 * from these dimensions, so the schematic simply adapts to the smaller box.
 */
const MAP_WIDTH = 96;
const MAP_HEIGHT = 76;
/** Inner padding (CSS px) so dots and the viewport box never touch the edge. */
const MAP_PADDING = 10;

export interface MiniMapProps {
  /** The stations to plot. Defaults to the shared layout constant. */
  stations?: readonly StationDef[];
  /** The live pan offset from `usePan` (world px). Drives the viewport box. */
  offset: Offset;
  /** Current zoom; 1 in overview. The viewport box scales by 1 / scale. */
  scale?: number;
  /** Size of the Room viewport in CSS px, used to size the viewport box. */
  viewport: { width: number; height: number };
  /**
   * Jump handler: given a target world offset (already the station's centering
   * offset, i.e. `-pos * scale`), move the view there. Wired to `usePan().panTo`.
   */
  onJump: (target: Offset) => void;
}

/**
 * The world-coordinate box the mini-map represents: the axis-aligned extent of
 * every station and the title, grown by a margin so outer stations sit inside
 * the frame rather than on its edge.
 */
function worldBox(stations: readonly StationDef[]) {
  const extent = layoutExtent(stations);
  const spanX = Math.max(extent.maxX - extent.minX, 1);
  const spanY = Math.max(extent.maxY - extent.minY, 1);
  const marginX = spanX * 0.15;
  const marginY = spanY * 0.15;
  const minX = extent.minX - marginX;
  const maxX = extent.maxX + marginX;
  const minY = extent.minY - marginY;
  const maxY = extent.maxY + marginY;
  return { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY };
}

export function MiniMap({
  stations = STATIONS,
  offset,
  scale = 1,
  viewport,
  onJump,
}: MiniMapProps) {
  const box = useMemo(() => worldBox(stations), [stations]);

  // Uniform scale (CSS px per world px) that fits the world box inside the map
  // drawing area, preserving aspect ratio.
  const drawW = MAP_WIDTH - MAP_PADDING * 2;
  const drawH = MAP_HEIGHT - MAP_PADDING * 2;
  const worldToMap = Math.min(drawW / box.width, drawH / box.height);

  // Convert a world point to a position inside the map's drawing area.
  const project = (wx: number, wy: number) => ({
    x: MAP_PADDING + (wx - box.minX) * worldToMap,
    y: MAP_PADDING + (wy - box.minY) * worldToMap,
  });

  // The world point currently at the viewport centre. With the world anchored
  // at the viewport centre and translated by `offset`, an offset of {0,0}
  // centres the title (world origin), so the centre world point is -offset
  // (divided by scale once zoomed in).
  const effScale = scale || 1;
  const viewCentreWorld = { x: -offset.x / effScale, y: -offset.y / effScale };

  // Size of the viewport expressed in world px (smaller when zoomed in).
  const viewWorldW = viewport.width / effScale;
  const viewWorldH = viewport.height / effScale;

  const viewTopLeft = project(
    viewCentreWorld.x - viewWorldW / 2,
    viewCentreWorld.y - viewWorldH / 2,
  );
  const viewRect = {
    left: viewTopLeft.x,
    top: viewTopLeft.y,
    width: viewWorldW * worldToMap,
    height: viewWorldH * worldToMap,
  };

  const titlePt = project(TITLE_POS.x, TITLE_POS.y);

  return (
    <nav
      className="minimap"
      aria-label="Room map: jump to a machine"
      style={{ width: MAP_WIDTH, height: MAP_HEIGHT }}
    >
      {/* Viewport rectangle — tracks the live pan offset (3.3). */}
      <div
        className="minimap__viewport"
        aria-hidden="true"
        style={{
          left: viewRect.left,
          top: viewRect.top,
          width: viewRect.width,
          height: viewRect.height,
        }}
      />

      {/* Centre title marker (not interactive). */}
      <div
        className="minimap__title"
        aria-hidden="true"
        style={{ left: titlePt.x, top: titlePt.y }}
      />

      {/* One selectable dot per station (3.1, 3.2). */}
      {stations.map((s) => {
        const pt = project(s.pos.x, s.pos.y);
        // Centering offset for this station: offset = -pos * scale. In overview
        // (scale 1) this is -pos; the same relation Room uses to focus a station.
        const target: Offset = { x: -s.pos.x * effScale, y: -s.pos.y * effScale };
        return (
          <button
            key={s.id}
            type="button"
            className="minimap__dot"
            style={{ left: pt.x, top: pt.y }}
            aria-label={`Jump to ${s.label}`}
            title={s.label}
            onClick={() => onJump(target)}
          />
        );
      })}
    </nav>
  );
}
