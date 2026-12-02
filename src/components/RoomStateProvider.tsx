/**
 * RoomStateProvider.tsx — shared, in-session Room state for the core flow.
 *
 * The saved-decks store (DeckStoreProvider) owns persistence. This provider
 * owns the transient, cross-station state that makes the data-flow story work
 * during a session:
 *
 *  - `decodedMessage`  — the most recently decoded message (Card reader →
 *                        Printer, CPU "what's in memory").
 *  - `loadedDeck`      — the deck currently sitting on the Tape drive (put
 *                        there by the Card reader "insert" or by loading a
 *                        stored reel back onto the drive).
 *  - `tape`            — the wound magnetic tape produced by the Tape drive
 *                        from the loaded deck (a strip of 7-track dots).
 *  - `reels`           — reels filed on the Tape storage rack this session.
 *
 * It is deliberately NOT persisted: it models the physical "what is on which
 * machine right now" state, while the DeckStore models the saved library. No
 * encoding logic lives here; messages are plain strings and decks come from the
 * saved-decks store.
 */

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';

/** A deck mounted on the tape drive, ready to wind to tape. */
export interface LoadedDeck {
  /** Stable id (the saved-deck id, or a synthesised one for a decode). */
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
  tape: WoundTape;
}

export interface RoomState {
  decodedMessage: string | null;
  setDecodedMessage(message: string | null): void;

  loadedDeck: LoadedDeck | null;
  /** Put a deck on the tape drive (from the reader or a stored reel). */
  loadDeck(deck: LoadedDeck): void;
  clearLoadedDeck(): void;

  tape: WoundTape | null;
  /** Wind the loaded deck onto tape. No-op when nothing is loaded. */
  windToTape(): WoundTape | null;

  reels: StoredReel[];
  /** File the current wound tape onto the rack. No-op when no tape. */
  storeReel(): StoredReel | null;
  /** Mount a stored reel back onto the drive (loads its deck + tape). */
  loadReel(id: string): void;
}

const RoomStateContext = createContext<RoomState | null>(null);

/** 7 tracks: 6 data bits + 1 parity. */
const TAPE_TRACKS = 7;

/**
 * Encode one character as a 7-track stripe for the tape visualisation: 6 data
 * bits from the char code (low 6 bits) plus an odd-parity bit. This is a
 * display-only representation of "each character is a stripe of dots across 7
 * tracks (6 data + 1 parity)"; it is not the Hollerith card encoding and never
 * feeds decoding.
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
  // Odd parity: parity bit makes the total number of 1s odd.
  const parity = ones % 2 === 0;
  const stripe = [...data, parity];
  return stripe.slice(0, TAPE_TRACKS);
}

/** Build the 7-track strip for a message (one stripe per character). */
export function messageToTape(id: string, message: string): WoundTape {
  const tracks = Array.from(message, (ch) => charToStripe(ch));
  return { id, message, tracks };
}

let reelCounter = 0;
function nextReelId(): string {
  reelCounter += 1;
  return `reel-${Date.now().toString(36)}-${reelCounter}`;
}

export function RoomStateProvider({ children }: { children: React.ReactNode }) {
  const [decodedMessage, setDecodedMessage] = useState<string | null>(null);
  const [loadedDeck, setLoadedDeck] = useState<LoadedDeck | null>(null);
  const [tape, setTape] = useState<WoundTape | null>(null);
  const [reels, setReels] = useState<StoredReel[]>([]);

  const loadDeck = useCallback((deck: LoadedDeck) => {
    setLoadedDeck(deck);
    // A freshly loaded deck has not been wound yet.
    setTape(null);
  }, []);

  const clearLoadedDeck = useCallback(() => {
    setLoadedDeck(null);
    setTape(null);
  }, []);

  const windToTape = useCallback((): WoundTape | null => {
    if (!loadedDeck) return null;
    const wound = messageToTape(loadedDeck.id, loadedDeck.message);
    setTape(wound);
    return wound;
  }, [loadedDeck]);

  const storeReel = useCallback((): StoredReel | null => {
    if (!tape) return null;
    const reel: StoredReel = { id: nextReelId(), message: tape.message, tape };
    setReels((prev) => [reel, ...prev]);
    return reel;
  }, [tape]);

  const loadReel = useCallback(
    (id: string) => {
      const reel = reels.find((r) => r.id === id);
      if (!reel) return;
      setLoadedDeck({ id: reel.tape.id, message: reel.message });
      setTape(reel.tape);
    },
    [reels],
  );

  const value = useMemo<RoomState>(
    () => ({
      decodedMessage,
      setDecodedMessage,
      loadedDeck,
      loadDeck,
      clearLoadedDeck,
      tape,
      windToTape,
      reels,
      storeReel,
      loadReel,
    }),
    [
      decodedMessage,
      loadedDeck,
      loadDeck,
      clearLoadedDeck,
      tape,
      windToTape,
      reels,
      storeReel,
      loadReel,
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
