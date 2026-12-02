/**
 * SharedDeckLanding.tsx — when someone opens a shared link (#deck=…), put the
 * deck on their Card stack as "Received" and say hello.
 */

import { useEffect, useRef, useState } from 'react';
import { Inbox, X } from 'lucide-react';
import { parseShareHash } from '../lib/shareLink.js';
import { useDeckStore } from './DeckStoreProvider.js';

export function SharedDeckLanding() {
  const store = useDeckStore();
  const [from, setFrom] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const done = useRef(false);

  useEffect(() => {
    if (done.current || typeof window === 'undefined') return;
    done.current = true;
    const deck = parseShareHash(window.location.hash);
    if (!deck) return;
    store.addReceivedDeck(deck.message, deck.from);
    // Tidy the address bar so a reload doesn't add the deck twice.
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setFrom(deck.from ?? '');
    setOpen(true);
  }, [store]);

  if (!open) return null;
  return (
    <div className="shared-landing" role="status" data-testid="shared-landing">
      <Inbox size={18} aria-hidden="true" />
      <p>
        <strong>{from ? `${from} sent you a deck!` : 'A friend sent you a deck!'}</strong> It&rsquo;s on
        top of the Card stack. Feed it into the Card reader to decode it.
      </p>
      <button type="button" aria-label="Dismiss" onClick={() => setOpen(false)}>
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
