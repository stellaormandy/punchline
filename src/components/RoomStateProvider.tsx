/**
 * RoomStateProvider.tsx — shared Room state: what is on which machine right now.
 *
 * The saved-decks store (DeckStoreProvider) is the card library. This provider
 * models the rest of the room so the data-flow story works end to end:
 *
 *  - `focusedId`     — which machine the camera is focused on (null = home).
 *                      Stations can send the user to another machine.
 *  - `memory`        — what is in the CPU's memory: the last message read in
 *                      by the card reader or loaded from tape.
 *  - `loadedDeck`    — the message mounted on the tape drive, ready to wind.
 *  - `tape`          — the wound tape on the drive (a strip of 7-track dots).
 *  - `reels`         — reels filed on the tape storage rack. Persisted.
 *  - `activity`      — which machines are animating right now (and how), so
 *                      the room can play their animations and blink the CPU.
 *  - `log`           — a short history of data moving between machines, shown
 *                      at the CPU.
 *
 * Physical rules: storing a reel takes it off the drive (the drive is then
 * empty); loading a reel takes it off the rack and mounts it on the drive, so a
 * reel is never in two places at once.
 */

import { playMachineSound } from '../lib/sound.js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { StationId } from '../lib/stations.js';

/** A deck mounted on the tape drive, ready to wind to tape. */
export interface LoadedDeck {
  id: string;
  message: string;
}

/** A magnetic tape wound from a loaded deck. */
export interface WoundTape {
  id: string;
  message: string;
  /** 7-track dot pattern, one stripe (column) per character. */
  tracks: TapeStripe[];
}

/** One character as a 7-track stripe: true = magnetized dot. */
export type TapeStripe = boolean[];

/** A reel filed on the Tape storage rack. */
export interface StoredReel {
  id: string;
  message: string;
  created: number;
  tape: WoundTape;
}

/** One line in the CPU's activity log. */
export interface LogEntry {
  id: number;
  at: number;
  text: string;
}

export interface RoomState {
  focusedId: StationId | null;
  setFocusedId(id: StationId | null): void;

  /** What is in the CPU's memory (last message read or loaded). */
  memory: string | null;
  /** @deprecated alias of `memory`, kept for older callers. */
  decodedMessage: string | null;
  setDecodedMessage(message: string | null): void;

  loadedDeck: LoadedDeck | null;
  loadDeck(deck: LoadedDeck): void;
  clearLoadedDeck(): void;
  /** Wipe the CPU's memory (the reel on the tape drive stays put). */
  clearMemory(): void;

  tape: WoundTape | null;
  /** Wind the loaded deck onto tape. Returns null when nothing is loaded. */
  windToTape(): WoundTape | null;

  reels: StoredReel[];
  /** File the wound tape on the rack; this takes it off the drive. */
  storeReel(): StoredReel | null;
  /** Take a reel off the rack and mount it on the drive. */
  loadReel(id: string): void;
  /** Throw a reel away. */
  deleteReel(id: string): void;

  /** Machines currently animating, and what they are doing. */
  activity: Partial<Record<StationId, string>>;
  /** Play `kind` on `station` for `ms` milliseconds. */
  pulse(station: StationId, kind: string, ms: number): void;

  log: LogEntry[];
  addLog(text: string): void;
}

const RoomStateContext = createContext<RoomState | null>(null);

/** 7 tracks: 6 data bits + 1 parity. */
const TAPE_TRACKS = 7;

/**
 * Encode one character as a 7-track stripe for the tape visualisation: 6 data
 * bits from the char code (low 6 bits) plus an odd-parity bit. Display-only;
 * it never feeds card decoding.
 */
export function charToStripe(ch: string): TapeStripe {
  const code = ch.charCodeAt(0);
  const data: boolean[] = [];
  let ones = 0;
  for (let b = 5; b >= 0; b--) {
    const bit = ((code >> b) & 1) === 1;
    if (bit) ones++;
    data.push(bit);
  }
  const parity = ones % 2 === 0;
  return [...data, parity].slice(0, TAPE_TRACKS);
}

/** Build the 7-track strip for a message (one stripe per character). */
export function messageToTape(id: string, message: string): WoundTape {
  return { id, message, tracks: Array.from(message, (ch) => charToStripe(ch)) };
}

// ── Reel persistence ─────────────────────────────────────────────────────────

export const REELS_KEY = 'punchline.reels.v1';

interface ReelRecord {
  id: string;
  message: string;
  created: number;
}

/** Parse stored reels; anything malformed is skipped, never throws. */
export function deserializeReels(raw: string | null): StoredReel[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: StoredReel[] = [];
    for (const r of parsed) {
      if (typeof r !== 'object' || r === null) continue;
      const rec = r as Record<string, unknown>;
      if (typeof rec.id !== 'string' || typeof rec.message !== 'string') continue;
      const created = typeof rec.created === 'number' ? rec.created : Date.now();
      out.push({
        id: rec.id,
        message: rec.message,
        created,
        tape: messageToTape(rec.id, rec.message),
      });
    }
    return out;
  } catch {
    return [];
  }
}

export function serializeReels(reels: readonly StoredReel[]): string {
  const records: ReelRecord[] = reels.map((r) => ({ id: r.id, message: r.message, created: r.created }));
  return JSON.stringify(records);
}

function storage(): Storage | null {
  try {
    return typeof globalThis !== 'undefined' && globalThis.localStorage ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

let idCounter = 0;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

const LOG_MAX = 8;

export function RoomStateProvider({ children }: { children: React.ReactNode }) {
  const [focusedId, setFocusedId] = useState<StationId | null>(null);
  const [memory, setMemory] = useState<string | null>(null);
  const [loadedDeck, setLoadedDeck] = useState<LoadedDeck | null>(null);
  const [tape, setTape] = useState<WoundTape | null>(null);
  const [reels, setReels] = useState<StoredReel[]>(() => {
    try {
      return deserializeReels(storage()?.getItem(REELS_KEY) ?? null);
    } catch {
      return [];
    }
  });
  const [activity, setActivity] = useState<Partial<Record<StationId, string>>>({});
  const [log, setLog] = useState<LogEntry[]>([]);
  const timers = useRef(new Map<StationId, number>());
  const logId = useRef(0);

  // Persist reels whenever the rack changes.
  useEffect(() => {
    try {
      storage()?.setItem(REELS_KEY, serializeReels(reels));
    } catch {
      /* best effort */
    }
  }, [reels]);

  // Clear pending animation timers on unmount.
  useEffect(() => {
    const map = timers.current;
    return () => {
      for (const t of map.values()) window.clearTimeout(t);
    };
  }, []);

  const pulse = useCallback((station: StationId, kind: string, ms: number) => {
    playMachineSound(station, kind, ms);
    setActivity((prev) => ({ ...prev, [station]: kind }));
    const old = timers.current.get(station);
    if (old !== undefined) window.clearTimeout(old);
    const t = window.setTimeout(() => {
      timers.current.delete(station);
      setActivity((prev) => {
        const next = { ...prev };
        delete next[station];
        return next;
      });
    }, ms);
    timers.current.set(station, t);
  }, []);

  const addLog = useCallback((text: string) => {
    logId.current += 1;
    const entry = { id: logId.current, at: Date.now(), text };
    setLog((prev) => [entry, ...prev].slice(0, LOG_MAX));
  }, []);

  const setDecodedMessage = useCallback((message: string | null) => setMemory(message), []);

  const loadDeck = useCallback((deck: LoadedDeck) => {
    setLoadedDeck(deck);
    setMemory(deck.message);
    setTape(null);
  }, []);

  const clearLoadedDeck = useCallback(() => {
    setLoadedDeck(null);
    setTape(null);
  }, []);

  const clearMemory = useCallback(() => {
    setMemory(null);
    setLoadedDeck(null);
  }, []);

  const windToTape = useCallback((): WoundTape | null => {
    if (!loadedDeck) return null;
    const wound = messageToTape(loadedDeck.id, loadedDeck.message);
    setTape(wound);
    return wound;
  }, [loadedDeck]);

  const storeReel = useCallback((): StoredReel | null => {
    if (!tape) return null;
    const reel: StoredReel = { id: nextId('reel'), message: tape.message, created: Date.now(), tape };
    setReels((prev) => [reel, ...prev]);
    // The reel comes off the drive when it is filed.
    setTape(null);
    setLoadedDeck(null);
    return reel;
  }, [tape]);

  const loadReel = useCallback((id: string) => {
    setReels((prev) => {
      const reel = prev.find((r) => r.id === id);
      if (!reel) return prev;
      setLoadedDeck({ id: reel.tape.id, message: reel.message });
      setTape(reel.tape);
      setMemory(reel.message);
      return prev.filter((r) => r.id !== id);
    });
  }, []);

  const deleteReel = useCallback((id: string) => {
    setReels((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const value = useMemo<RoomState>(
    () => ({
      focusedId,
      setFocusedId,
      memory,
      decodedMessage: memory,
      setDecodedMessage,
      loadedDeck,
      loadDeck,
      clearLoadedDeck,
      clearMemory,
      tape,
      windToTape,
      reels,
      storeReel,
      loadReel,
      deleteReel,
      activity,
      pulse,
      log,
      addLog,
    }),
    [
      focusedId,
      memory,
      setDecodedMessage,
      loadedDeck,
      loadDeck,
      clearLoadedDeck,
      clearMemory,
      tape,
      windToTape,
      reels,
      storeReel,
      loadReel,
      deleteReel,
      activity,
      pulse,
      log,
      addLog,
    ],
  );

  return <RoomStateContext.Provider value={value}>{children}</RoomStateContext.Provider>;
}

export function useRoomState(): RoomState {
  const ctx = useContext(RoomStateContext);
  if (ctx === null) {
    throw new Error('useRoomState must be used within a RoomStateProvider');
  }
  return ctx;
}

/** Like useRoomState, but returns null outside a provider. */
export function useOptionalRoomState(): RoomState | null {
  return useContext(RoomStateContext);
}
