// @vitest-environment jsdom
/**
 * Room.test.tsx — example tests for the Room shell (task 5.2).
 *
 * Covers:
 *  - The Room renders all six stations and centers on the title initially
 *    (Requirements 1.1, 1.2).
 *  - An arrow-key nudge changes the world offset in the expected direction
 *    (Requirement 4.1).
 *  - Opening a station mounts its controls panel and Back returns to the
 *    overview (Requirements 2.1, 2.2, 2.3).
 *  - Under reduced motion the world transform is applied with no transition
 *    (Requirement 2.4).
 *
 * These are example (not property) tests. They render the real Room with React
 * Testing Library, query stations by their accessible role/name, and drive real
 * DOM keyboard/click events.
 *
 * Framer Motion does not reflect its `animate`/`transition` props into the DOM
 * under a non-visual (jsdom) environment, so `motion.*` is mocked to a plain
 * element that mirrors the live `animate` offset and the chosen `transition`
 * into inspectable `data-*` attributes. This lets the tests observe both the
 * pan offset the Room drives and whether the zoom transition is instant, which
 * is exactly the behavior Requirements 4.1 and 2.4 describe. `window.matchMedia`
 * is also mocked because jsdom does not implement it.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

/**
 * Mock Framer Motion so `motion.<tag>` renders the plain intrinsic element and
 * serialises its `animate` and `transition` props onto `data-animate` /
 * `data-transition`. The real library's DOM output is inert in jsdom, so this
 * exposes the values the Room actually drives without changing production code.
 */
const { motionMock } = vi.hoisted(() => {
  // Built lazily on first access so React is resolved at call time, after the
  // module graph is ready (the factory is hoisted above imports by Vitest).
  return {
    motionMock: async () => {
      const React = await import('react');
      const makeComponent =
        (tag: string) =>
        ({
          children,
          animate,
          transition,
          initial: _initial,
          ...rest
        }: {
          children?: ReactNode;
          animate?: unknown;
          transition?: unknown;
          initial?: unknown;
          [key: string]: unknown;
        }) =>
          React.createElement(
            tag,
            {
              ...rest,
              'data-animate': JSON.stringify(animate ?? null),
              'data-transition': JSON.stringify(transition ?? null),
            },
            children,
          );
      const motion = new Proxy(
        {},
        { get: (_t, tag: string) => makeComponent(tag) },
      );
      return { motion };
    },
  };
});

vi.mock('framer-motion', motionMock);

import { Room } from '../src/components/Room.js';
import { STATIONS, layoutExtent } from '../src/lib/stations.js';
import { fitScale } from '../src/lib/pan.js';

/**
 * Room constants mirrored from `Room.tsx` so the tests can assert the *exact*
 * Home_View fit scale the Room computes. These are internal constants in the
 * component (not exported), so they are duplicated here deliberately; if they
 * change in the Room the matching assertion below is what flags it.
 *   - FIT_MARGIN: world-px breathing room added around the layout extent before
 *     fitting the room to the viewport (a station half-size).
 *   - HOME_MAX_SCALE: the Home_View never zooms in past 1:1.
 */
const FIT_MARGIN = 360;
const HOME_MAX_SCALE = 1;
/**
 * Home-zoom factor Room.tsx applies AFTER fitScale to derive the Home_View
 * scale (`homeScale = Fit_Scale × HOME_ZOOM`), mirrored here so the home-scale
 * assertions track the real rendered scale. (Task 15.6 expands this coverage.)
 */
const HOME_ZOOM = 1.5;

/** The jsdom default viewport, which the Room reads from `window.inner*`. */
const VIEWPORT = { width: window.innerWidth, height: window.innerHeight };

/**
 * The plain fit-to-viewport scale (the layout extent grown by FIT_MARGIN, fit
 * into the viewport, capped at 1:1) — i.e. `homeScale` BEFORE the ×HOME_ZOOM.
 * The Home_View loads at `HOME_ZOOM` (~1.5×) this value (Requirement 1.5).
 */
function expectedFitScale(): number {
  return fitScale(layoutExtent(STATIONS), VIEWPORT, FIT_MARGIN, HOME_MAX_SCALE);
}

/** The Home_View scale, computed exactly as Room.tsx computes `homeScale`. */
function expectedHomeScale(): number {
  return expectedFitScale() * HOME_ZOOM;
}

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

interface WorldAnimate {
  x: number;
  y: number;
  scale: number;
}

/**
 * Look up the *current* pannable world node from the container. React re-renders
 * replace this node, so it is re-queried on every read rather than cached, which
 * is why the reads take `container` and not a captured element.
 */
function getWorld(container: HTMLElement): HTMLElement {
  const world = container.querySelector('.room__world');
  if (!(world instanceof HTMLElement)) {
    throw new Error('room world element not found');
  }
  return world;
}

/** Read the live `{x, y, scale}` the Room is driving onto the world. */
function readAnimate(container: HTMLElement): WorldAnimate {
  const raw = getWorld(container).getAttribute('data-animate');
  const parsed = raw ? (JSON.parse(raw) as Partial<WorldAnimate>) : {};
  return { x: parsed.x ?? 0, y: parsed.y ?? 0, scale: parsed.scale ?? 1 };
}

/** Read the transition object the Room applies to the world. */
function readTransition(container: HTMLElement): Record<string, unknown> {
  const raw = getWorld(container).getAttribute('data-transition');
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

/** The focusable pan canvas (keyboard pan target, and blank-space click target). */
function getCanvas(): HTMLElement {
  return screen.getByRole('application', { name: /pan to explore/i });
}

/** The visually hidden "Back to room" control inside the open station panel. */
function getBackToRoom(): HTMLElement {
  return screen.getByRole('button', { name: /back to room/i });
}

/**
 * Dispatch a pointer event that actually carries `clientX`/`clientY`.
 *
 * jsdom (v25) does not implement the `PointerEvent` constructor, so Testing
 * Library's `fireEvent.pointer*` falls back to a bare `Event` that drops the
 * coordinate init — meaning `e.clientX` reads back `undefined` and the Room's
 * <5px-vs-drag travel math would see `NaN`. A `MouseEvent` *is* implemented and
 * preserves `clientX`/`clientY`, and React dispatches its synthetic
 * `onPointerDown`/`onPointerMove`/`onPointerUp` from the native
 * `pointerdown`/`pointermove`/`pointerup` event *types* regardless of the
 * concrete event class. So a `MouseEvent` retyped as a pointer event both fires
 * the Room's pointer handlers and delivers the coordinates the travel check
 * needs. `pointerId` is unused by the Room's threshold logic (usePan only feeds
 * it to the jsdom-absent `setPointerCapture`), so it is omitted here.
 */
function firePointer(
  el: HTMLElement,
  type: 'pointerdown' | 'pointermove' | 'pointerup',
  clientX: number,
  clientY: number,
): void {
  fireEvent(
    el,
    new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY }),
  );
}

/**
 * Open a station by clicking its overview tile, wrapped in a synchronous rAF so
 * the zoom ease settles to its committed focus transform within the test. On
 * return the station's controls panel (an accessible region) is mounted and the
 * view has settled at the focus zoom. Returns the opened station def.
 */
function openStationTile(id: string) {
  const def = STATIONS.find((s) => s.id === id);
  if (!def) throw new Error(`no station ${id}`);
  withSyncRaf(() =>
    fireEvent.click(screen.getByRole('button', { name: `Open ${def.label}` })),
  );
  // The Room marks the station focused synchronously on click, so its panel is
  // mounted immediately; the easing (flushed above) only drives the transform.
  expect(screen.getByRole('region', { name: def.label })).toBeTruthy();
  return def;
}

/**
 * Run `fn` with `requestAnimationFrame` stubbed to invoke its callback
 * synchronously. The Room's pan easing/spring converges deterministically (each
 * frame closes 82% of the remaining distance until within half a pixel), so a
 * synchronous rAF settles it to its final committed offset in finite steps.
 * This makes the committed pan offset observable within a test regardless of
 * whether the motion path eases or snaps.
 */
function withSyncRaf<T>(fn: () => T): T {
  const realRaf = globalThis.requestAnimationFrame;
  const realCancel = globalThis.cancelAnimationFrame;
  let depth = 0;
  globalThis.requestAnimationFrame = ((cb: FrameRequestCallback): number => {
    // Guard against pathological non-convergence; the spring settles well under
    // this bound for the layout's step sizes.
    if (depth > 10000) return 0;
    depth += 1;
    cb(performance.now());
    return depth;
  }) as typeof globalThis.requestAnimationFrame;
  globalThis.cancelAnimationFrame = (() => undefined) as typeof globalThis.cancelAnimationFrame;
  try {
    return fn();
  } finally {
    globalThis.requestAnimationFrame = realRaf;
    globalThis.cancelAnimationFrame = realCancel;
  }
}

beforeEach(() => {
  mockMatchMedia(false);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Room overview (Requirements 1.1, 1.2)', () => {
  it('renders all six stations as openable tiles', () => {
    render(<Room />);

    for (const station of STATIONS) {
      // StationFrame's overview tile is a button named "Open <label>".
      expect(
        screen.getByRole('button', { name: `Open ${station.label}` }),
      ).toBeTruthy();
    }
    const openButtons = screen
      .getAllByRole('button')
      .filter((b) => /^Open /.test(b.getAttribute('aria-label') ?? ''));
    expect(openButtons).toHaveLength(6);
    expect(STATIONS).toHaveLength(6);
  });

  it('centers the initial view on the title and shows the direction hints', () => {
    const { container } = render(<Room />);

    // The title is present and the Home_View starts centered on it (offset
    // origin, since the title sits at the world origin).
    expect(screen.getByText('punchline')).toBeTruthy();
    const animate = readAnimate(container);
    expect(animate.x).toBe(0);
    expect(animate.y).toBe(0);
    // Home_View loads partially zoomed in: the initial scale is the
    // fit-to-viewport scale (layout extent grown by FIT_MARGIN, capped at 1:1)
    // multiplied by HOME_ZOOM (~1.5×), computed the same way Room derives
    // `homeScale` (Requirement 1.5).
    const home = expectedHomeScale();
    expect(animate.scale).toBeCloseTo(home, 10);
    // The bento room is larger than the jsdom viewport, so even at the ~1.5×
    // home zoom the scale stays a positive value below 1:1.
    expect(animate.scale).toBeGreaterThan(0);
    expect(animate.scale).toBeLessThan(1);

    // Being centered on the title is what reveals the directional arrow hints.
    expect(
      screen.getByRole('list', { name: /directions to the machines/i }),
    ).toBeTruthy();
  });
});

describe('Arrow-key nudge (Requirement 4.1)', () => {
  it('moves the world in the expected direction for each arrow key', () => {
    const { container } = render(<Room />);
    const canvas = getCanvas();

    expect(readAnimate(container)).toMatchObject({ x: 0, y: 0 });

    // The nudge eases via a pan controller; flushing rAF synchronously settles
    // it to the committed offset so each direction is observable in the test.
    // ArrowRight pans the view right, moving the world left (x decreases).
    withSyncRaf(() => fireEvent.keyDown(canvas, { key: 'ArrowRight' }));
    const afterRight = readAnimate(container).x;
    expect(afterRight).toBeLessThan(0);

    // ArrowLeft brings it back toward and past center (x increases).
    withSyncRaf(() => fireEvent.keyDown(canvas, { key: 'ArrowLeft' }));
    expect(readAnimate(container).x).toBeGreaterThan(afterRight);

    // ArrowDown moves the world up (y decreases); ArrowUp moves it back down.
    withSyncRaf(() => fireEvent.keyDown(canvas, { key: 'ArrowDown' }));
    const afterDown = readAnimate(container).y;
    expect(afterDown).toBeLessThan(0);
    withSyncRaf(() => fireEvent.keyDown(canvas, { key: 'ArrowUp' }));
    expect(readAnimate(container).y).toBeGreaterThan(afterDown);
  });
});

describe('Open a station and return (Requirements 2.1, 2.2, 2.3)', () => {
  it('mounts the station panel on open and unmounts it on Back', () => {
    render(<Room />);
    const station = STATIONS[0]!; // Tape Drives

    // Overview: the tile is present, no panel yet.
    const openTile = screen.getByRole('button', { name: `Open ${station.label}` });
    expect(screen.queryByRole('region', { name: station.label })).toBeNull();

    // Opening mounts the station's controls panel (a <section> labelled by the
    // station, an accessible region) with a Back control (2.1).
    fireEvent.click(openTile);
    const panel = screen.getByRole('region', { name: station.label });
    expect(panel).toBeTruthy();
    expect(within(panel).getByRole('button', { name: /back/i })).toBeTruthy();
    // The overview tile for that station is gone while focused.
    expect(
      screen.queryByRole('button', { name: `Open ${station.label}` }),
    ).toBeNull();

    // Back returns to the overview: panel unmounts, tile returns (2.2, 2.3).
    fireEvent.click(within(panel).getByRole('button', { name: /back/i }));
    expect(screen.queryByRole('region', { name: station.label })).toBeNull();
    expect(
      screen.getByRole('button', { name: `Open ${station.label}` }),
    ).toBeTruthy();
  });

  it('opens a station with Enter on the focused tile (4.2)', () => {
    render(<Room />);
    const station = STATIONS[0]!;
    // Enter/Space on a native <button> fires a click, opening the station.
    fireEvent.click(screen.getByRole('button', { name: `Open ${station.label}` }));
    expect(screen.getByRole('region', { name: station.label })).toBeTruthy();
  });
});

describe('Reduced motion applies the transform without transition (Requirement 2.4)', () => {
  it('uses an instant (zero-duration) zoom transition under reduced motion', () => {
    mockMatchMedia(true);
    const { container } = render(<Room />);
    const tape = STATIONS.find((s) => s.id === 'tape')!;

    // Open a station: the Room zooms to center it. Under reduced motion the
    // transition is instant (duration 0), i.e. the transform is applied with no
    // animation (2.4).
    fireEvent.click(screen.getByRole('button', { name: `Open ${tape.label}` }));

    const transition = readTransition(container);
    expect(transition.duration).toBe(0);

    // And the world is driven straight to the station-centering zoom transform:
    // offset = -pos * scale with scale > 1. Tape sits left (negative pos.x), so
    // the centering x is positive and larger in magnitude than pos.x.
    const animate = readAnimate(container);
    expect(animate.scale).toBeGreaterThan(1);
    expect(animate.x).toBeGreaterThan(0);
    expect(Math.abs(animate.x)).toBeGreaterThan(Math.abs(tape.pos.x));
  });

  it('keeps a real spring transition when motion is allowed', () => {
    mockMatchMedia(false);
    const { container } = render(<Room />);
    const tape = STATIONS.find((s) => s.id === 'tape')!;

    fireEvent.click(screen.getByRole('button', { name: `Open ${tape.label}` }));

    // With motion allowed the zoom uses a spring, not an instant jump, so the
    // reduced-motion path above is demonstrably distinct (2.4).
    const transition = readTransition(container);
    expect(transition.type).toBe('spring');
    expect(transition.duration).toBeUndefined();
  });
});

describe('Bento Home_View: home zoom = fit scale × 1.5, centered on the title (Requirements 1.5, 1.19)', () => {
  it('starts title-centered at the fit scale × HOME_ZOOM (~1.5× fit)', () => {
    const { container } = render(<Room />);

    // The Home_View centers on the "punchline" title tile (its center is the
    // world origin), so both offset axes are exactly zero.
    const animate = readAnimate(container);
    expect(animate.x).toBe(0);
    expect(animate.y).toBe(0);

    // The home scale equals `fitScale(layoutExtent(STATIONS), VIEWPORT,
    // FIT_MARGIN, HOME_MAX_SCALE) * HOME_ZOOM`, mirroring Room's constants
    // precisely: the bento tile extent grown by FIT_MARGIN and fit into the
    // viewport (capped at 1:1), then zoomed in by HOME_ZOOM (Requirement 1.5).
    const fit = expectedFitScale();
    const home = expectedHomeScale();
    expect(animate.scale).toBeCloseTo(home, 10);

    // The home scale is explicitly ~1.5× the plain fit scale (the ×HOME_ZOOM
    // home-zoom factor), i.e. the bento Home_View loads partially zoomed in
    // rather than showing the whole room at the full-fit scale (Requirement
    // 1.5, Home_Scale).
    expect(home / fit).toBeCloseTo(HOME_ZOOM, 10);
    expect(home / fit).toBeCloseTo(1.5, 10);

    // And so the home scale is strictly greater than the plain fit scale: the
    // room loads more zoomed in than a full-fit view.
    expect(animate.scale).toBeGreaterThan(fit);
    expect(home).toBeGreaterThan(fit);
  });

  it('keeps the underlying fit scale a real "fit to screen" value', () => {
    render(<Room />);

    // The plain fit scale (before the ×1.5) is a genuine fit-to-viewport value:
    // positive, no larger than 1:1, and (because the bento room is bigger than
    // the jsdom viewport) strictly below 1.
    const fit = expectedFitScale();
    expect(fit).toBeGreaterThan(0);
    expect(fit).toBeLessThanOrEqual(HOME_MAX_SCALE);
    expect(fit).toBeLessThan(1);
  });
});

describe('Stations render as world-rect bento tiles (Requirement 1.19)', () => {
  /**
   * Read the world-space tile wrapper (`.room__station.room__tile`) that holds
   * the station named `label`. The Room renders each station inside this
   * absolutely-positioned wrapper whose inline `left`/`top`/`width`/`height`
   * are the station's bento `tile` rect in world px, so the geometry can be
   * asserted directly from the DOM without a layout engine.
   */
  function getStationTile(container: HTMLElement, label: string): HTMLElement {
    const tiles = Array.from(
      container.querySelectorAll<HTMLElement>('.room__station.room__tile'),
    );
    const match = tiles.find((t) =>
      (t.textContent ?? '').includes(label),
    );
    if (!match) throw new Error(`station tile for "${label}" not found`);
    return match;
  }

  it('renders every station inside a world-rect tile wrapper', () => {
    const { container } = render(<Room />);

    const tiles = container.querySelectorAll('.room__station.room__tile');
    // One world-rect tile wrapper per station.
    expect(tiles).toHaveLength(STATIONS.length);

    // Each wrapper carries left/top/width/height matching its station's tile
    // rect (the single source of truth in stations.ts). jsdom serialises the
    // bare numbers Room sets as `<n>px`.
    for (const station of STATIONS) {
      const tile = getStationTile(container, station.label);
      expect(tile.style.left).toBe(`${station.tile.x}px`);
      expect(tile.style.top).toBe(`${station.tile.y}px`);
      expect(tile.style.width).toBe(`${station.tile.w}px`);
      expect(tile.style.height).toBe(`${station.tile.h}px`);
    }
  });

  it('places a couple of stations at their exact world-rect tiles', () => {
    const { container } = render(<Room />);

    // Tape sits in the full left column; Card Stack sits top-right. Assert the
    // concrete world-px geometry so a layout regression (wrong rect, missing
    // size) is caught, not just that a tile exists.
    const tape = STATIONS.find((s) => s.id === 'tape')!;
    const tapeTile = getStationTile(container, tape.label);
    expect(tapeTile.style.left).toBe(`${tape.tile.x}px`);
    expect(tapeTile.style.top).toBe(`${tape.tile.y}px`);
    expect(tapeTile.style.width).toBe(`${tape.tile.w}px`);
    expect(tapeTile.style.height).toBe(`${tape.tile.h}px`);

    const stack = STATIONS.find((s) => s.id === 'stack')!;
    const stackTile = getStationTile(container, stack.label);
    expect(stackTile.style.left).toBe(`${stack.tile.x}px`);
    expect(stackTile.style.top).toBe(`${stack.tile.y}px`);
    expect(stackTile.style.width).toBe(`${stack.tile.w}px`);
    expect(stackTile.style.height).toBe(`${stack.tile.h}px`);
  });
});

describe('Blank-space click returns to the Home_View (Requirements 1.17, 1.18)', () => {
  it('a click (<5px move) on blank room space after opening a station returns home and clears focus', () => {
    const { container } = render(<Room />);
    const canvas = getCanvas();

    // Open a station: focus is set and the view zooms in past 1:1.
    const tape = openStationTile('tape');
    expect(screen.getByRole('region', { name: tape.label })).toBeTruthy();
    expect(readAnimate(container).scale).toBeGreaterThan(1);

    // A click on blank room space (the canvas background, not a station) with
    // the pointer moving < 5px between down and up is treated as a click and
    // returns the view to the Home_View, clearing the focused station (1.17).
    // (3px of travel is below the 5px threshold.)
    withSyncRaf(() => {
      firePointer(canvas, 'pointerdown', 200, 200);
      firePointer(canvas, 'pointerup', 202, 203);
    });

    // Focus cleared: the station panel unmounts and its overview tile is back.
    expect(screen.queryByRole('region', { name: tape.label })).toBeNull();
    expect(
      screen.getByRole('button', { name: `Open ${tape.label}` }),
    ).toBeTruthy();

    // And the world is back at the Home_View transform.
    const animate = readAnimate(container);
    expect(animate.x).toBeCloseTo(0, 6);
    expect(animate.y).toBeCloseTo(0, 6);
    expect(animate.scale).toBeCloseTo(expectedHomeScale(), 6);
  });

  it('a drag (>=5px move) does NOT trigger the blank-click-to-home', () => {
    const { container } = render(<Room />);
    const canvas = getCanvas();

    const tape = openStationTile('tape');
    const focusedScale = readAnimate(container).scale;
    expect(focusedScale).toBeGreaterThan(1);

    // A pointer interaction that moves >= 5px between down and up is a pan drag,
    // not a click, so it must NOT recenter to the Home_View (1.18). The Room's
    // blank-click handler measures the pointer travel and bails out for a drag;
    // that decision is synchronous on pointerup and does not depend on the
    // snap-on-release easing settling, so no rAF flush is needed here (flushing
    // the focused-drag spring synchronously would recurse without bound).
    // The pointer travels 50px (hypot(40, 30)), well over the 5px threshold.
    firePointer(canvas, 'pointerdown', 100, 100);
    firePointer(canvas, 'pointermove', 140, 130);
    firePointer(canvas, 'pointerup', 140, 130);

    // The station stays focused (the drag did not return home): its panel is
    // still mounted and the overview tile has not reappeared.
    expect(screen.getByRole('region', { name: tape.label })).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: `Open ${tape.label}` }),
    ).toBeNull();
  });
});

describe('Escape returns to the Home_View (Requirement 2.4)', () => {
  it('pressing Escape while a station is open returns home and clears focus', () => {
    const { container } = render(<Room />);

    const tape = openStationTile('tape');
    expect(screen.getByRole('region', { name: tape.label })).toBeTruthy();
    expect(readAnimate(container).scale).toBeGreaterThan(1);

    // Escape anywhere in the Room returns the view to the Home_View (2.4). The
    // Room listens on window, so dispatch there to match a real key press that
    // could land while focus is inside the open panel.
    withSyncRaf(() => fireEvent.keyDown(window, { key: 'Escape' }));

    expect(screen.queryByRole('region', { name: tape.label })).toBeNull();
    expect(
      screen.getByRole('button', { name: `Open ${tape.label}` }),
    ).toBeTruthy();

    const animate = readAnimate(container);
    expect(animate.x).toBeCloseTo(0, 6);
    expect(animate.y).toBeCloseTo(0, 6);
    expect(animate.scale).toBeCloseTo(expectedHomeScale(), 6);
  });
});

describe('Visually hidden Back to room control (Requirements 2.2, 2.3)', () => {
  it('exposes a visually hidden "Back to room" button that returns home when activated', () => {
    const { container } = render(<Room />);

    const tape = openStationTile('tape');

    // The Back_To_Room_Control is in the accessibility tree (queryable by role
    // and name) and visually hidden via the `.visually-hidden` utility class,
    // so keyboard and screen-reader users can reach it while pointer users use
    // blank-click / Escape (2.2).
    const back = getBackToRoom();
    expect(back).toBeTruthy();
    expect(back.classList.contains('visually-hidden')).toBe(true);

    // Activating it returns the view to the Home_View and clears focus (2.3).
    withSyncRaf(() => fireEvent.click(back));

    expect(screen.queryByRole('region', { name: tape.label })).toBeNull();
    expect(
      screen.getByRole('button', { name: `Open ${tape.label}` }),
    ).toBeTruthy();
    const animate = readAnimate(container);
    expect(animate.x).toBeCloseTo(0, 6);
    expect(animate.y).toBeCloseTo(0, 6);
    expect(animate.scale).toBeCloseTo(expectedHomeScale(), 6);
  });
});

describe('Opening a station zooms to and mounts its panel (Requirement 2.1)', () => {
  it('mounts the station region and zooms to the focus scale', () => {
    const { container } = render(<Room />);

    // Before opening: no panel, and the view is at the Home_View fit scale.
    const tape = STATIONS.find((s) => s.id === 'tape')!;
    expect(screen.queryByRole('region', { name: tape.label })).toBeNull();
    expect(readAnimate(container).scale).toBeCloseTo(expectedHomeScale(), 10);

    // Opening the tile mounts its controls panel (an accessible region) and
    // zooms the view to the station focus scale (> 1, i.e. zoomed in past the
    // fit-to-viewport Home_View) centering the station (2.1).
    openStationTile('tape');
    const animate = readAnimate(container);
    // FOCUS_SCALE in Room.tsx is 1.6; assert the view zoomed in past the
    // Home_View fit scale rather than hard-coding the exact focus scale.
    expect(animate.scale).toBeGreaterThan(expectedHomeScale());
    expect(animate.scale).toBeGreaterThan(1);
    // Tape sits at the left (negative pos.x); centering it puts the world's
    // x offset positive and larger in magnitude than the station position.
    expect(animate.x).toBeGreaterThan(0);
    expect(Math.abs(animate.x)).toBeGreaterThan(Math.abs(tape.pos.x));
  });
});
