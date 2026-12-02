/**
 * shareLink.ts — share a deck as a link.
 *
 * The link opens Punchline with the deck in the URL fragment (#deck=…), which
 * never leaves the browser (fragments aren't sent to the server). On load the
 * app drops the deck onto the friend's Card stack as "Received", ready to feed
 * into the Card reader.
 */

export interface SharedDeck {
  message: string;
  from?: string;
}

const KEY = 'deck';

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): string {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** The site's own address (no fragment / query). */
export function siteUrl(loc: Pick<Location, 'origin' | 'pathname'> = window.location): string {
  return `${loc.origin}${loc.pathname}`;
}

/** A link that opens Punchline with this deck waiting on the Card stack. */
export function shareLinkFor(deck: SharedDeck, base: string = siteUrl()): string {
  const payload: { m: string; f?: string } = { m: deck.message };
  if (deck.from) payload.f = deck.from;
  return `${base}#${KEY}=${toBase64Url(JSON.stringify(payload))}`;
}

/** Read a shared deck from a URL fragment like "#deck=…" (null if none / invalid). */
export function parseShareHash(hash: string): SharedDeck | null {
  const m = /^#?deck=([A-Za-z0-9_-]+)$/.exec(hash);
  if (!m) return null;
  try {
    const obj = JSON.parse(fromBase64Url(m[1]!)) as { m?: unknown; f?: unknown };
    if (typeof obj.m !== 'string' || obj.m.length === 0 || obj.m.length > 2000) return null;
    const out: SharedDeck = { message: obj.m };
    if (typeof obj.f === 'string' && obj.f.trim()) out.from = obj.f.trim().slice(0, 40);
    return out;
  } catch {
    return null;
  }
}

/** The friendly message that goes with a shared deck. */
export function shareText(deck: SharedDeck, link: string): string {
  const who = deck.from ? `${titleCase(deck.from)} punched you` : 'I punched you';
  return `${who} a secret message on 1960s punch cards! Feed it into the card reader to decode it on Punchline: ${link}`;
}

function titleCase(s: string): string {
  return s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Remembered sender name for the keypunch's "From" field. */
export const NAME_KEY = 'punchline.name.v1';
