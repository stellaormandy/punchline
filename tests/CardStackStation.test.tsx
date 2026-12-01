// @vitest-environment jsdom
/**
 * CardStackStation.test.tsx — example tests for the Card stack station's send
 * fallback and origin indicator (task 13.2).
 *
 * Covers:
 *  - Sending the selected deck uses the Web Share path when the browser can
 *    share files: `navigator.canShare({ files })` is true → `navigator.share`
 *    is called with a file and the download path is NOT used (Requirement 8.5).
 *  - When the browser cannot share files (`navigator.canShare` returns false,
 *    or is absent) → the PNG download path runs instead and `navigator.share`
 *    is NOT called (Requirement 8.6).
 *  - A stack mixing `'created'` and `'received'` decks renders each deck with
 *    the matching origin indicator — a distinct icon PLUS text ("Created" vs
 *    "Received"), conveyed by icon and text and never by colour alone
 *    (Requirements 8.1, 8.8).
 *
 * These are example (not property) tests. They render the real
 * `CardStackStation` inside the real `DeckStoreProvider`. Decks are seeded the
 * way the provider initialises: it reads localStorage once on mount and
 * deserialises the records, so the test pre-populates localStorage with a valid
 * serialised envelope via `serializeDecks` before rendering. No production code
 * is modified.
 *
 * `renderDeckToBlob` is mocked to resolve a tiny Blob so the send/download
 * paths run without real canvas rendering (jsdom has no 2D canvas). The
 * `navigator.canShare`/`navigator.share` APIs are stubbed per test to pick the
 * branch under test, and the anchor-click download path is observed by spying
 * on `HTMLAnchorElement.prototype.click`. `window.matchMedia` and the
 * `URL.createObjectURL`/`revokeObjectURL` object-URL helpers are stubbed
 * because jsdom does not implement them.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';

// Mock the render module so sending/downloading never touches a real canvas
// (jsdom has no 2D context). The station only needs a Blob back.
const renderDeckToBlobMock =
  vi.fn<(cards: unknown) => Promise<Blob>>();
vi.mock('../src/lib/render.js', () => ({
  renderDeckToBlob: (cards: unknown) => renderDeckToBlobMock(cards),
}));

import { CardStackStation } from '../src/components/stations/CardStackStation.js';
import { DeckStoreProvider } from '../src/components/DeckStoreProvider.js';
import {
  SAVED_DECKS_KEY,
  serializeDecks,
  type DeckOrigin,
  type SavedDeckRecord,
} from '../src/lib/savedDecks.js';

/**
 * A minimal in-memory `Storage` implementation. jsdom in this Node setup does
 * not back `localStorage` (it needs `--localstorage-file`), so the provider's
 * `globalThis.localStorage` is stubbed with this. It supports the subset the
 * store uses (`getItem`/`setItem`/`clear`) plus the `Storage` surface.
 */
function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    key: (index: number) => Array.from(map.keys())[index] ?? null,
  };
}

let memoryStorage: Storage;

/** Install a `matchMedia` stub (jsdom does not implement it). */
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

/** Build a saved-deck record. `created` is explicit so stack order is stable. */
function makeRecord(
  id: string,
  message: string,
  origin: DeckOrigin,
  created: number,
): SavedDeckRecord {
  return { id, message, origin, created };
}

/**
 * Seed the store the way `DeckStoreProvider` loads it: write a valid serialised
 * envelope to localStorage so `deserializeDecks` picks it up on mount. Records
 * are stored newest-first (index 0 = top of the stack), matching how the store
 * prepends new decks.
 */
function seedDecks(records: SavedDeckRecord[]): void {
  memoryStorage.setItem(SAVED_DECKS_KEY, serializeDecks(records));
}

/**
 * Replace the global `navigator` with a stub carrying the given Web Share
 * members (omit a member to simulate a browser that lacks it). The real
 * navigator's other members are preserved. Returns the installed object so
 * tests can inspect it. Cast through `unknown` because a partial stub does not
 * structurally satisfy the full `Navigator` interface, which is the point.
 */
function stubNavigator(share?: unknown, canShare?: unknown): void {
  const base: Record<string, unknown> = { ...navigator };
  delete base.share;
  delete base.canShare;
  if (share !== undefined) base.share = share;
  if (canShare !== undefined) base.canShare = canShare;
  vi.stubGlobal('navigator', base as unknown as Navigator);
}

function renderStation() {
  return render(
    <DeckStoreProvider>
      <CardStackStation />
    </DeckStoreProvider>,
  );
}

/** A tiny PNG blob stand-in the mocked renderer resolves. */
function tinyBlob(): Blob {
  return new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], {
    type: 'image/png',
  });
}

beforeEach(() => {
  mockMatchMedia(false);
  memoryStorage = createMemoryStorage();
  vi.stubGlobal('localStorage', memoryStorage);
  renderDeckToBlobMock.mockReset();
  renderDeckToBlobMock.mockResolvedValue(tinyBlob());
  // jsdom has no object-URL support; define both halves so downloadBlob runs,
  // then spy so the download path is observable. Defining first lets spyOn work
  // whether or not the environment already provides these static methods.
  if (typeof URL.createObjectURL !== 'function') {
    (URL as unknown as { createObjectURL: () => string }).createObjectURL = () =>
      'blob:mock';
  }
  if (typeof URL.revokeObjectURL !== 'function') {
    (URL as unknown as { revokeObjectURL: () => void }).revokeObjectURL = () =>
      undefined;
  }
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
  vi.spyOn(URL, 'revokeObjectURL').mockReturnValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Send fallback: Web Share vs download (Requirements 8.5, 8.6)', () => {
  it('shares a file when navigator.canShare({ files }) is true (8.5)', async () => {
    seedDecks([makeRecord('a', 'HELLO', 'created', 2_000)]);

    const canShare = vi.fn<(data: ShareData) => boolean>(() => true);
    const share = vi.fn<(data: ShareData) => Promise<void>>(() =>
      Promise.resolve(),
    );
    stubNavigator(share, canShare);
    const anchorClick = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    renderStation();

    fireEvent.click(screen.getByRole('button', { name: /send deck/i }));

    // The send path renders the deck, then shares the resulting file.
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));

    expect(renderDeckToBlobMock).toHaveBeenCalledTimes(1);

    // canShare was consulted with a files payload, and share received a File.
    expect(canShare).toHaveBeenCalledWith(
      expect.objectContaining({ files: expect.any(Array) }),
    );
    const shareArg = share.mock.calls[0]![0];
    const files = shareArg.files ?? [];
    expect(files).toHaveLength(1);
    expect(files[0]).toBeInstanceOf(File);
    expect(files[0]!.type).toBe('image/png');

    // The download fallback must NOT run when the file was shared.
    expect(anchorClick).not.toHaveBeenCalled();
  });

  it('downloads the PNG when navigator.canShare returns false (8.6)', async () => {
    seedDecks([makeRecord('a', 'HELLO', 'created', 2_000)]);

    const canShare = vi.fn<(data: ShareData) => boolean>(() => false);
    const share = vi.fn<(data: ShareData) => Promise<void>>(() =>
      Promise.resolve(),
    );
    stubNavigator(share, canShare);
    const anchorClick = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    renderStation();

    fireEvent.click(screen.getByRole('button', { name: /send deck/i }));

    // The fallback triggers an anchor click to download the PNG.
    await waitFor(() => expect(anchorClick).toHaveBeenCalledTimes(1));

    expect(renderDeckToBlobMock).toHaveBeenCalledTimes(1);
    // share is never invoked on the download path.
    expect(share).not.toHaveBeenCalled();
    // An object URL was created for the download.
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
  });

  it('downloads the PNG when navigator.canShare is absent (8.6)', async () => {
    seedDecks([makeRecord('a', 'HELLO', 'created', 2_000)]);

    // No canShare / share on the navigator at all: the optional-chaining guard
    // (`navigator.canShare?.(...)`) is falsy, so the download path runs.
    stubNavigator(undefined, undefined);
    const anchorClick = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    renderStation();

    fireEvent.click(screen.getByRole('button', { name: /send deck/i }));

    await waitFor(() => expect(anchorClick).toHaveBeenCalledTimes(1));
    expect(renderDeckToBlobMock).toHaveBeenCalledTimes(1);
  });
});

describe('Origin indicator on a mixed stack (Requirements 8.1, 8.8)', () => {
  it('renders both created and received decks with a distinct icon + text label', () => {
    // Top of the stack is a received deck; a created deck sits behind it. Both
    // origins must be representable in the stack (8.1).
    seedDecks([
      makeRecord('r', 'FROM A FRIEND', 'received', 3_000),
      makeRecord('c', 'MY MESSAGE', 'created', 2_000),
    ]);

    const { container } = renderStation();

    // The store loaded two decks of distinct origin (both kinds in one stack).
    expect(screen.getByText('2 decks')).toBeTruthy();

    /**
     * Assert every origin badge currently in the DOM for the given origin
     * carries BOTH the matching text label AND the matching distinct icon, and
     * never the other origin's icon — so origin is conveyed by icon + text,
     * not colour alone (8.8). Returns how many such badges were found.
     */
    const assertBadgesFor = (origin: DeckOrigin): number => {
      const label = origin === 'created' ? 'Created' : 'Received';
      const ownIcon =
        origin === 'created' ? 'svg.lucide-pencil-line' : 'svg.lucide-inbox';
      const otherIcon =
        origin === 'created' ? 'svg.lucide-inbox' : 'svg.lucide-pencil-line';
      const badges = Array.from(
        container.querySelectorAll<HTMLElement>(
          `.deck-origin[data-origin="${origin}"]`,
        ),
      );
      for (const badge of badges) {
        expect(within(badge).getByText(label)).toBeTruthy();
        expect(badge.querySelector(ownIcon)).toBeTruthy();
        expect(badge.querySelector(otherIcon)).toBeNull();
      }
      return badges.length;
    };

    // The top (and only foregrounded) deck is the received one. Its badge shows
    // the "Received" text + inbox icon; no created badge is foregrounded yet.
    expect(screen.getByText('FROM A FRIEND')).toBeTruthy();
    expect(assertBadgesFor('received')).toBeGreaterThan(0);
    expect(assertBadgesFor('created')).toBe(0);

    // Flip to the created deck: the newly foregrounded deck now renders through
    // the SAME origin indicator with the "Created" text + pencil icon, so BOTH
    // origins are shown with their matching badge in one mixed stack (8.1).
    fireEvent.click(screen.getByRole('button', { name: /next deck/i }));
    expect(screen.getByText('MY MESSAGE')).toBeTruthy();
    expect(assertBadgesFor('created')).toBeGreaterThan(0);
    expect(assertBadgesFor('received')).toBe(0);
  });
});

