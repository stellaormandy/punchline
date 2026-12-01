/**
 * Keypunch.tsx — animates hole-by-hole punching over a Card.
 *
 * Uses requestAnimationFrame timing to tick forward one hole per step.
 * Respects prefers-reduced-motion by jumping to the final frame.
 */

import { useEffect, useRef, useState } from 'react';
import type { Card as CardModel } from '../lib/deck.js';
import { COLUMNS } from '../lib/geometry.js';
import { Card } from './Card.js';

// Count total punched holes across all cards.
function countHoles(cards: CardModel[]): number {
  let n = 0;
  for (const card of cards) {
    for (let col = 1; col <= COLUMNS; col++) {
      n += card.columns[col - 1]!.size;
    }
  }
  return n;
}

export interface KeypunchProps {
  cards: CardModel[];
  /** Set true to run the punch animation. */
  animating: boolean;
  /** Called when the animation finishes. */
  onDone?: () => void;
  /** Current card index to show. */
  cardIndex?: number;
  onHoleClick?: (col: number, row: number) => void;
  scale?: number;
}

export function Keypunch({
  cards,
  animating,
  onDone,
  cardIndex = 0,
  onHoleClick,
  scale,
}: KeypunchProps) {
  const totalHoles = countHoles(cards);
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const [revealed, setRevealed] = useState<number>(
    animating && !prefersReduced ? 0 : Infinity,
  );
  const rafRef = useRef<number | null>(null);
  const stepRef = useRef(0);

  useEffect(() => {
    if (!animating) {
      setRevealed(Infinity);
      return;
    }
    if (prefersReduced) {
      setRevealed(Infinity);
      onDone?.();
      return;
    }

    stepRef.current = 0;
    setRevealed(0);

    // ~40 holes per second; each step reveals one hole.
    const STEP_MS = 25;
    let last = performance.now();

    function tick(now: number) {
      if (now - last >= STEP_MS) {
        stepRef.current++;
        setRevealed(stepRef.current);
        last = now;
        if (stepRef.current >= totalHoles) {
          onDone?.();
          return;
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    }

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animating]);

  if (!cards[cardIndex]) return null;

  return (
    <Card
      card={cards[cardIndex]!}
      scale={scale}
      onHoleClick={onHoleClick}
      revealed={revealed}
    />
  );
}
