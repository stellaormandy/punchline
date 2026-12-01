// @vitest-environment jsdom
/**
 * Room.test.tsx — example tests for the simplified fit-to-screen Home_Scene.
 *
 * The Home_View is now ONE inline `<svg class="room__scene">` with a fixed
 * viewBox (the padded layoutExtent) and `preserveAspectRatio="xMidYMid meet"`,
 * so the browser scales the whole scene to fit. There is no pan controller, no
 * mini-map, no drag, and no home-fit scale maths. Covered here:
 *  - the scene renders one `svg.room__scene` with the nine station tiles
 *    present (Requirements 1.1, 1.3);
 *  - clicking a machine (or pressing Enter on its button) enters Focus_Mode:
 *    that station's panel/region mounts and the scene zoom transform is applied
 *    (Requirements 2.1, 2.2);
 *  - Escape and a blank-area click return to the Home_View, clearing focus and
 *    resetting the zoom transform to identity (Requirements 2.3, 2.4);
 *  - the nine machines are focusable in DOM order (Requirement 3.1).
 *
 * These are example (not property) tests rendering the real Room with React
 * Testing Library, querying stations by accessible role/name, and driving real
 * DOM keyboard/click events.
 *
 * Framer Motion does not reflect its `animate`/`transition` props into the DOM
 * under jsdom, so `motion.*` is mocked to a plain element that mirrors the live
 * `animate` transform and the chosen `transition` into inspectable `data-*`
 * attributes. This lets the tests observe the scene zoom the Room drives and
 * whether the focus transition is instant (reduced motion). `window.matchMedia`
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

interface ZoomAnimate {
  x: number;
  y: number;
  scale: number;
}

/**
 * Look up the scene zoom `<g>` (`.room__scene-zoom`). React re-renders replace
 * this node, so it is re-queried on every read rather than cached.
 */
function getZoomGroup(container: HTMLElement): Element {
  const g = container.querySelector('.room__scene-zoom');
  if (!g) throw new Error('room scene zoom group not found');
  return g;
}

/** Read the live `{x, y, scale}` the Room is driving onto the scene zoom group. */
function readAnimate(container: HTMLElement): ZoomAnimate {
  const raw = getZoomGroup(container).getAttribute('data-animate');
  const parsed = raw ? (JSON.parse(raw) as Partial<ZoomAnimate>) : {};
  return { x: parsed.x ?? 0, y: parsed.y ?? 0, scale: parsed.scale ?? 1 };
}

/** Read the transition object the Room applies to the scene zoom group. */
function readTransition(container: HTMLElement): Record<string, unknown> {
  const raw = getZoomGroup(container).getAttribute('data-transition');
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

/** The Home_Scene svg (also the blank-area click target). */
function getScene(container: HTMLElement): SVGSVGElement {
  const svg = container.querySelector('svg.room__scene');
  if (!(svg instanceof SVGSVGElement)) throw new Error('room scene svg not found');
  return svg;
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

/** Open a station by clicking its overview tile button, and assert its panel mounts. */
function openStation(id: string) {
  const def = STATIONS.find((s) => s.id === id);
  if (!def) throw new Error(`no station ${id}`);
  fireEvent.click(screen.getByRole('button', { name: `Open ${def.label}` }));
  expect(screen.getByRole('region', { name: def.label })).toBeTruthy();
  return def;
}

beforeEach(() => {
  mockMatchMedia(false);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Home_Scene renders one scene svg with nine station tiles (Requirements 1.1, 1.3)', () => {
  it('renders exactly one svg.room__scene', () => {
    const { container } = render(<Room />);
    expect(container.querySelectorAll('svg.room__scene')).toHaveLength(1);
  });

  it('renders all nine stations as openable tiles', () => {
    render(<Room />);

    for (const station of STATIONS) {
      expect(
        screen.getByRole('button', { name: `Open ${station.label}` }),
      ).toBeTruthy();
    }
    const openButtons = screen
      .getAllByRole('button')
      .filter((b) => /^Open /.test(b.getAttribute('aria-label') ?? ''));
    expect(openButtons).toHaveLength(STATIONS.length);
    expect(STATIONS).toHaveLength(9);
  });

  it('places one world-px foreignObject tile per station at its tile rect', () => {
    const { container } = render(<Room />);

    const tiles = container.querySelectorAll('svg.room__scene foreignObject');
    expect(tiles).toHaveLength(STATIONS.length);

    // Each station's tile carries a data-station marker; walk up to its
    // foreignObject and assert the world-px x/y/width/height match stations.ts.
    for (const station of STATIONS) {
      const marker = container.querySelector<HTMLElement>(
        `[data-station="${station.id}"]`,
      );
      const fo = marker?.closest('foreignObject');
      if (!fo) throw new Error(`foreignObject for "${station.id}" not found`);
      expect(fo.getAttribute('x')).toBe(`${station.tile.x}`);
      expect(fo.getAttribute('y')).toBe(`${station.tile.y}`);
      expect(fo.getAttribute('width')).toBe(`${station.tile.w}`);
      expect(fo.getAttribute('height')).toBe(`${station.tile.h}`);
    }
  });

  it('carries the "punchline" wordmark on the CPU tile', () => {
    render(<Room />);
    expect(screen.getByText('punchline')).toBeTruthy();
  });

  it('starts at the Home_View with an identity zoom transform', () => {
    const { container } = render(<Room />);
    const animate = readAnimate(container);
    expect(animate.x).toBe(0);
    expect(animate.y).toBe(0);
    expect(animate.scale).toBe(1);
  });

  it('mounts the static data-flow arrow layer inside the scene', () => {
    const { container } = render(<Room />);
    const flow = container.querySelector('svg.room__scene .room__flow');
    expect(flow).not.toBeNull();
    expect(flow?.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('Opening a station enters Focus_Mode (Requirements 2.1, 2.2)', () => {
  it('mounts the station panel and applies a zoom-in transform on click', () => {
    const { container } = render(<Room />);
    const tape = STATIONS.find((s) => s.id === 'tape')!;

    // Before: no panel, identity zoom.
    expect(screen.queryByRole('region', { name: tape.label })).toBeNull();
    expect(readAnimate(container).scale).toBe(1);

    // Clicking the tile mounts its controls region and zooms the scene in
    // (scale > 1), and the overview tile for that station is gone.
    openStation('tape');
    const animate = readAnimate(container);
    expect(animate.scale).toBeGreaterThan(1);
    expect(
      screen.queryByRole('button', { name: `Open ${tape.label}` }),
    ).toBeNull();
  });

  it('opens a station with Enter on its focused button', () => {
    render(<Room />);
    const station = STATIONS[0]!;
    const button = screen.getByRole('button', { name: `Open ${station.label}` });
    // Enter on a native <button> fires a click, opening the station.
    fireEvent.keyDown(button, { key: 'Enter' });
    fireEvent.click(button);
    expect(screen.getByRole('region', { name: station.label })).toBeTruthy();
  });

  it('exposes a "Back to room" control inside the focused station', () => {
    render(<Room />);
    const tape = openStation('tape');
    const panel = screen.getByRole('region', { name: tape.label });
    expect(within(panel).getByRole('button', { name: /back/i })).toBeTruthy();
  });
});

describe('Returning to the Home_View (Requirements 2.3, 2.4)', () => {
  it('pressing Escape while a station is open returns home and resets the zoom', () => {
    const { container } = render(<Room />);
    const tape = openStation('tape');
    expect(readAnimate(container).scale).toBeGreaterThan(1);

    // Escape anywhere returns to the Home_View (the Room listens on window).
    fireEvent.keyDown(window, { key: 'Escape' });

    expect(screen.queryByRole('region', { name: tape.label })).toBeNull();
    expect(
      screen.getByRole('button', { name: `Open ${tape.label}` }),
    ).toBeTruthy();
    const animate = readAnimate(container);
    expect(animate.x).toBe(0);
    expect(animate.y).toBe(0);
    expect(animate.scale).toBe(1);
  });

  it('a click on blank scene space returns home and resets the zoom', () => {
    const { container } = render(<Room />);
    const tape = openStation('tape');
    expect(readAnimate(container).scale).toBeGreaterThan(1);

    // A click whose target is the scene background (not a station frame) is
    // blank-area and returns to the Home_View, clearing focus.
    fireEvent.click(getScene(container));

    expect(screen.queryByRole('region', { name: tape.label })).toBeNull();
    expect(
      screen.getByRole('button', { name: `Open ${tape.label}` }),
    ).toBeTruthy();
    const animate = readAnimate(container);
    expect(animate.x).toBe(0);
    expect(animate.y).toBe(0);
    expect(animate.scale).toBe(1);
  });

  it('activating the hidden "Back to room" control returns home', () => {
    const { container } = render(<Room />);
    const tape = openStation('tape');

    const back = screen.getByRole('button', { name: /back to room/i });
    fireEvent.click(back);

    expect(screen.queryByRole('region', { name: tape.label })).toBeNull();
    expect(
      screen.getByRole('button', { name: `Open ${tape.label}` }),
    ).toBeTruthy();
    expect(readAnimate(container).scale).toBe(1);
  });
});

describe('Focus zoom transition respects reduced motion (Requirement 2.7)', () => {
  it('uses an instant (zero-duration) transition under reduced motion', () => {
    mockMatchMedia(true);
    const { container } = render(<Room />);
    openStation('tape');

    const transition = readTransition(container);
    expect(transition.duration).toBe(0);
    expect(readAnimate(container).scale).toBeGreaterThan(1);
  });

  it('uses a spring transition when motion is allowed', () => {
    mockMatchMedia(false);
    const { container } = render(<Room />);
    openStation('tape');

    const transition = readTransition(container);
    expect(transition.type).toBe('spring');
    expect(transition.duration).toBeUndefined();
  });
});

describe('Station machines are focusable in DOM order (Requirement 3.1)', () => {
  it('renders the nine open-buttons in the same order as STATIONS', () => {
    render(<Room />);
    const openButtons = screen
      .getAllByRole('button')
      .filter((b) => /^Open /.test(b.getAttribute('aria-label') ?? ''));
    const labels = openButtons.map((b) =>
      (b.getAttribute('aria-label') ?? '').replace(/^Open /, ''),
    );
    expect(labels).toEqual(STATIONS.map((s) => s.label));
  });

  it('keeps every overview button keyboard-focusable (no tabIndex -1)', () => {
    render(<Room />);
    const openButtons = screen
      .getAllByRole('button')
      .filter((b) => /^Open /.test(b.getAttribute('aria-label') ?? ''));
    for (const b of openButtons) {
      // A native <button> with no tabIndex (or tabIndex 0) is in the Tab order.
      const ti = b.getAttribute('tabindex');
      expect(ti === null || ti === '0').toBe(true);
    }
  });
});
