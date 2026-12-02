import { describe, expect, it } from 'vitest';
import { FLOW_ORDER, TOUR } from '../src/components/Room';
import { STATIONS } from '../src/lib/stations';
import { buildDeck, decodeDeck } from '../src/lib/deck';
import { SAMPLE_FROM, SAMPLE_MESSAGE } from '../src/components/stations/CardReaderStation';

describe('flow features', () => {
  it('arrow-key order visits every machine once', () => {
    expect([...FLOW_ORDER].sort()).toEqual(STATIONS.map((s) => s.id).sort());
  });
  it('tour stops are real machines', () => {
    const ids = new Set(STATIONS.map((s) => s.id));
    for (const t of TOUR) expect(ids.has(t.id)).toBe(true);
  });
  it('sample deck decodes with its sender', () => {
    const out = decodeDeck(buildDeck(SAMPLE_MESSAGE, undefined, SAMPLE_FROM));
    expect(out.message).toBe(SAMPLE_MESSAGE);
    expect(out.from).toBe(SAMPLE_FROM);
  });
});
