// @vitest-environment jsdom
/**
 * IntroSplash.test.tsx — the opening tape animation.
 *  - it shows the overlay, then calls onDone when the timeline ends;
 *  - a click or any key skips it immediately (onDone called once);
 *  - under reduced motion it renders nothing and finishes straight away.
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
    expect(screen.getByText('punchline')).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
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

  it('does not show under reduced motion', () => {
    mockMatchMedia(true);
    const onDone = vi.fn();
    render(<IntroSplash onDone={onDone} />);
    expect(screen.queryByTestId('intro-splash')).toBeNull();
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
