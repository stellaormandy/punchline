import { describe, expect, it } from 'vitest';
import { buildDeck, decodeDeck, orderCardsBySeq } from '../src/lib/deck';
import { parseShareHash, shareLinkFor, shareText } from '../src/lib/shareLink';

describe('FROM header card', () => {
  it('adds a header card and decodes the sender separately', () => {
    const cards = buildDeck('HELLO THERE', undefined, 'Stella');
    expect(cards).toHaveLength(2);
    expect(cards[0]!.seqNum).toBe('PNCH0000');
    const out = decodeDeck(cards);
    expect(out.message).toBe('HELLO THERE');
    expect(out.from).toBe('STELLA');
  });

  it('keeps decks without a name unchanged', () => {
    const cards = buildDeck('HELLO');
    expect(cards).toHaveLength(1);
    expect(decodeDeck(cards).from).toBeUndefined();
  });

  it('header card sorts first even when shuffled', () => {
    const cards = buildDeck('A'.repeat(150), undefined, 'ADA');
    const { cards: ordered } = orderCardsBySeq([cards[2]!, cards[0]!, cards[1]!, cards[3]!].filter(Boolean));
    const out = decodeDeck(ordered);
    expect(out.from).toBe('ADA');
    expect(out.message).toBe('A'.repeat(150));
  });
});

describe('share links', () => {
  it('round-trips a deck through the URL fragment', () => {
    const link = shareLinkFor({ message: 'HI THERE!', from: 'STELLA' }, 'https://example.com/');
    const hash = link.slice(link.indexOf('#'));
    expect(parseShareHash(hash)).toEqual({ message: 'HI THERE!', from: 'STELLA' });
  });

  it('rejects junk', () => {
    expect(parseShareHash('#deck=@@@')).toBeNull();
    expect(parseShareHash('#other=abc')).toBeNull();
    expect(parseShareHash('')).toBeNull();
  });

  it('writes a friendly message with the link', () => {
    expect(shareText({ message: 'X', from: 'STELLA' }, 'L')).toMatch(/^Stella punched you .* L$/);
    expect(shareText({ message: 'X' }, 'L')).toMatch(/^I punched you/);
  });
});
