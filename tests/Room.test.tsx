// @vitest-environment jsdom
/**
 * Room.test.tsx — example tests for the single-SVG room and its viewBox camera.
 *
 * (Header below describes the original version; the current Room drives a
 * viewBox "camera" on the scene svg instead of a transform on an inner group,
 * and shows station info in an HTML panel outside the svg.)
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
import type { ReactElement, ReactNode } from 'react';
import {
  cleanup,
  fireEvent,
  render as rtlRender,
  screen,
  within,
} from '@testing-library/react';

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

import { Room, TAB_ORDER } from '../src/components/Room.js';
import { DeckStoreProvider } from '../src/components/DeckStoreProvider.js';
import { RoomStateProvider } from '../src/components/RoomStateProvider.js';
import { STATIONS } from '../src/lib/stations.js';

/**
 * The Room's focused-station panels read the shared saved-decks store and the
 * session Room state (loaded deck, wound tape, reels), so render the Room
 * inside both providers — exactly as App.tsx mounts it.
 */
function render(ui: ReactElement) {
  return rtlRender(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <DeckStoreProvider>
        <RoomStateProvider>{children}</RoomStateProvider>
      </DeckStoreProvider>
    ),
  });
}
import {
  HOME_REGION,
  SCENE,
  focusRegion,
  frameRegion,
  viewBoxString,
} from '../src/lib/sceneLayout.js';

/** The scene svg (the camera lives on its animated viewBox). */
function getScene(container: HTMLElement): Element {
  const svg = container.querySelector('svg.room__scene');
  if (!svg) throw new Error('room scene svg not found');
  return svg;
}

/** The viewBox string the Room is currently animating the scene to. */
function readViewBox(container: HTMLElement): string {
  const raw = getScene(container).getAttribute('data-animate');
  const parsed = raw ? (JSON.parse(raw) as { viewBox?: string }) : {};
  return parsed.viewBox ?? '';
}

function readTransition(container: HTMLElement): Record<string, unknown> {
  const raw = getScene(container).getAttribute('data-transition');
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

/** jsdom measures 0×0, so the Room falls back to a 1440×900 screen. */
const HOME_VB = viewBoxString(frameRegion(HOME_REGION, 1440, 900));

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

describe('the room is one svg scene', () => {
  it('renders exactly one svg.room__scene', () => {
    const { container } = render(<Room />);
    expect(container.querySelectorAll('svg.room__scene')).toHaveLength(1);
  });

  it('renders all nine machines as openable buttons, in Tab (data-flow) order', () => {
    render(<Room />);
    const buttons = screen
      .getAllByRole('button')
      .filter((b) => /^Open /.test(b.getAttribute('aria-label') ?? ''));
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(
      TAB_ORDER.map((id) => `Open ${STATIONS.find((s) => s.id === id)!.label}`),
    );
    for (const b of buttons) expect(b.getAttribute('tabindex')).toBe('0');
  });

  it('draws each machine at its fitted art rect inside the scene', () => {
    const { container } = render(<Room />);
    for (const s of SCENE) {
      const art = container.querySelector(`[data-station="${s.id}"] [data-role="machine"]`);
      if (!art) throw new Error(`art for ${s.id} not found`);
      expect(Number(art.getAttribute('x'))).toBeCloseTo(s.drawn.x);
      expect(Number(art.getAttribute('y'))).toBeCloseTo(s.drawn.y);
      expect(Number(art.getAttribute('width'))).toBeCloseTo(s.drawn.w);
      expect(Number(art.getAttribute('height'))).toBeCloseTo(s.drawn.h);
    }
  });

  it('shows every station label and the "punchline" wordmark', () => {
    render(<Room />);
    for (const s of STATIONS) expect(screen.getByTestId(`station-label-${s.id}`).textContent).toBe(s.label);
    expect(screen.getByText('punchline')).toBeTruthy();
  });

  it('draws the nine static data-flow arrows inside the scene', () => {
    const { container } = render(<Room />);
    const flow = container.querySelector('svg.room__scene .room__flow');
    expect(flow?.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelectorAll('.room__flow-line')).toHaveLength(9);
  });

  it('starts on the zoomed-in Home_View camera', () => {
    const { container } = render(<Room />);
    expect(readViewBox(container)).toBe(HOME_VB);
  });
});

describe('clicking a machine focuses it', () => {
  it('opens its info panel and moves the camera to frame it', () => {
    const { container } = render(<Room />);
    expect(screen.queryByRole('region', { name: 'Tape drive' })).toBeNull();
    openStation('tape');
    const vb = readViewBox(container);
    expect(vb).not.toBe(HOME_VB);
    // The camera now frames the tape drive: its framing region is inside the viewBox.
    const [x, y, w, h] = vb.split(' ').map(Number) as [number, number, number, number];
    const r = focusRegion('tape');
    expect(x).toBeLessThanOrEqual(r.x + 0.01);
    expect(y).toBeLessThanOrEqual(r.y + 0.01);
    expect(x + w).toBeGreaterThanOrEqual(r.x + r.w - 0.01);
    expect(y + h).toBeGreaterThanOrEqual(r.y + r.h - 0.01);
    // and it is zoomed in compared with home.
    expect(w).toBeLessThan(Number(HOME_VB.split(' ')[2]));
  });

  it('opens with Enter on a focused machine', () => {
    render(<Room />);
    const btn = screen.getByRole('button', { name: 'Open Printer' });
    fireEvent.keyDown(btn, { key: 'Enter' });
    expect(screen.getByRole('region', { name: 'Printer' })).toBeTruthy();
  });

  it('moves straight to another machine when one is already focused', () => {
    render(<Room />);
    openStation('tape');
    openStation('printer');
    expect(screen.queryByRole('region', { name: 'Tape drive' })).toBeNull();
  });

  it('shows the plain-language explanation in the panel', () => {
    render(<Room />);
    openStation('sorter');
    const region = screen.getByRole('region', { name: 'Sorter' });
    expect(within(region).getByRole('heading', { name: 'Sorter' })).toBeTruthy();
  });
});

describe('returning home', () => {
  it('Escape returns home', () => {
    const { container } = render(<Room />);
    openStation('tape');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: 'Tape drive' })).toBeNull();
    expect(readViewBox(container)).toBe(HOME_VB);
  });

  it('a click on blank scene space returns home', () => {
    const { container } = render(<Room />);
    openStation('tape');
    fireEvent.click(getScene(container));
    expect(screen.queryByRole('region', { name: 'Tape drive' })).toBeNull();
    expect(readViewBox(container)).toBe(HOME_VB);
  });

  it('the hidden "Back to room" control returns home', () => {
    render(<Room />);
    openStation('tape');
    fireEvent.click(screen.getByTestId('back-to-room'));
    expect(screen.queryByRole('region', { name: 'Tape drive' })).toBeNull();
  });
});

describe('camera motion respects reduced motion', () => {
  it('is instant under reduced motion', () => {
    mockMatchMedia(true);
    const { container } = render(<Room />);
    openStation('tape');
    expect(readTransition(container)).toEqual({ duration: 0 });
  });

  it('uses a spring when motion is allowed', () => {
    const { container } = render(<Room />);
    openStation('tape');
    expect(readTransition(container).type).toBe('spring');
  });
});
