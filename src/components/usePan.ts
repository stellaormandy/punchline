/**
 * usePan.ts — React pan controller for the Room canvas.
 *
 * Holds the live pan `offset` and zoom `scale` as React state and wires unified
 * Pointer Events for drag panning that works for mouse and touch alike. On
 * release it runs a `requestAnimationFrame` inertia loop (velocity decays by a
 * per-frame friction factor) and, when the view is out of bounds, a spring that
 * pulls back to the nearest in-bounds position. Under reduced motion both loops
 * are skipped and the offset snaps straight to `nearestInBounds`.
 *
 * All pan math (clamp, elastic rubber-band, bounds projection) lives in
 * `src/lib/pan.ts`; this hook only owns React state, the pointer wiring, and the
 * rAF animation loop, keeping animation out of `src/lib` per the design.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, HTMLAttributes } from 'react';
import {
  clampOffset,
  isWithinBounds,
  nearestInBounds,
  type Offset,
  type PanBounds,
} from '../lib/pan.js';

/** Elastic rubber-band limit (px) applied while actively dragging past a bound. */
const DRAG_ELASTIC = 120;
/** Per-frame velocity decay for the inertia glide (unitless, 0 < f < 1). */
const FRICTION = 0.92;
/** Inertia stops once speed drops below this (px per frame). */
const MIN_VELOCITY = 0.05;
/** Spring stiffness pulling an out-of-bounds offset back in-bounds (per frame). */
const SPRING_STIFFNESS = 0.18;
/** Spring settles once it is within this distance of the target (px). */
const SPRING_EPSILON = 0.5;
/** Fixed pan step (world px) for a single arrow-key nudge. */
const NUDGE_STEP = 120;
/** How long a recorded pointer sample stays relevant for velocity (ms). */
const VELOCITY_WINDOW_MS = 100;

/** A timestamped pointer position used to estimate release velocity. */
interface PointerSample {
  t: number;
  x: number;
  y: number;
}

export interface UsePanResult {
  /** Current translate applied to the world element, in world px. */
  offset: Offset;
  /** Current zoom. 1 in overview; station zoom raises it via {@link panTo}. */
  scale: number;
  /** Pointer handlers to spread onto the pannable element. */
  bind: HTMLAttributes<HTMLElement>;
  /** Ease the view to a target offset (and optional scale): mini-map / focus. */
  panTo(target: Offset, scale?: number): void;
  /** Pan one fixed step in a compass direction: arrow-key navigation. */
  nudge(dir: 'left' | 'right' | 'up' | 'down'): void;
}

/**
 * Pan controller hook.
 *
 * @param bounds        the in-bounds range the offset may rest within.
 * @param reducedMotion when true, inertia and spring loops are skipped and the
 *                      offset snaps directly to the clamped target.
 */
export function usePan(bounds: PanBounds, reducedMotion: boolean): UsePanResult {
  const [offset, setOffset] = useState<Offset>(() => nearestInBounds({ x: 0, y: 0 }, bounds));
  const [scale, setScale] = useState(1);

  // Live refs so the rAF loop and pointer handlers read current values without
  // re-subscribing. `offsetRef` mirrors the rendered offset every commit.
  const offsetRef = useRef(offset);
  const boundsRef = useRef(bounds);
  const reducedMotionRef = useRef(reducedMotion);

  const draggingRef = useRef(false);
  const dragStartPointerRef = useRef<Offset>({ x: 0, y: 0 });
  const dragStartOffsetRef = useRef<Offset>({ x: 0, y: 0 });
  const samplesRef = useRef<PointerSample[]>([]);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    offsetRef.current = offset;
  }, [offset]);
  useEffect(() => {
    boundsRef.current = bounds;
  }, [bounds]);
  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  const cancelAnim = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  // Commit an offset to state and keep the ref in sync for the running loop.
  const commitOffset = useCallback((o: Offset) => {
    offsetRef.current = o;
    setOffset(o);
  }, []);

  // ----- Animation: inertia glide, then spring-back when out of bounds. -----

  const startInertia = useCallback(
    (velocity: Offset) => {
      cancelAnim();
      if (reducedMotionRef.current) {
        commitOffset(nearestInBounds(offsetRef.current, boundsRef.current));
        return;
      }

      let vx = velocity.x;
      let vy = velocity.y;

      const step = () => {
        const b = boundsRef.current;
        const current = offsetRef.current;

        const inBounds = isWithinBounds(current, b);
        const fastEnough = Math.hypot(vx, vy) >= MIN_VELOCITY;

        if (inBounds && fastEnough) {
          // Free glide inside bounds with a small elastic cushion at the edges.
          vx *= FRICTION;
          vy *= FRICTION;
          const next = clampOffset(
            { x: current.x + vx, y: current.y + vy },
            b,
            DRAG_ELASTIC,
          );
          commitOffset(next);
          rafRef.current = requestAnimationFrame(step);
          return;
        }

        if (!inBounds) {
          // Spring the view back to the nearest in-bounds position.
          const target = nearestInBounds(current, b);
          const nx = current.x + (target.x - current.x) * SPRING_STIFFNESS;
          const ny = current.y + (target.y - current.y) * SPRING_STIFFNESS;
          if (
            Math.abs(target.x - nx) < SPRING_EPSILON &&
            Math.abs(target.y - ny) < SPRING_EPSILON
          ) {
            commitOffset(target);
            rafRef.current = null;
            return;
          }
          commitOffset({ x: nx, y: ny });
          rafRef.current = requestAnimationFrame(step);
          return;
        }

        // In bounds and slow: settle.
        commitOffset(nearestInBounds(current, b));
        rafRef.current = null;
      };

      rafRef.current = requestAnimationFrame(step);
    },
    [cancelAnim, commitOffset],
  );

  // Ease to an arbitrary target offset/scale (mini-map jump, keyboard focus).
  const panTo = useCallback(
    (target: Offset, nextScale?: number) => {
      cancelAnim();
      const b = boundsRef.current;
      const clampedTarget = nearestInBounds(target, b);
      if (nextScale !== undefined) setScale(nextScale);

      if (reducedMotionRef.current) {
        commitOffset(clampedTarget);
        return;
      }

      const step = () => {
        const current = offsetRef.current;
        const nx = current.x + (clampedTarget.x - current.x) * SPRING_STIFFNESS;
        const ny = current.y + (clampedTarget.y - current.y) * SPRING_STIFFNESS;
        if (
          Math.abs(clampedTarget.x - nx) < SPRING_EPSILON &&
          Math.abs(clampedTarget.y - ny) < SPRING_EPSILON
        ) {
          commitOffset(clampedTarget);
          rafRef.current = null;
          return;
        }
        commitOffset({ x: nx, y: ny });
        rafRef.current = requestAnimationFrame(step);
      };
      rafRef.current = requestAnimationFrame(step);
    },
    [cancelAnim, commitOffset],
  );

  const nudge = useCallback(
    (dir: 'left' | 'right' | 'up' | 'down') => {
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
      panTo({ x: current.x + delta.x, y: current.y + delta.y });
    },
    [panTo],
  );

  // ----- Pointer wiring (unified mouse + touch via Pointer Events). -----

  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      cancelAnim();
      draggingRef.current = true;
      dragStartPointerRef.current = { x: e.clientX, y: e.clientY };
      dragStartOffsetRef.current = offsetRef.current;
      samplesRef.current = [{ t: performance.now(), x: e.clientX, y: e.clientY }];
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
      // Rubber-band past the edges during the drag.
      commitOffset(clampOffset(raw, boundsRef.current, DRAG_ELASTIC));

      const now = performance.now();
      const samples = samplesRef.current;
      samples.push({ t: now, x: e.clientX, y: e.clientY });
      // Drop samples older than the velocity window.
      while (samples.length > 2 && now - samples[0]!.t > VELOCITY_WINDOW_MS) {
        samples.shift();
      }
    },
    [commitOffset],
  );

  const endDrag = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      e.currentTarget.releasePointerCapture?.(e.pointerId);

      // Estimate release velocity (px per frame ≈ px/ms * 16.67) from recent samples.
      const samples = samplesRef.current;
      let velocity: Offset = { x: 0, y: 0 };
      if (samples.length >= 2) {
        const first = samples[0]!;
        const last = samples[samples.length - 1]!;
        const dt = last.t - first.t;
        if (dt > 0) {
          const perMs = { x: (last.x - first.x) / dt, y: (last.y - first.y) / dt };
          velocity = { x: perMs.x * 16.67, y: perMs.y * 16.67 };
        }
      }
      samplesRef.current = [];
      startInertia(velocity);
    },
    [startInertia],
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
