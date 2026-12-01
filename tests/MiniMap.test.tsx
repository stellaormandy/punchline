// @vitest-environment jsdom
/**
 * MiniMap.test.tsx — example test for the mini-map jump-to (task 7.2).
 *
 * Covers:
 *  - Selecting a station dot in the mini-map calls the jump handler (`onJump`,
 *    wired to `usePan().panTo`) with that station's centering offset
 *    (Requirement 3.2).
 *
 * This is an example (not property) test. It renders the real `MiniMap` with
 * React Testing Library, queries each station dot by its accessible name
 * ("Jump to <label>"), clicks it, and asserts the spy handler received the
 * station's centering offset.
 *
 * The expected offset is computed with the *same* relation MiniMap uses
 * internally — `offset = -pos * scale` — so the assertion matches the component
 * exactly rather than restating a hard-coded number. Both the overview case
 * (scale 1) and a zoomed-in case (scale > 1) are checked so the `scale` factor
 * in the centering formula is exercised.
 *
 * `window.matchMedia` is stubbed because jsdom does not implement it and the
 * Room's always-light scope / shared mocks follow the pattern established in
 * tests/Room.test.tsx. MiniMap itself does not use Framer Motion, so no
 * motion mock is needed here.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

import { MiniMap } from '../src/components/MiniMap.js';
import type { Offset } from '../src/lib/pan.js';
import { STATIONS } from '../src/lib/stations.js';

/** Install a `matchMedia` stub reporting the given reduced-motion preference. */
function mockMatchMedia(reduce: boolean): void {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reduce : false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    })),
  );
}

/**
 * The centering offset MiniMap hands to `onJump` for a station, using the exact
 * relation in the component: `offset = -pos * scale`. Computed here from the
 * same `STATIONS` layout so the expected value tracks the source of truth.
 */
function centeringOffset(pos: { x: number; y: number }, scale: number): Offset {
  return { x: -pos.x * scale, y: -pos.y * scale };
}

const VIEWPORT = { width: 1024, height: 768 };

beforeEach(() => {
  mockMatchMedia(false);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('MiniMap jump-to (Requirement 3.2)', () => {
  it('calls onJump with each station centering offset in overview (scale 1)', () => {
    const onJump = vi.fn<(target: Offset) => void>();
    render(
      <MiniMap
        offset={{ x: 0, y: 0 }}
        scale={1}
        viewport={VIEWPORT}
        onJump={onJump}
      />,
    );

    for (const station of STATIONS) {
      onJump.mockClear();

      const dot = screen.getByRole('button', {
        name: `Jump to ${station.label}`,
      });
      fireEvent.click(dot);

      expect(onJump).toHaveBeenCalledTimes(1);
      expect(onJump).toHaveBeenCalledWith(centeringOffset(station.pos, 1));
    }
  });

  it('scales the centering offset by the current zoom when zoomed in', () => {
    const scale = 1.8;
    const onJump = vi.fn<(target: Offset) => void>();
    render(
      <MiniMap
        offset={{ x: -200, y: 120 }}
        scale={scale}
        viewport={VIEWPORT}
        onJump={onJump}
      />,
    );

    // Pick a station off the layout origin so a non-unit scale is observable.
    const station = STATIONS.find((s) => s.pos.x !== 0 || s.pos.y !== 0)!;
    const dot = screen.getByRole('button', {
      name: `Jump to ${station.label}`,
    });
    fireEvent.click(dot);

    const expected = centeringOffset(station.pos, scale);
    expect(onJump).toHaveBeenCalledTimes(1);
    expect(onJump).toHaveBeenCalledWith(expected);
    // Guard that the scale factor genuinely changed the target vs. overview.
    expect(expected).not.toEqual(centeringOffset(station.pos, 1));
  });
});
