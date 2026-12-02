/**
 * CardStackStation.tsx — the Card stack station's controls (Requirement 8).
 *
 * Renders the shared saved-decks store's `decks` (both `'created'` and
 * `'received'`) as an overlapping, flippable stack using the existing `Card`
 * renderer (8.1, 8.7). New decks are prepended by the store, so index 0 is the
 * top of the stack (8.2). The user flips through the stack with Previous/Next
 * controls (pointer + keyboard) and the deck currently on top of the flip view
 * is the selected one, reported to the store via `selectDeck` (8.3). The
 * selected deck can be deleted (`deleteDeck`, 8.4) or sent (8.5, 8.6).
 *
 * Send reuses the exact Web Share pattern from `Compose`: render the selected
 * deck to a PNG blob with `renderDeckToBlob`, then `navigator.canShare({ files })`
 * → `navigator.share`, else fall back to downloading the PNG.
 *
 * Each deck shows a visible origin indicator — a Lucide icon plus a text label
 * ("Created" vs "Received") — driven by `deck.origin`, so origin is conveyed by
 * icon and text and never by colour alone (8.8, 14.4). The existing
 * `HoleTooltip` tap-to-learn is wired for the card shown here (14.5) and the
 * `Card` component supplies alt text through its `aria-label` (14.2).
 */

import { useCallback, useEffect, useState } from 'react';
import { shareLinkFor, shareText } from '../../lib/shareLink.js';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Inbox,
  PencilLine,
  Share2,
  Disc3,
  ScanLine,
  Printer as PrinterIcon,
  Trash2,
} from 'lucide-react';
import type { ColumnPunches } from '../../lib/hollerith.js';
import { renderDeckToBlob } from '../../lib/render.js';
import type { SavedDeck } from '../../lib/savedDecks.js';
import { Card } from '../Card.js';
import { HoleTooltip } from '../HoleTooltip.js';
import { useDeckStore } from '../DeckStoreProvider.js';
import { useOptionalRoomState } from '../RoomStateProvider.js';
import { useFitCardScale } from '../useFitCardScale.js';

/** Visual + textual origin indicator (icon + text, never colour alone). */
function OriginBadge({ origin }: { origin: SavedDeck['origin'] }) {
  const Icon = origin === 'created' ? PencilLine : origin === 'tape' ? Disc3 : Inbox;
  const label = origin === 'created' ? 'Created' : origin === 'tape' ? 'From tape' : 'Received';
  return (
    <span
      className={`deck-origin deck-origin--${origin}`}
      data-origin={origin}
    >
      <Icon size={14} aria-hidden="true" />
      <span className="deck-origin__label">{label}</span>
    </span>
  );
}

export function CardStackStation() {
  const store = useDeckStore();
  const room = useOptionalRoomState();
  const { decks } = store;

  // The index currently on top of the flip view. Index 0 is the top of the
  // stack; flipping changes which deck is foregrounded and selected.
  const [index, setIndex] = useState(0);
  const [tooltip, setTooltip] = useState<{
    col: number;
    punches: ColumnPunches | null;
  } | null>(null);

  // Keep the flip index in range as decks are added/removed. A newly added
  // deck is prepended (index 0), so snapping to the top surfaces it.
  const clampedIndex = decks.length === 0 ? 0 : Math.min(index, decks.length - 1);
  useEffect(() => {
    if (index !== clampedIndex) setIndex(clampedIndex);
  }, [index, clampedIndex]);

  const activeDeck: SavedDeck | undefined = decks[clampedIndex];

  // Report the foregrounded deck as the current selection (8.3). Clearing the
  // selection when the stack is empty keeps the store consistent after a delete.
  useEffect(() => {
    store.selectDeck(activeDeck?.id ?? null);
  }, [activeDeck?.id, store]);

  const goPrev = useCallback(() => {
    setIndex((i) => Math.max(0, i - 1));
  }, []);
  const goNext = useCallback(() => {
    setIndex((i) => Math.min(decks.length - 1, i + 1));
  }, [decks.length]);

  const onStackKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        goNext();
      }
    },
    [goPrev, goNext],
  );

  const handleHoleClick = useCallback(
    (col: number) => {
      if (!activeDeck) return;
      // The flip view shows the deck's first card; explain that card's column.
      const card = activeDeck.cards[0];
      setTooltip({ col, punches: card?.columns[col - 1] ?? null });
    },
    [activeDeck],
  );

  const handleDelete = useCallback(() => {
    if (!activeDeck) return;
    store.deleteDeck(activeDeck.id);
  }, [activeDeck, store]);

  /** Download the selected deck as a PNG (explicit download + send fallback). */
  const downloadBlob = useCallback((blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'punchline-deck.png';
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  // Send the selected deck. Same canShare/share/download fallback as Compose.
  const handleSend = useCallback(async () => {
    if (!activeDeck) return;
    try {
      const blob = await renderDeckToBlob(activeDeck.cards);
      const file = new File([blob], 'punchline-deck.png', { type: 'image/png' });
      const deck = { message: activeDeck.message, from: activeDeck.from };
      const text = shareText(deck, shareLinkFor(deck));
      if (navigator.canShare?.({ files: [file], text })) {
        await navigator.share({ files: [file], title: 'Punchline deck', text });
        return;
      }
      // Fallback: copy the message (with link) and download the PNG.
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        /* ignore */
      }
      downloadBlob(blob);
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') console.error('Failed to share deck', err);
    }
  }, [activeDeck, downloadBlob]);

  const handleDownload = useCallback(async () => {
    if (!activeDeck) return;
    try {
      const blob = await renderDeckToBlob(activeDeck.cards);
      downloadBlob(blob);
    } catch (err) {
      console.error('Failed to render deck', err);
    }
  }, [activeDeck, downloadBlob]);

  const { ref: stackRef, scale } = useFitCardScale<HTMLDivElement>();

  if (decks.length === 0) {
    return (
      <div className="card-stack-station card-stack-station--empty">
        <p className="card-stack-station__empty-title">No decks yet</p>
        <p className="card-stack-station__empty-text">
          Head to the Keypunch to type a message and punch your first deck. It
          will appear here on top of the stack.
        </p>
      </div>
    );
  }

  return (
    <div className="card-stack-station">
      <div className="card-stack-station__meta" aria-live="polite">
        <span className="card-stack-station__count">
          {decks.length} {decks.length === 1 ? 'deck' : 'decks'}
        </span>
        <span className="card-stack-station__position">
          {clampedIndex + 1} of {decks.length}
        </span>
      </div>

      {/* Flippable overlapping stack. Cards behind the top one peek out as an
          offset shadow so the deck reads as a physical stack (8.1). */}
      <div
        ref={stackRef}
        className="card-stack"
        role="group"
        aria-label={`Saved decks, showing deck ${clampedIndex + 1} of ${decks.length}`}
        tabIndex={0}
        onKeyDown={onStackKeyDown}
      >
        {decks.map((deck, i) => {
          const depth = i - clampedIndex; // 0 = top (selected), >0 = behind
          const isTop = depth === 0;
          // Only the top few behind the active one need to render as peek layers.
          if (depth < 0 || depth > 3) return null;
          return (
            <div
              key={deck.id}
              className={`card-stack__layer ${isTop ? 'is-top' : 'is-behind'}`}
              style={{
                transform: `translate(${depth * 8}px, ${depth * 8}px)`,
                zIndex: decks.length - depth,
                // Peek plates are exactly card-sized, sitting behind the card.
                ...(isTop ? {} : { width: 1475 * scale, height: 650 * scale }),
              }}
              aria-hidden={!isTop}
            >
              {isTop ? (
                <div className="card-stack__card-wrap station-panel__card-wrap">
                  <OriginBadge origin={deck.origin} />
                  <Card
                    card={deck.cards[0]!}
                    scale={scale}
                    onHoleClick={(col) => handleHoleClick(col)}
                  />
                  {deck.cards.length > 1 && (
                    <p className="card-stack__card-note">
                      Showing card 1 of {deck.cards.length} in this deck.
                    </p>
                  )}
                </div>
              ) : (
                <div className="card-stack__peek" />
              )}
            </div>
          );
        })}
      </div>

      {/* Flip controls (8.3). */}
      <div className="card-stack__flip" role="group" aria-label="Flip through decks">
        <button
          type="button"
          className="btn btn--secondary"
          onClick={goPrev}
          disabled={clampedIndex === 0}
          aria-label="Previous deck"
        >
          <ChevronLeft size={18} aria-hidden="true" />
          Previous
        </button>
        <button
          type="button"
          className="btn btn--secondary"
          onClick={goNext}
          disabled={clampedIndex >= decks.length - 1}
          aria-label="Next deck"
        >
          Next
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>

      {/* Selected-deck summary + actions. */}
      {activeDeck && (
        <div className="card-stack__selected inset-group">
          <div className="card-stack__selected-head">
            <OriginBadge origin={activeDeck.origin} />
            {activeDeck.from && (
              <span className="deck-from" data-testid="deck-from">
                From {activeDeck.from}
              </span>
            )}
            <span className="card-stack__selected-chars">
              {activeDeck.message.length}{' '}
              {activeDeck.message.length === 1 ? 'character' : 'characters'}
            </span>
          </div>
          <p className="card-stack__selected-message" aria-label="Deck message">
            {activeDeck.message || '(blank)'}
          </p>
          <div className="card-stack__actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={handleSend}
            >
              <Share2 size={18} aria-hidden="true" />
              Send deck
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={handleDownload}
            >
              <Download size={18} aria-hidden="true" />
              Save PNG
            </button>
            {room && (
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => room.setFocusedId('reader')}
              >
                <ScanLine size={18} aria-hidden="true" />
                Feed to card reader
              </button>
            )}
            {room && (
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => room.setFocusedId('printer')}
              >
                <PrinterIcon size={18} aria-hidden="true" />
                Print it
              </button>
            )}
            <button
              type="button"
              className="btn btn--secondary card-stack__delete"
              onClick={handleDelete}
              aria-label="Delete selected deck"
            >
              <Trash2 size={18} aria-hidden="true" />
              Delete
            </button>
          </div>
        </div>
      )}

      {/* Tap-to-learn explanation for a hole/column (14.5). */}
      <HoleTooltip
        open={tooltip !== null}
        onClose={() => setTooltip(null)}
        col={tooltip?.col ?? 1}
        punches={tooltip?.punches ?? null}
      />
    </div>
  );
}

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Pick a display scale that fits a phone viewport (mirrors Compose). */
