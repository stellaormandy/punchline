/**
 * Compose.tsx — the Punch page.
 * Type a message → cards, keypunch animation, share panel.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Share2, Sparkles } from 'lucide-react';
import {
  sanitise,
  type ColumnPunches,
} from '../lib/hollerith.js';
import { buildDeck, MAX_MESSAGE_LENGTH, type Card as CardModel } from '../lib/deck.js';
import { renderDeckToBlob } from '../lib/render.js';
import { Card } from '../components/Card.js';
import { Keypunch } from '../components/Keypunch.js';
import { BottomSheet } from '../components/BottomSheet.js';
import { HoleTooltip } from '../components/HoleTooltip.js';

export interface ComposeProps {
  /**
   * Called when a deck is finished (punched) with the sanitised message text.
   * Used by the Keypunch station to persist the new deck to the saved-decks
   * store. Optional so the standalone Compose flow is unchanged when omitted.
   */
  onDeckFinished?: (message: string) => void;
}

export function Compose({ onDeckFinished }: ComposeProps = {}) {
  const [rawInput, setRawInput] = useState('');
  const [isAnimating, setIsAnimating] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [activeCardIndex, setActiveCardIndex] = useState(0);
  const [tooltip, setTooltip] = useState<{
    col: number;
    punches: ColumnPunches | null;
  } | null>(null);

  // Sanitise + build deck whenever input changes.
  const { sanitised, cards } = useMemo(() => {
    const s = sanitise(rawInput);
    if (s.text.length > MAX_MESSAGE_LENGTH) {
      // Clamp: keep only the first 720 supported characters.
      const clamped = rawInput.slice(
        0,
        firstNSupported(rawInput, MAX_MESSAGE_LENGTH),
      );
      return { sanitised: sanitise(clamped), cards: buildDeck(clamped) };
    }
    return { sanitised: s, cards: buildDeck(s.text) };
  }, [rawInput]);

  // Reset active card and animation state when the deck changes.
  useEffect(() => {
    setActiveCardIndex(0);
  }, [cards]);

  // Notices
  const hasLowercase = /[a-z]/.test(rawInput);
  const droppedChars = sanitised.dropped;

  // Cleanup share blob URL.
  useEffect(() => {
    return () => {
      if (shareUrl) URL.revokeObjectURL(shareUrl);
    };
  }, [shareUrl]);

  // Build the share image when the panel opens.
  useEffect(() => {
    if (!shareOpen) return;
    let cancelled = false;
    (async () => {
      try {
        const blob = await renderDeckToBlob(cards);
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        setShareUrl(url);
      } catch (err) {
        console.error('Failed to render deck', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [shareOpen, cards]);

  const handlePunch = useCallback(() => {
    if (sanitised.text.length === 0) return;
    setIsAnimating(true);
    setActiveCardIndex(0);
    // The deck is finished once the user commits the punch and the message is
    // valid; hand the sanitised text to the station so it can save the deck.
    onDeckFinished?.(sanitised.text);
  }, [sanitised, onDeckFinished]);

  const handleAnimDone = useCallback(() => {
    setIsAnimating(false);
  }, []);

  const handleHoleClick = useCallback((col: number, _row: number, card: CardModel) => {
    setTooltip({ col, punches: card.columns[col - 1] ?? null });
  }, [cards]);

  const canShare = sanitised.text.length > 0;

  const handleNativeShare = useCallback(async () => {
    if (!shareUrl) return;
    try {
      const blob = await fetch(shareUrl).then((r) => r.blob());
      const file = new File([blob], 'punchline-deck.png', { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: 'Punchline deck',
        });
        return;
      }
    } catch {
      // fall through to download
    }
    // Fallback: download
    const a = document.createElement('a');
    a.href = shareUrl;
    a.download = 'punchline-deck.png';
    a.click();
  }, [shareUrl]);

  const handleDownload = useCallback(() => {
    if (!shareUrl) return;
    const a = document.createElement('a');
    a.href = shareUrl;
    a.download = 'punchline-deck.png';
    a.click();
  }, [shareUrl]);

  // Keep a stable reference for hole clicks per active card.
  const activeCard = cards[activeCardIndex] ?? cards[0];

  return (
    <div className="page compose">
      <header className="page__header">
        <h1 className="page__title">Punch</h1>
        <p className="page__subtitle">
          Type a message. Watch it become 80-column punch cards.
        </p>
      </header>

      <section className="inset-group">
        <label htmlFor="compose-input" className="inset-group__label">
          Message
        </label>
        <textarea
          id="compose-input"
          className="compose__input"
          value={rawInput}
          onChange={(e) => setRawInput(e.target.value)}
          placeholder="Say something worth punching…"
          rows={3}
          maxLength={MAX_MESSAGE_LENGTH * 2}
        />
        <div className="compose__meta">
          <span
            className={`compose__count ${
              sanitised.text.length >= MAX_MESSAGE_LENGTH
                ? 'compose__count--max'
                : ''
            }`}
          >
            {sanitised.text.length} / {MAX_MESSAGE_LENGTH}
          </span>
        </div>

        {hasLowercase && (
          <p className="notice notice--info" role="status">
            Cards had no lowercase — your message will be UPPERCASE on the
            cards, just like 1960s keypunches.
          </p>
        )}
        {droppedChars.length > 0 && (
          <p className="notice notice--warn" role="status">
            Some characters can’t be punched and were removed:{' '}
            {droppedChars.map((c, i) => (
              <span key={i} className="notice__dropped">
                {c === ' ' ? 'space' : c}
              </span>
            ))}
          </p>
        )}
      </section>

      <section className="inset-group compose__actions">
        <button
          type="button"
          className="btn btn--primary"
          onClick={handlePunch}
          disabled={!canShare}
        >
          <Sparkles size={18} aria-hidden="true" />
          Punch it
        </button>
        <button
          type="button"
          className="btn btn--secondary"
          onClick={() => setShareOpen(true)}
          disabled={!canShare}
        >
          <Share2 size={18} aria-hidden="true" />
          Share deck
        </button>
      </section>

      {cards.length > 0 && (
        <section className="inset-group compose__preview" aria-live="polite">
          <div className="compose__preview-meta">
            <span className="compose__card-count">
              {cards.length} {cards.length === 1 ? 'card' : 'cards'}
            </span>
            {cards.length > 1 && (
              <div
                className="compose__pager"
                role="tablist"
                aria-label="Cards in deck"
              >
                {cards.map((c, i) => (
                  <button
                    key={c.seqNum}
                    type="button"
                    role="tab"
                    aria-selected={i === activeCardIndex}
                    className={`compose__pager-dot ${
                      i === activeCardIndex ? 'is-active' : ''
                    }`}
                    onClick={() => {
                      setActiveCardIndex(i);
                      setIsAnimating(false);
                    }}
                  >
                    {i + 1}
                  </button>
                ))}
              </div>
            )}
          </div>

          {isAnimating ? (
            <Keypunch
              key={`anim-${activeCardIndex}-${sanitised.text.length}`}
              cards={cards}
              animating={isAnimating}
              onDone={handleAnimDone}
              cardIndex={activeCardIndex}
              onHoleClick={(col) => handleHoleClick(col, 12, activeCard!)}
              scale={cardScaleForViewport()}
            />
          ) : (
            <div className="compose__card-wrap">
              {activeCard && (
                <Card
                  card={activeCard}
                  scale={cardScaleForViewport()}
                  onHoleClick={(col) => handleHoleClick(col, 12, activeCard)}
                />
              )}
            </div>
          )}

          {isAnimating && cards.length > 1 && (
            <p className="compose__anim-note">
              Punching card {activeCardIndex + 1} of {cards.length}…
            </p>
          )}
        </section>
      )}

      {/* Share panel */}
      <BottomSheet
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title="Share your deck"
      >
        <div className="share-panel">
          {shareUrl ? (
            <img
              src={shareUrl}
              alt={`Punch card deck image containing ${sanitised.text.length} characters`}
              className="share-panel__img"
            />
          ) : (
            <p className="share-panel__loading">Rendering deck…</p>
          )}
          <p className="share-panel__hint">
            This image contains your whole message as punched holes. Anyone can
            decode it on the Decode tab.
          </p>
          <div className="share-panel__actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={handleDownload}
              disabled={!shareUrl}
            >
              <Download size={18} aria-hidden="true" />
              Download PNG
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={handleNativeShare}
              disabled={!shareUrl}
            >
              <Share2 size={18} aria-hidden="true" />
              Share…
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Hole explanation */}
      <HoleTooltip
        open={tooltip !== null}
        onClose={() => setTooltip(null)}
        col={tooltip?.col ?? 1}
        punches={tooltip?.punches ?? null}
      />
    </div>
  );
}

// ── Helpers ────────────────────────────────────────────────────────────────

/** Index in rawInput of the end of the first n supported characters. */
function firstNSupported(raw: string, n: number): number {
  let count = 0;
  for (let i = 0; i < raw.length; i++) {
    const upper = raw[i]!.toUpperCase();
    const supported = /[A-Z0-9&\-\/.\(+!$*);,%?:#'=" ]/.test(upper);
    if (supported) {
      count++;
      if (count >= n) return i + 1;
    }
  }
  return raw.length;
}

/** Pick a display scale that fits a phone viewport. */
function cardScaleForViewport(): number {
  if (typeof window === 'undefined') return 0.55;
  const available = Math.min(window.innerWidth - 48, 1200);
  return Math.min(0.82, available / 1475);
}
