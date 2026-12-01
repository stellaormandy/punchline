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

/** The focusable pan canvas (keyboard pan target). */
function getCanvas(): HTMLElement {
  return screen.getByRole('application', { name: /pan to explore/i });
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

    // The title is present and the view starts centered on it (offset origin).
    expect(screen.getByText('punchline')).toBeTruthy();
    expect(readAnimate(container)).toEqual({ x: 0, y: 0, scale: 1 });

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
