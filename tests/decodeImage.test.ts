/**
 * tests/decodeImage.test.ts
 * Unit tests for src/lib/decodeImage.ts
 * Feature: punchline-mvp
 */

import { describe, it, expect } from 'vitest';
import { createCanvas } from '@napi-rs/canvas';
import { renderDeck, type CanvasFactory } from '../src/lib/render.js';
import { buildDeck } from '../src/lib/deck.js';
import {
  decodePixels,
  UnknownVersionError,
  InvalidDeckError,
  type PixelView,
} from '../src/lib/decodeImage.js';
import {
  FIDUCIAL_MARGIN,
  FIDUCIAL_SIZE,
} from '../src/lib/geometry.js';

// ── Helpers ────────────────────────────────────────────────────────────────

const factory: CanvasFactory = (w, h) => {
  const c = createCanvas(w, h);
  return {
    width: c.width,
    height: c.height,
    getContext: (type: '2d') => c.getContext(type) as unknown as CanvasRenderingContext2D,
    toBuffer: (mime: string) => c.toBuffer(mime as 'image/png') as Buffer,
  };
};

function renderToPixelView(message: string): PixelView {
  const cards = buildDeck(message);
  const canvasLike = renderDeck(cards, factory);
  const raw = canvasLike as unknown as ReturnType<typeof createCanvas>;
  const ctx = raw.getContext('2d');
  const data = ctx.getImageData(0, 0, raw.width, raw.height);
  return { data: data.data, width: raw.width, height: raw.height };
}

function cloneView(p: PixelView): PixelView {
  return { data: new Uint8ClampedArray(p.data), width: p.width, height: p.height };
}

// ── Tests ──────────────────────────────────────────────────────────────────

describe('decodePixels — clean decode', () => {
  it('decodes a punched message back to the original', () => {
    const msg = 'HELLO WORLD';
    const pv = renderToPixelView(msg);
    const { message } = decodePixels(pv);
    expect(message).toBe(msg);
  });

  it('decodes digits and specials', () => {
    const msg = '1234567890 &-/';
    const pv = renderToPixelView(msg);
    const { message } = decodePixels(pv);
    expect(message).toBe(msg);
  });

  it('decodes a 2-card message', () => {
    const msg = 'A'.repeat(73);
    const pv = renderToPixelView(msg);
    const { message } = decodePixels(pv);
    expect(message).toBe(msg);
  });
});

describe('decodePixels — version tag mismatch', () => {
  it('throws UnknownVersionError when top-left version block is bright', () => {
    const pv = renderToPixelView('HI');
    const clone = cloneView(pv);
    // Paint the 16×8 version block white to destroy the tag
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 16; x++) {
        const i = (y * clone.width + x) * 4;
        clone.data[i] = 255;
        clone.data[i + 1] = 255;
        clone.data[i + 2] = 255;
        clone.data[i + 3] = 255;
      }
    }
    expect(() => decodePixels(clone)).toThrow(UnknownVersionError);
  });
});

describe('decodePixels — invalid deck (no fiducials)', () => {
  it('throws InvalidDeckError when fiducials are removed', () => {
    const pv = renderToPixelView('TEST');
    const clone = cloneView(pv);
    // Paint fiducial regions white
    const h = clone.height;
    const w = clone.width;
    const corners: [number, number][] = [
      [FIDUCIAL_MARGIN, FIDUCIAL_MARGIN],
      [w - FIDUCIAL_MARGIN - FIDUCIAL_SIZE, FIDUCIAL_MARGIN],
      [FIDUCIAL_MARGIN, h - FIDUCIAL_MARGIN - FIDUCIAL_SIZE],
      [w - FIDUCIAL_MARGIN - FIDUCIAL_SIZE, h - FIDUCIAL_MARGIN - FIDUCIAL_SIZE],
    ];
    for (const [cx, cy] of corners) {
      for (let dy = 0; dy < FIDUCIAL_SIZE; dy++) {
        for (let dx = 0; dx < FIDUCIAL_SIZE; dx++) {
          const idx = ((cy + dy) * w + (cx + dx)) * 4;
          clone.data[idx] = 255;
          clone.data[idx + 1] = 255;
          clone.data[idx + 2] = 255;
          clone.data[idx + 3] = 255;
        }
      }
    }
    expect(() => decodePixels(clone)).toThrow(InvalidDeckError);
  });
});

describe('decodePixels — warning: unreadable column', () => {
  it('emits unreadable-col warning and continues decoding', () => {
    const msg = 'ABC';
    const pv = renderToPixelView(msg);
    const clone = cloneView(pv);
    // Corrupt column 1 by painting a full-row black stripe (fake random punches)
    // We will just fill the column with mid-grey (ambiguous brightness)
    const { width } = clone;
    for (let y = 0; y < 650; y++) {
      for (let xd = 0; xd < 17; xd++) {
        const xi = Math.round(50.2 - 8.7 + xd);
        const idx = (y * width + xi) * 4;
        // mid-grey: will be sampled as dark (< 128) for every row → unrecognised pattern
        clone.data[idx] = 10;
        clone.data[idx + 1] = 10;
        clone.data[idx + 2] = 10;
        clone.data[idx + 3] = 255;
      }
    }
    const result = decodePixels(clone);
    const warned = result.warnings.some(
      (w) => w.type === 'unreadable-col' && w.cardIndex === 0,
    );
    expect(warned).toBe(true);
  });
});

describe('decodePixels — warning: out-of-order and missing cards', () => {
  it('emits out-of-order warning when cards are reversed', () => {
    const msg = 'A'.repeat(144); // 2 cards
    const cards = buildDeck(msg);
    // Render reversed deck
    const reversed = [cards[1]!, cards[0]!];
    const canvasLike = renderDeck(reversed, factory);
    const raw = canvasLike as unknown as ReturnType<typeof createCanvas>;
    const ctx = raw.getContext('2d');
    const data = ctx.getImageData(0, 0, raw.width, raw.height);
    const pv: PixelView = { data: data.data, width: raw.width, height: raw.height };

    const { warnings } = decodePixels(pv);
    const hasOOO = warnings.some((w) => w.type === 'out-of-order');
    expect(hasOOO).toBe(true);
  });
});
