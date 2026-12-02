/**
 * Keypunch.tsx — animates hole-by-hole punching over a Card.
 *
 * Uses requestAnimationFrame timing to tick forward one hole per step.
 * Respects prefers-reduced-motion by jumping to the final frame.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card as CardModel } from '../lib/deck.js';
import { COLUMNS, HOLE_H, HOLE_W, colX, rowY } from '../lib/geometry.js';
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

  // Chads: the little paper bits a keypunch knocks out of each hole. They pop
  // out of the card and fall away as the holes are punched.
  const s = scale ?? 0.55;
  const card = cards[cardIndex];
  const holePos = useMemo(() => {
    const out: { x: number; y: number }[] = [];
    if (!card) return out;
    for (let col = 1; col <= COLUMNS; col++) {
      for (const row of card.columns[col - 1]!) out.push({ x: colX(col), y: rowY(row) });
    }
    return out;
  }, [card]);
  const [chads, setChads] = useState<{ id: number; x: number; y: number; dx: number; r: number }[]>([]);
  const chadId = useRef(0);
  useEffect(() => {
    if (!animating || prefersReduced || !Number.isFinite(revealed) || revealed <= 0) return;
    const i = revealed - 1;
    if (i % 2 !== 0 || i >= holePos.length) return;
    const p = holePos[i]!;
    const id = ++chadId.current;
    setChads((cur) => [
      ...cur.slice(-24),
      { id, x: p.x, y: p.y, dx: (Math.random() - 0.5) * 60, r: (Math.random() - 0.5) * 540 },
    ]);
    const t = window.setTimeout(() => setChads((cur) => cur.filter((c) => c.id !== id)), 950);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealed]);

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
    <div className="keypunch-anim">
      <Card
        card={cards[cardIndex]!}
        scale={scale}
        onHoleClick={onHoleClick}
        revealed={revealed}
      />
      <div className="keypunch-anim__chads" aria-hidden="true">
        {chads.map((c) => (
          <span
            key={c.id}
            className="chad"
            style={
              {
                left: `${(c.x - HOLE_W / 2) * s}px`,
                top: `${(c.y - HOLE_H / 2) * s}px`,
                width: `${HOLE_W * s}px`,
                height: `${HOLE_H * s}px`,
                '--dx': `${c.dx}px`,
                '--r': `${c.r}deg`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}
