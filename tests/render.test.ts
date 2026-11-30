/**
 * tests/render.test.ts
 * Renderer smoke test using @napi-rs/canvas
 * Feature: punchline-mvp
 */

import { describe, it, expect } from 'vitest';
import { createCanvas, type SKRSContext2D } from '@napi-rs/canvas';
import { renderDeck, type CanvasFactory } from '../src/lib/render.js';
import { buildDeck } from '../src/lib/deck.js';
import {
  FIDUCIAL_MARGIN,
  FIDUCIAL_SIZE,
  deckImageHeight,
} from '../src/lib/geometry.js';

const factory: CanvasFactory = (w, h) => {
  const c = createCanvas(w, h);
  return {
    width: c.width,
    height: c.height,
    getContext: (type: '2d') => c.getContext(type) as unknown as CanvasRenderingContext2D,
    toBuffer: (mime: string) => c.toBuffer(mime as 'image/png') as Buffer,
  };
};

/** Direct pixel access on the napi canvas. */
function makePixelView(c: ReturnType<typeof createCanvas>) {
  const ctx = c.getContext('2d') as unknown as SKRSContext2D;
  const data = ctx.getImageData(0, 0, c.width, c.height);
  return { data: data.data, width: c.width, height: c.height };
}

describe('renderDeck smoke test', () => {
  it('renders a 2-card deck with non-empty pixels', () => {
    const cards = buildDeck('HELLO WORLD 123 & MORE TEXT ' + 'X'.repeat(60));
    const canvas = renderDeck(cards, factory);
    expect(canvas.width).toBe(1475);
    expect(canvas.height).toBe(deckImageHeight(2));
    const pv = makePixelView(canvas as unknown as ReturnType<typeof createCanvas>);
    // Non-empty: not all pixels are the white background
    let nonWhite = 0;
    for (let i = 0; i < pv.data.length; i += 4) {
      if (pv.data[i]! < 250 || pv.data[i + 1]! < 250 || pv.data[i + 2]! < 250) nonWhite++;
    }
    expect(nonWhite).toBeGreaterThan(1000);
  });

  it('version tag is a 16×8 black block at the top-left corner', () => {
    const cards = buildDeck('A');
    const canvas = renderDeck(cards, factory);
    const pv = makePixelView(canvas as unknown as ReturnType<typeof createCanvas>);
    // Sample centre of the 16×8 block
    const idx = (4 * pv.width + 8) * 4; // y=4, x=8
    const brightness = (pv.data[idx]! + pv.data[idx + 1]! + pv.data[idx + 2]!) / 3;
    expect(brightness).toBeLessThan(10);
  });

  it('fiducial squares are dark at expected corners', () => {
    const cards = buildDeck('A');
    const canvas = renderDeck(cards, factory);
    const pv = makePixelView(canvas as unknown as ReturnType<typeof createCanvas>);
    const h = canvas.height;
    const centers: [number, number][] = [
      [FIDUCIAL_MARGIN + FIDUCIAL_SIZE / 2, FIDUCIAL_MARGIN + FIDUCIAL_SIZE / 2],
      [canvas.width - FIDUCIAL_MARGIN - FIDUCIAL_SIZE / 2, FIDUCIAL_MARGIN + FIDUCIAL_SIZE / 2],
      [FIDUCIAL_MARGIN + FIDUCIAL_SIZE / 2, h - FIDUCIAL_MARGIN - FIDUCIAL_SIZE / 2],
      [canvas.width - FIDUCIAL_MARGIN - FIDUCIAL_SIZE / 2, h - FIDUCIAL_MARGIN - FIDUCIAL_SIZE / 2],
    ];
    for (const [x, y] of centers) {
      const xi = Math.round(x);
      const yi = Math.round(y);
      const idx = (yi * pv.width + xi) * 4;
      const brightness = (pv.data[idx]! + pv.data[idx + 1]! + pv.data[idx + 2]! ) / 3;
      expect(brightness).toBeLessThan(60);
    }
  });

  it('hole for character A (rows 12,1) is dark at its expected position', () => {
    const cards = buildDeck('A');
    const canvas = renderDeck(cards, factory);
    const pv = makePixelView(canvas as unknown as ReturnType<typeof createCanvas>);
    // Card 0 topY = DECK_MARGIN = FIDUCIAL_MARGIN + FIDUCIAL_SIZE = 8 + 24 = 32
    // Row 12 center = 50 px below card top → absolute y = 32 + 50 = 82
    // Column 1 center = COL_FIRST_X = 50.2 → x ≈ 50
    const cardTop = FIDUCIAL_MARGIN + FIDUCIAL_SIZE; // == DECK_MARGIN == 32
    const absY = cardTop + 50;
    const absX = 50;
    const idx = (absY * pv.width + absX) * 4;
    const brightness = (pv.data[idx]! + pv.data[idx + 1]! + pv.data[idx + 2]!) / 3;
    expect(brightness).toBeLessThan(80);
  });
});
