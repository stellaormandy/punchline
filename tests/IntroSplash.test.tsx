// @vitest-environment jsdom
/**
 * IntroSplash.test.tsx — the opening intro animation (type the title, then a
 * blue data arrow wakes the machines along the data path).
 *  - it shows the overlay with the "punchline" title, then calls onDone once
 *    at the end of the timeline;
 *  - a click or any key skips it immediately (onDone called once);
 *  - under reduced motion it renders nothing and finishes straight away, so the
 *    finished room shows at once.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { IntroSplash } from '../src/components/IntroSplash.js';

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

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('IntroSplash', () => {
  it('plays, then calls onDone once at the end of the timeline', () => {
    vi.useFakeTimers();
    mockMatchMedia(false);
    const onDone = vi.fn();
    render(<IntroSplash onDone={onDone} />);
    expect(screen.getByTestId('intro-splash')).toBeTruthy();
    // The title reads "punchline" (in the room's title place).
    expect(screen.getByText('punchline')).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(12000);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('calls onFadeStart before it finishes', () => {
    vi.useFakeTimers();
    mockMatchMedia(false);
    const onDone = vi.fn();
    const onFadeStart = vi.fn();
    render(<IntroSplash onDone={onDone} onFadeStart={onFadeStart} />);
    act(() => {
      vi.advanceTimersByTime(12000);
    });
    expect(onFadeStart).toHaveBeenCalledTimes(1);
    // The fade starts before onDone fires.
    expect(onFadeStart.mock.invocationCallOrder[0]).toBeLessThan(
      onDone.mock.invocationCallOrder[0]!,
    );
  });

  it('is skipped by a click', () => {
    mockMatchMedia(false);
    const onDone = vi.fn();
    render(<IntroSplash onDone={onDone} />);
    fireEvent.click(screen.getByTestId('intro-splash'));
    fireEvent.click(screen.getByTestId('intro-splash'));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('is skipped by any key', () => {
    mockMatchMedia(false);
    const onDone = vi.fn();
    render(<IntroSplash onDone={onDone} />);
    fireEvent.keyDown(window, { key: 'a' });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('does not show under reduced motion (finished room shows at once)', () => {
    mockMatchMedia(true);
    const onDone = vi.fn();
    render(<IntroSplash onDone={onDone} />);
    expect(screen.queryByTestId('intro-splash')).toBeNull();
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
