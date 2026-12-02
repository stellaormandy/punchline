/**
 * CardReaderStation.tsx — the Card reader station's controls (Requirement 7).
 *
 * The newly built decode experience. The user "inserts a deck" two ways:
 *  1. Upload a friend's deck image (file input OR drag-and-drop), which is fed
 *     straight to the existing `decodeImageFile(blob)` from decodeImage.ts.
 *  2. Pick a saved deck from the Card stack, which is rendered to a PNG blob
 *     with `renderDeckToBlob` and then decoded through the SAME path, so the
 *     reader really reads it column by column.
 *
 * While decoding, the reader reads the message column by column (one character
 * at a time) when motion is allowed, or shows it in full under reduced motion.
 * Decode warnings map to banners, a successful decode shows the Then vs Now
 * comparison and lifts the message to Room state (Printer + CPU), and a
 * "Save to stack" control saves it with origin 'received'.
 *
 * No change to decodeImage.ts, render.ts, or thenVsNowContent.ts.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, FileUp, Gift, Inbox, Loader2, Upload } from 'lucide-react';
import { decodeImageFile } from '../../lib/decodeImage.js';
import { renderDeckToBlob } from '../../lib/render.js';
import { thenVsNow } from '../../lib/thenVsNowContent.js';
import { buildDeck, type DecodeWarning } from '../../lib/deck.js';

/** A ready-made deck to try the reader with (as if a friend had sent it). */
export const SAMPLE_MESSAGE =
  'HELLO! THIS SAMPLE DECK CAME WITH PUNCHLINE SO YOU CAN TRY THE CARD READER. NOW PUNCH ONE FOR A FRIEND!';
export const SAMPLE_FROM = 'PUNCHLINE';
import { useDeckStore } from '../DeckStoreProvider.js';
import { useRoomState } from '../RoomStateProvider.js';
import { usePrefersReducedMotion } from '../usePrefersReducedMotion.js';

type DecodeState =
  | { kind: 'idle' }
  | { kind: 'decoding' }
  | { kind: 'revealing'; message: string; warnings: DecodeWarning[] }
  | { kind: 'done'; message: string; warnings: DecodeWarning[] }
  | { kind: 'error'; message: string };

/** Column-by-column reveal pacing (ms per character). */
const REVEAL_STEP_MS = 45;

/** Human-readable banner text for each warning. */
function warningBanners(warnings: DecodeWarning[]): string[] {
  const banners: string[] = [];
  for (const w of warnings) {
    if (w.type === 'missing-card') {
      banners.push('This deck is missing one or more cards, so part of the message may be gone.');
    } else if (w.type === 'unreadable-col' || w.type === 'out-of-order') {
      banners.push(`Card ${w.cardIndex + 1} looks corrupt or out of order.`);
    }
  }
  return banners;
}

export function CardReaderStation() {
  const store = useDeckStore();
  const room = useRoomState();
  const reducedMotion = usePrefersReducedMotion();

  const [state, setState] = useState<DecodeState>({ kind: 'idle' });
  const [revealCount, setRevealCount] = useState(0);
  const [saved, setSaved] = useState(false);
  const [readFrom, setReadFrom] = useState<string | undefined>(undefined);
  const [dragOver, setDragOver] = useState(false);
  // True when the deck being read came from our own card stack (so saving it
  // again would just make a duplicate).
  const [fromStack, setFromStack] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Column-by-column reveal (motion on). Under reduced motion we jump straight
  // to the full message, so this effect does nothing.
  useEffect(() => {
    if (state.kind !== 'revealing') return;
    if (reducedMotion) {
      setRevealCount(state.message.length);
      setState({ kind: 'done', message: state.message, warnings: state.warnings });
      return;
    }
    if (revealCount >= state.message.length) {
      setState({ kind: 'done', message: state.message, warnings: state.warnings });
      return;
    }
    const t = window.setTimeout(() => setRevealCount((n) => n + 1), REVEAL_STEP_MS);
    return () => window.clearTimeout(t);
  }, [state, revealCount, reducedMotion]);

  /** Decode a blob and drive the state machine. */
  const decodeBlob = useCallback(
    async (blob: Blob, deckId?: string) => {
      setSaved(false);
      setFromStack(deckId !== undefined);
      setRevealCount(0);
      setState({ kind: 'decoding' });
      try {
        const { message, warnings, from } = await decodeImageFile(blob);
        setReadFrom(from);
        setState({ kind: 'revealing', message, warnings });
        // The deck is now in the computer's memory (and mounted for the tape
        // drive), so it can be written to tape, printed or punched out.
        room.loadDeck({ id: deckId ?? `read-${Date.now().toString(36)}`, message });
        const ms = Math.min(6000, Math.max(2400, message.length * REVEAL_STEP_MS));
        room.pulse('reader', 'read', ms);
        room.pulse('cpu', 'busy', ms);
        room.addLog(
          `Card reader → CPU memory: read ${message.length} characters${from ? ` from ${from}` : ''}`,
        );
      } catch {
        setState({
          kind: 'error',
          message: "We couldn't read this image as a Punchline deck. Try the original PNG.",
        });
      }
    },
    [room],
  );

  /** Upload: a chosen or dropped image file. */
  const onFile = useCallback(
    (file: File | undefined) => {
      if (file) void decodeBlob(file);
    },
    [decodeBlob],
  );

  /** Insert a saved deck from the Card stack: render it, then read it. */
  const insertSavedDeck = useCallback(async () => {
    const deck = store.decks.find((d) => d.id === store.selectedId) ?? store.decks[0];
    if (!deck) return;
    const blob = await renderDeckToBlob(deck.cards);
    await decodeBlob(blob, deck.id);
  }, [store.decks, store.selectedId, decodeBlob]);

  /** Read the built-in sample deck, exactly as if its image had been uploaded. */
  const trySample = useCallback(async () => {
    const blob = await renderDeckToBlob(buildDeck(SAMPLE_MESSAGE, undefined, SAMPLE_FROM));
    await decodeBlob(blob);
  }, [decodeBlob]);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      onFile(e.dataTransfer.files?.[0]);
    },
    [onFile],
  );

  const handleSave = useCallback(() => {
    if (state.kind !== 'done' || saved) return;
    store.addReceivedDeck(state.message, readFrom);
    setSaved(true);
  }, [state, saved, store, readFrom]);

  const message = 'message' in state ? state.message : '';
  const shown =
    state.kind === 'revealing' && !reducedMotion ? message.slice(0, revealCount) : message;
  const isReading = state.kind === 'decoding' || state.kind === 'revealing';
  const banners = state.kind === 'done' || state.kind === 'revealing' ? warningBanners(state.warnings) : [];
  const topDeck = store.decks.find((d) => d.id === store.selectedId) ?? store.decks[0];

  return (
    <div className="reader-station">
      {/* Insert controls: upload a file, drag-drop, or pick from the stack. */}
      <div className="reader-station__insert">
        <div
          className={`reader-dropzone${dragOver ? ' is-dragover' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
        >
          <Upload size={22} aria-hidden="true" />
          <p className="reader-dropzone__text">
            Drag a friend&rsquo;s deck image here, or
          </p>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => fileInputRef.current?.click()}
          >
            <FileUp size={18} aria-hidden="true" />
            Choose an image
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="visually-hidden"
            aria-label="Upload a deck image to decode"
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </div>

        <div className="reader-station__or" aria-hidden="true">
          or
        </div>

        <button
          type="button"
          className="btn btn--secondary"
          onClick={() => void insertSavedDeck()}
          disabled={!topDeck}
        >
          <Inbox size={18} aria-hidden="true" />
          {topDeck ? `Insert deck from Card stack: ${topDeck.message.length > 18 ? `${topDeck.message.slice(0, 17)}…` : topDeck.message}` : 'Card stack is empty'}
        </button>

        <button
          type="button"
          className="link-btn reader-station__sample"
          data-testid="try-sample"
          onClick={() => void trySample()}
          disabled={isReading}
        >
          <Gift size={16} aria-hidden="true" />
          No deck yet? Try a sample deck
        </button>
      </div>

      {/* Reading status. */}
      {isReading && (
        <p className="reader-station__status" role="status">
          <Loader2 size={16} aria-hidden="true" className="reader-station__spin" />
          Reading the deck column by column…
        </p>
      )}

      {/* Error banner. */}
      {state.kind === 'error' && (
        <p className="notice notice--warn" role="status">
          <AlertTriangle size={16} aria-hidden="true" /> {state.message}
        </p>
      )}

      {/* Warning banners (incomplete / corrupt). */}
      {banners.map((b, i) => (
        <p key={i} className="notice notice--warn" role="status">
          <AlertTriangle size={16} aria-hidden="true" /> {b}
        </p>
      ))}

      {/* Decoded message, revealed column by column. */}
      {(state.kind === 'revealing' || state.kind === 'done') && (
        <section className="inset-group reader-readout" aria-live="polite">
          <h3 className="reader-readout__title">Decoded message</h3>
          {readFrom && (
            <p className="reader-readout__from" data-testid="reader-from">
              From the header card: <strong>{readFrom}</strong>
            </p>
          )}
          <p className="reader-readout__text">
            {shown || '\u00A0'}
            {state.kind === 'revealing' && !reducedMotion && (
              <span className="reader-readout__caret" aria-hidden="true" />
            )}
          </p>
        </section>
      )}

      {/* Then vs Now + Save, only after a successful read. */}
      {state.kind === 'done' && (
        <>
          <ThenVsNow message={state.message} />
          {!fromStack && (
            <div className="reader-station__save">
              <button
                type="button"
                className="btn btn--primary"
                onClick={handleSave}
                disabled={saved}
              >
                <Inbox size={18} aria-hidden="true" />
                {saved ? 'Saved to stack' : 'Save to stack'}
              </button>
              {saved && (
                <p className="reader-station__save-note" role="status">
                  Saved as a received deck on top of the Card stack.
                </p>
              )}
            </div>
          )}
          <p className="machine-station__note">
            The message is now in the computer&rsquo;s memory. What next?
          </p>
          <div className="machine-station__buttons">
            <button type="button" className="btn btn--secondary" onClick={() => room.setFocusedId('tape')}>
              Wind it to tape
            </button>
            <button type="button" className="btn btn--secondary" onClick={() => room.setFocusedId('printer')}>
              Print it
            </button>
            <button type="button" className="btn btn--secondary" onClick={() => room.setFocusedId('cardOutput')}>
              Punch a copy
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** The Then vs Now comparison, built from the existing content module. */
function ThenVsNow({ message }: { message: string }) {
  const content = thenVsNow(message);
  return (
    <section className="inset-group then-vs-now" aria-label="Then versus now">
      <h3 className="then-vs-now__title">Then vs now</h3>
      <ul className="then-vs-now__lines">
        {content.lines.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    </section>
  );
}
