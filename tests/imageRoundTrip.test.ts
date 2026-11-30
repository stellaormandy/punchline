/**
 * tests/imageRoundTrip.test.ts
 * Property 5: full encode→render→decode round-trip
 * Property 6: resize + JPEG tolerance
 * Feature: punchline-mvp
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { createCanvas, Image } from '@napi-rs/canvas';
import { SUPPORTED_CHARS, sanitise } from '../src/lib/hollerith.js';
import { buildDeck } from '../src/lib/deck.js';
import { renderDeck, type CanvasFactory } from '../src/lib/render.js';
import { decodePixels, type PixelView } from '../src/lib/decodeImage.js';

// ── Helpers ────────────────────────────────────────────────────────────────

const factory: CanvasFactory = (w, h) => {
  const c = createCanvas(w, h);
  return {
    width: c.width,
    height: c.height,
    getContext: (t: '2d') => c.getContext(t) as unknown as CanvasRenderingContext2D,
    toBuffer: (m: string) => c.toBuffer(m as 'image/png') as Buffer,
  };
};

function deckToPixelView(message: string): PixelView {
  const cards = buildDeck(message);
  const cl = renderDeck(cards, factory);
  const raw = cl as unknown as ReturnType<typeof createCanvas>;
  const ctx = raw.getContext('2d');
  const { width, height } = raw;
  const data = ctx.getImageData(0, 0, width, height).data;
  return { data, width, height };
}

/** Scale a PixelView to a new size (synchronous). */
function scalePixels(pv: PixelView, scale: number): PixelView {
  const newW = Math.max(16, Math.round(pv.width * scale));
  const newH = Math.max(16, Math.round(pv.height * scale));

  // Draw original into scaled canvas
  const src = createCanvas(pv.width, pv.height);
  const srcCtx = src.getContext('2d');
  const imgData = srcCtx.createImageData(pv.width, pv.height);
  imgData.data.set(pv.data);
  srcCtx.putImageData(imgData, 0, 0);

  const dst = createCanvas(newW, newH);
  const dstCtx = dst.getContext('2d');
  dstCtx.drawImage(src, 0, 0, newW, newH);

  const data = dstCtx.getImageData(0, 0, newW, newH).data;
  return { data, width: newW, height: newH };
}

/** Re-encode as JPEG and decode back to pixels (async). */
async function reencodeAsJpeg(pv: PixelView, quality: number): Promise<PixelView> {
  const src = createCanvas(pv.width, pv.height);
  const srcCtx = src.getContext('2d');
  const imgData = srcCtx.createImageData(pv.width, pv.height);
  imgData.data.set(pv.data);
  srcCtx.putImageData(imgData, 0, 0);

  // quality in @napi-rs/canvas's toBuffer is a number 0–100 or 0.0–1.0?
  // The API accepts: toBuffer(mimeType: string, quality: number) where quality is 0–100
  const jpegQuality = quality <= 1 ? Math.round(quality * 100) : quality;
  const jpegBuf = src.toBuffer('image/jpeg', jpegQuality);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const finalCanvas = createCanvas(img.width, img.height);
      const finalCtx = finalCanvas.getContext('2d');
      try {
        finalCtx.drawImage(img, 0, 0);
        const data = finalCtx.getImageData(0, 0, img.width, img.height).data;
        resolve({ data, width: img.width, height: img.height });
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = (err) => reject(err);
    img.src = jpegBuf;
  });
}

// Supported chars excluding space (to avoid messages that are entirely spaces)
const nonSpaceChars = Array.from(SUPPORTED_CHARS).filter((c) => c !== ' ');

// ── Property 5: full encode→decode round-trip ─────────────────────────────
// Feature: punchline-mvp, Property 5

describe('Property 5: encode → render → decode round-trip', () => {
  it('recovers the original message for supported chars (1–100)', () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom(...nonSpaceChars), { minLength: 1, maxLength: 100 }).map(
          (a) => a.join(''),
        ),
        (msg: string) => {
          const pv = deckToPixelView(msg);
          const { message } = decodePixels(pv);
          return message === msg;
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ── Property 6: resize + JPEG tolerance ───────────────────────────────────
// Feature: punchline-mvp, Property 6

describe('Property 6: resize and JPEG tolerance', () => {
  it('decodes correctly after PNG scale to 50%–150%', () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom(...nonSpaceChars), { minLength: 1, maxLength: 50 }).map(
          (a) => a.join(''),
        ),
        // Restrict scale so minimum dimension is at least 16px
        fc.double({ min: 0.5, max: 1.5, noNaN: true }),
        (msg: string, scale: number) => {
          const pv = deckToPixelView(msg);
          const scaled = scalePixels(pv, scale);
          const { message } = decodePixels(scaled);
          return message === msg;
        },
      ),
      { numRuns: 50 },
    );
  });

  it('decodes correctly after JPEG re-encoding at quality ≥ 70', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.constantFrom(...nonSpaceChars), { minLength: 1, maxLength: 20 }).map(
          (a) => a.join(''),
        ),
        // quality 70–100 (as percentage)
        fc.integer({ min: 70, max: 100 }),
        async (msg: string, quality: number) => {
          const pv = deckToPixelView(msg);
          const decoded = await reencodeAsJpeg(pv, quality);
          const result = decodePixels(decoded);
          return result.message === msg;
        },
      ),
      { numRuns: 50 },
    );
  });
});

// ── Combined sanity: sanitise + buildDeck + renderDeck + decodePixels ─────

describe('Full pipeline sanity', () => {
  it('roundtrips HELLO WORLD', () => {
    const msg = 'HELLO WORLD';
    const s = sanitise(msg);
    const cards = buildDeck(msg, s);
    const cl = renderDeck(cards, factory);
    const raw = cl as unknown as ReturnType<typeof createCanvas>;
    const ctx = raw.getContext('2d');
    const { width, height } = raw;
    const pv: PixelView = {
      data: ctx.getImageData(0, 0, width, height).data,
      width,
      height,
    };
    const { message } = decodePixels(pv);
    expect(message).toBe(msg);
  });

  it('roundtrips all specials', () => {
    const msg = '&-/.(+!$*);"#@\'=:%?,';
    const pv = deckToPixelView(msg);
    const { message } = decodePixels(pv);
    expect(message).toBe(msg);
  });
});
