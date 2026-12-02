/**
 * useFitCardScale.ts — pick a card scale that fits the element's width.
 *
 * Cards are 1475 px wide at scale 1. Inside the station panel the card must fit
 * the panel, not the whole browser window, or it overflows and gets clipped.
 * Returns a callback ref to put on the container and the scale to pass to
 * <Card>. Works even when the container mounts later (conditional rendering).
 */

import { useCallback, useEffect, useState } from 'react';

const CARD_WIDTH = 1475;

export function useFitCardScale<T extends HTMLElement>(max = 0.82, fallback = 0.28) {
  const [el, setEl] = useState<T | null>(null);
  const [scale, setScale] = useState(fallback);
  const ref = useCallback((node: T | null) => setEl(node), []);

  useEffect(() => {
    if (!el) return;
    const read = () => {
      const cs = window.getComputedStyle(el);
      const pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      const w = el.clientWidth - pad;
      if (w > 0) setScale(Math.min(max, (w - 2) / CARD_WIDTH));
    };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, max]);

  return { ref, scale };
}
