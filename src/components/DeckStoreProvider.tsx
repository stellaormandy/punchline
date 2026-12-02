/**
 * DeckStoreProvider.tsx — the single shared saved-decks store (React context).
 *
 * Owns the in-memory list of persisted deck RECORDS (the source of truth),
 * derives the hydrated UI `decks` (records + rebuilt cards) from them, loads
 * from localStorage on mount, and persists on every add / delete / reorder.
 *
 * All encoding/persistence rules live in `savedDecks.ts`; this file only wraps
 * those pure functions with React state and guarded localStorage access. No
 * encoding or image-format logic is duplicated here.
 *
 * Persistence is best-effort: when localStorage is unavailable (SSR, disabled)
 * or a write fails (quota, private mode), the store keeps working in memory,
 * raises a non-blocking notice flag, and never throws or logs a console error.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  SAVED_DECKS_KEY,
  addRecord,
  deserializeDecks,
  hydrate,
  removeRecord,
  serializeDecks,
  sortDecks as sortDecksPure,
  type DeckOrigin,
  type SavedDeck,
  type SavedDeckRecord,
  type SortKey,
} from '../lib/savedDecks.js';

// ── Public store shape ───────────────────────────────────────────────────────

export interface DeckStore {
  /** Current decks (records + rebuilt cards) in stack order (index 0 = top). */
  decks: SavedDeck[];
  /**
   * Build + prepend + persist a deck with the given origin (default 'created').
   * Returns the newly created hydrated deck. (6.4, 6.5, 7.14, 7.15, 8.2)
   */
  addDeck(message: string, origin?: DeckOrigin, from?: string): SavedDeck;
  /**
   * Convenience wrapper for addDeck(message, 'received'); used by the Card
   * reader station's "Save to stack" control after a successful decode.
   */
  addReceivedDeck(message: string, from?: string): SavedDeck;
  /** Remove a deck by id and persist. (8.4, 12.3) */
  deleteDeck(id: string): void;
  /** Current selection for the stack / send controls. */
  selectDeck(id: string | null): void;
  selectedId: string | null;
  /** Reorder the persisted records in place and persist. (11, 12.3) */
  sortDecks(key: SortKey): void;
  /** Monotonic counters the UI watches to trigger spin animations. (9.2, 9.3) */
  lastSavedAt: number | null;
  lastLoadedAt: number | null;
  /**
   * Non-blocking notice: true when the last persistence attempt failed
   * (quota, private mode, or unavailable storage). In-memory state is kept
   * either way; the UI may surface this as a gentle note. (12.5, 14.7)
   */
  persistenceError: boolean;
}

const DeckStoreContext = createContext<DeckStore | null>(null);

// ── Guarded localStorage access ──────────────────────────────────────────────

/** Return the Storage object if available and usable, else null (SSR/disabled). */
function getLocalStorage(): Storage | null {
  try {
    if (typeof globalThis === 'undefined') return null;
    const ls = (globalThis as { localStorage?: Storage }).localStorage;
    if (!ls) return null;
    return ls;
  } catch {
    // Accessing localStorage can throw in some privacy modes.
    return null;
  }
}

/** Read the raw stored string, or null when storage is unavailable / errors. */
function readRaw(): string | null {
  const ls = getLocalStorage();
  if (ls === null) return null;
  try {
    return ls.getItem(SAVED_DECKS_KEY);
  } catch {
    return null;
  }
}

/** Persist records. Returns true on success, false on any failure. Never throws. */
function writeRecords(records: readonly SavedDeckRecord[]): boolean {
  const ls = getLocalStorage();
  if (ls === null) return false;
  try {
    ls.setItem(SAVED_DECKS_KEY, serializeDecks(records));
    return true;
  } catch {
    // Quota exceeded / private mode: keep in-memory state, report failure.
    return false;
  }
}

// ── Provider ─────────────────────────────────────────────────────────────────

export function DeckStoreProvider({ children }: { children: React.ReactNode }) {
  // Records are the single source of truth; cards are derived via hydrate().
  const [records, setRecords] = useState<SavedDeckRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [lastLoadedAt, setLastLoadedAt] = useState<number | null>(null);
  const [persistenceError, setPersistenceError] = useState<boolean>(false);

  // Always-current records, so back-to-back mutations (e.g. two decks added in
  // the same tick) build on each other instead of on a stale snapshot.
  const recordsRef = useRef<SavedDeckRecord[]>([]);
  const commit = useCallback((next: SavedDeckRecord[]) => {
    recordsRef.current = next;
    setRecords(next);
  }, []);

  // Load once on mount: deserialize guarded raw → records, mark loaded.
  useEffect(() => {
    const loaded = deserializeDecks(readRaw());
    // Keep anything added before the initial load finished.
    const merged = [...recordsRef.current, ...loaded.filter((r) => !recordsRef.current.some((x) => x.id === r.id))];
    commit(merged);
    setLastLoadedAt(Date.now());
  }, []);

  // Derived, hydrated decks. Memoized so cards are rebuilt only when records change.
  const decks = useMemo<SavedDeck[]>(() => hydrate(records), [records]);

  /**
   * Persist the given records and update save/error state. Centralises the
   * guarded write so every mutation path records the same success/failure.
   */
  const persist = useCallback((next: readonly SavedDeckRecord[]): void => {
    const ok = writeRecords(next);
    setPersistenceError(!ok);
    if (ok) setLastSavedAt(Date.now());
  }, []);

  const addDeck = useCallback(
    (message: string, origin: DeckOrigin = 'created', from?: string): SavedDeck => {
      const next = addRecord(recordsRef.current, message, origin, from);
      const created = next[0]!; // addRecord prepends regardless of origin.
      commit(next);
      persist(next);
      return { ...created, cards: hydrate([created])[0]!.cards };
    },
    [commit, persist],
  );

  const addReceivedDeck = useCallback(
    (message: string, from?: string): SavedDeck => addDeck(message, 'received', from),
    [addDeck],
  );

  const deleteDeck = useCallback(
    (id: string): void => {
      const next = removeRecord(recordsRef.current, id);
      commit(next);
      persist(next);
      setSelectedId((cur) => (cur === id ? null : cur));
    },
    [commit, persist],
  );

  const selectDeck = useCallback((id: string | null): void => {
    setSelectedId(id);
  }, []);

  const sortDecks = useCallback(
    (key: SortKey): void => {
      // Sort the hydrated decks (the pure comparator keys off record fields),
      // then persist the reordered RECORDS so the order survives reload.
      const orderedDecks = sortDecksPure(hydrate(recordsRef.current), key);
      const next: SavedDeckRecord[] = orderedDecks.map(
        (d): SavedDeckRecord => ({
          id: d.id,
          created: d.created,
          message: d.message,
          origin: d.origin,
        }),
      );
      commit(next);
      persist(next);
    },
    [commit, persist],
  );

  // Keep the store reference stable where possible; re-create when state changes.
  const store = useMemo<DeckStore>(
    () => ({
      decks,
      addDeck,
      addReceivedDeck,
      deleteDeck,
      selectDeck,
      selectedId,
      sortDecks,
      lastSavedAt,
      lastLoadedAt,
      persistenceError,
    }),
    [
      decks,
      addDeck,
      addReceivedDeck,
      deleteDeck,
      selectDeck,
      selectedId,
      sortDecks,
      lastSavedAt,
      lastLoadedAt,
      persistenceError,
    ],
  );

  return <DeckStoreContext.Provider value={store}>{children}</DeckStoreContext.Provider>;
}

// ── Hook ─────────────────────────────────────────────────────────────────────

/** Access the shared saved-decks store. Throws if used outside the provider. */
export function useDeckStore(): DeckStore {
  const ctx = useContext(DeckStoreContext);
  if (ctx === null) {
    throw new Error('useDeckStore must be used within a DeckStoreProvider');
  }
  return ctx;
}
