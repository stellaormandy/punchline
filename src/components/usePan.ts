/**
 * usePan.ts — React pan controller for the Room canvas (snap-on-release).
 *
 * Holds the live pan `offset` and zoom `scale` as React state and wires unified
 * Pointer Events for drag panning that works for mouse and touch alike. While a
 * drag is active the world is panned with an elastic rubber-band clamp against
 * the *scale-aware* room bounds (`boundsAt(extent, currentScale)`). On release
 * the hook asks the pure `snapTarget(...)` selector for the settled view — a
 * station centered at `focusScale`, or the Home_View centered on the title at
 * `homeScale` — and eases both offset AND scale to it. When motion is allowed
 * the ease is a per-frame spring; under reduced motion the view is set to the
 * target instantly. Either way the view always settles on a `snapTarget`: there
 * is no free inertia glide and no rest-wherever-the-drag-ended behavior.
 *
 * All pan math (scale-aware bounds, elastic rubber-band, fit scale, magnetic
 * snap selection) lives in `src/lib/pan.ts`; this hook only owns React state,
 * the pointer wiring, and the `requestAnimationFrame` easing loop, keeping
 * animation out of `src/lib` per the design.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, HTMLAttributes } from 'react';
import {
  boundsAt,
  clampOffset,
  nearestInBounds,
  snapTarget,
  type Offset,
  type Viewport,
  type ViewTarget,
} from '../lib/pan.js';
import type { LayoutExtent, StationDef, StationId } from '../lib/stations.js';

/** Elastic rubber-band limit (px) applied while actively dragging past a bound. */
const DRAG_ELASTIC = 120;
/** Per-frame fraction of the remaining distance the easing spring closes. */
const EASE_STIFFNESS = 0.18;
/** The ease settles once offset and scale are within these of the target. */
const EASE_OFFSET_EPSILON = 0.5;
const EASE_SCALE_EPSILON = 0.001;
/** Fixed pan step (world px) for a single arrow-key nudge. */
const NUDGE_STEP = 120;

/**
 * Everything `usePan` needs to compute the settled view on release. The hook
 * holds no layout knowledge itself; the Room passes the compact layout, the
 * home/focus scales, the viewport, and the snap threshold in. `onSnap` reports
 * which station (or home, `null`) the view settled on so the Room can mount or
 * unmount the focused panel.
 */
export interface UsePanConfig {
  /** The stations to snap to, from the single layout constant. */
  stations: readonly StationDef[];
  /** World position of the centered "punchline" title. */
  titlePos: Offset;
  /** Axis-aligned world bounding box of the layout. */
  extent: LayoutExtent;
  /** Current Room viewport size in screen px. */
  viewport: Viewport;
  /** Fit-to-viewport scale for the Home_View (typically ≤ 1). */
  homeScale: number;
  /** Larger scale used when a station is focused. */
  focusScale: number;
  /** World-px radius around the title that snaps to Home instead of a station. */
  homeThreshold: number;
  /** When true, easing is skipped and the view is set to the target instantly. */
  reducedMotion: boolean;
  /** Called after a release (or nudge) settles, with the resolved focus. */
  onSnap(focusedId: StationId | null): void;
}

export interface UsePanResult {
  /** Current translate applied to the world element, in world px. */
  offset: Offset;
  /** Current zoom: `homeScale` at home, `focusScale` when a station is focused. */
  scale: number;
  /** Pointer handlers to spread onto the pannable element. */
  bind: HTMLAttributes<HTMLElement>;
  /** Ease the view to a target offset and optional scale: mini-map / focus. */
  panTo(target: Offset, scale?: number): void;
  /** Pan one fixed step in a compass direction, then settle on the snapTarget. */
  nudge(dir: 'left' | 'right' | 'up' | 'down'): void;
}

/**
 * Pan controller hook.
 *
 * @param config layout, scales, viewport, reduced-motion flag, and the
 *               `onSnap` callback used to report the settled focus.
 */
export function usePan(config: UsePanConfig): UsePanResult {
  // Initial view is the Home_View: title centered at the home (fit) scale.
  const [offset, setOffset] = useState<Offset>(() => ({
    x: -config.titlePos.x * config.homeScale,
    y: -config.titlePos.y * config.homeScale,
  }));
  const [scale, setScale] = useState<number>(() => config.homeScale);

  // Live refs so the rAF loop and pointer handlers read current values without
  // re-subscribing. `offsetRef`/`scaleRef` mirror the rendered values.
  const offsetRef = useRef(offset);
  const scaleRef = useRef(scale);
  const configRef = useRef(config);

  const draggingRef = useRef(false);
  const dragStartPointerRef = useRef<Offset>({ x: 0, y: 0 });
  const dragStartOffsetRef = useRef<Offset>({ x: 0, y: 0 });
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    offsetRef.current = offset;
  }, [offset]);
  useEffect(() => {
    scaleRef.current = scale;
  }, [scale]);
  useEffect(() => {
    configRef.current = config;
  }, [config]);

  const cancelAnim = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  // Commit offset/scale to state and keep the refs in sync for the running loop.
  const commit = useCallback((o: Offset, s: number) => {
    offsetRef.current = o;
    scaleRef.current = s;
    setOffset(o);
    setScale(s);
  }, []);

  // ----- Easing: spring offset + scale to a settled transform. -----

  /**
   * Ease the view to `target` offset/scale. When motion is allowed each frame
   * closes a fixed fraction of the remaining offset and scale distance until
   * within epsilon; under reduced motion the view jumps straight to the target.
   * `onDone` runs once the view has arrived (both motion paths), so callers can
   * report the resolved focus after the view has actually settled.
   */
  const easeTo = useCallback(
    (target: { offset: Offset; scale: number }, onDone?: () => void) => {
      cancelAnim();

      if (configRef.current.reducedMotion) {
        commit(target.offset, target.scale);
        onDone?.();
        return;
      }

      const step = () => {
        const curO = offsetRef.current;
        const curS = scaleRef.current;
        const nx = curO.x + (target.offset.x - curO.x) * EASE_STIFFNESS;
        const ny = curO.y + (target.offset.y - curO.y) * EASE_STIFFNESS;
        const ns = curS + (target.scale - curS) * EASE_STIFFNESS;

        const settled =
          Math.abs(target.offset.x - nx) < EASE_OFFSET_EPSILON &&
          Math.abs(target.offset.y - ny) < EASE_OFFSET_EPSILON &&
          Math.abs(target.scale - ns) < EASE_SCALE_EPSILON;

        if (settled) {
          commit(target.offset, target.scale);
          rafRef.current = null;
          onDone?.();
          return;
        }
        commit({ x: nx, y: ny }, ns);
        rafRef.current = requestAnimationFrame(step);
      };
      rafRef.current = requestAnimationFrame(step);
    },
    [cancelAnim, commit],
  );

  // Ease to an arbitrary target offset/scale (mini-map jump, keyboard focus,
  // programmatic Home or station transforms). Clamps the target to the room
  // bounds for the target scale so it never lands in empty space.
  const panTo = useCallback(
    (target: Offset, nextScale?: number) => {
      const cfg = configRef.current;
      const targetScale = nextScale ?? scaleRef.current;
      const clamped = nearestInBounds(target, boundsAt(cfg.extent, targetScale));
      easeTo({ offset: clamped, scale: targetScale });
    },
    [easeTo],
  );

  // Compute the snapTarget for the current view and ease to it, reporting the
  // resolved focus once the view settles.
  const settleToSnap = useCallback(() => {
    const cfg = configRef.current;
    const target: ViewTarget = snapTarget({
      offset: offsetRef.current,
      scale: scaleRef.current,
      stations: cfg.stations,
      titlePos: cfg.titlePos,
      extent: cfg.extent,
      viewport: cfg.viewport,
      homeScale: cfg.homeScale,
      focusScale: cfg.focusScale,
      homeThreshold: cfg.homeThreshold,
    });
    easeTo({ offset: target.offset, scale: target.scale }, () => {
      configRef.current.onSnap(target.focusedId);
    });
  }, [easeTo]);

  const nudge = useCallback(
    (dir: 'left' | 'right' | 'up' | 'down') => {
      cancelAnim();
      const current = offsetRef.current;
      // Panning "left" reveals content to the left, i.e. moves the world right.
      const delta: Offset =
        dir === 'left'
          ? { x: NUDGE_STEP, y: 0 }
          : dir === 'right'
            ? { x: -NUDGE_STEP, y: 0 }
            : dir === 'up'
              ? { x: 0, y: NUDGE_STEP }
              : { x: 0, y: -NUDGE_STEP };
      const cfg = configRef.current;
      const b = boundsAt(cfg.extent, scaleRef.current);
      // Move a step within bounds, then settle on the snapTarget like a release.
      commit(
        clampOffset({ x: current.x + delta.x, y: current.y + delta.y }, b, 0),
        scaleRef.current,
      );
      settleToSnap();
    },
    [cancelAnim, commit, settleToSnap],
  );

  // ----- Pointer wiring (unified mouse + touch via Pointer Events). -----

  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      cancelAnim();
      draggingRef.current = true;
      dragStartPointerRef.current = { x: e.clientX, y: e.clientY };
      dragStartOffsetRef.current = offsetRef.current;
      // Keep tracking the drag even if the pointer leaves the element.
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    [cancelAnim],
  );

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (!draggingRef.current) return;
      const start = dragStartPointerRef.current;
      const startOffset = dragStartOffsetRef.current;
      const raw: Offset = {
        x: startOffset.x + (e.clientX - start.x),
        y: startOffset.y + (e.clientY - start.y),
      };
      // Rubber-band past the (scale-aware) edges during the drag.
      const b = boundsAt(configRef.current.extent, scaleRef.current);
      commit(clampOffset(raw, b, DRAG_ELASTIC), scaleRef.current);
    },
    [commit],
  );

  const endDrag = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      e.currentTarget.releasePointerCapture?.(e.pointerId);
      // Magnetic snap: always settle on a station or the Home_View.
      settleToSnap();
    },
    [settleToSnap],
  );

  // Clean up any running animation on unmount.
  useEffect(() => cancelAnim, [cancelAnim]);

  const bind: HTMLAttributes<HTMLElement> = {
    onPointerDown,
    onPointerMove,
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
    style: { touchAction: 'none' },
  };

  return { offset, scale, bind, panTo, nudge };
}
