/**
 * room-flow.spec.ts — end-to-end data-flow check for the Punchline room.
 *
 * Walks the whole "life of a message" story described in the design doc's
 * "Implementation update: Step C", driving the real UI in a browser:
 *
 *   Keypunch (punch a deck)
 *     → Card stack (deck lands on top)
 *     → Card reader (feed the deck; it is read into CPU memory)
 *     → Tape drive (wind memory to tape)
 *     → Tape storage (store the reel; load it back onto the drive)
 *     → Card output (punch the loaded tape to a fresh "From tape" deck)
 *     → Printer (print the message)
 *     → Sorter (sort the stack)
 *     → Tape storage (delete a reel)
 *
 * Each step asserts the visible result of the action (new deck on the stack,
 * decoded message in memory, "wound to tape" confirmation, a reel on the rack,
 * a printout, a "sorted" confirmation, the reel gone) rather than internal
 * state, so it fails if the data flow between machines breaks.
 *
 * Station ids and control labels mirror the station components as plain
 * literals; the spec only reads/clicks the rendered DOM.
 */

import { test, expect, type Page } from '@playwright/test';
import type { StationId } from '../../src/lib/stations';

/** A short message with distinctive, fully-supported characters. */
const MESSAGE = 'HELLO ROOM';

/**
 * Open the app with a clean slate: clear the saved-decks and reels stores so
 * the stack and rack start empty, then dismiss the one-shot intro splash.
 */
async function openCleanRoom(page: Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      localStorage.removeItem('punchline.savedDecks.v1');
      localStorage.removeItem('punchline.reels.v1');
    } catch {
      /* ignore */
    }
  });
  await page.goto('/');
  await expect(page.locator('[data-station="cpu"]')).toBeAttached({ timeout: 15000 });
  // The intro splash plays once per load and is skippable with any key.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('intro-splash')).toHaveCount(0, { timeout: 10000 });
}

/** Focus a station by clicking its machine in the scene, and open its panel. */
async function focusStation(page: Page, id: StationId): Promise<void> {
  await page.getByTestId(`station-${id}`).dispatchEvent('click');
  await expect(page.locator('.room__panel')).toBeVisible();
  await expect(page.locator('.room__panel-title')).toBeVisible();
}

/** Count the decks reported in the Card stack panel's meta ("N decks"). */
async function deckCount(page: Page): Promise<number> {
  const text = (await page.locator('.card-stack-station__count').textContent()) ?? '';
  const m = text.match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}

test.describe('Room data flow', () => {
  // The flow drives many real machine animations end to end (punch ~2.6s,
  // column-by-column read, two 4s winds, stores and sorts), so it needs well
  // more than the default 30s budget.
  test.setTimeout(120_000);

  test.beforeEach(async ({ page }) => {
    await openCleanRoom(page);
  });

  test('full life of a message: punch → stack → read → tape → store → load → punch out → print → sort → delete', async ({
    page,
  }) => {
    // ── 1. Keypunch: punch a deck ────────────────────────────────────────────
    await focusStation(page, 'keypunch');
    await page.locator('#compose-input').fill(MESSAGE);
    await page.getByRole('button', { name: 'Punch it' }).click();

    // ── 2. Card stack: the new deck is on top ────────────────────────────────
    await focusStation(page, 'stack');
    await expect(page.locator('.card-stack-station__count')).toContainText('deck', {
      timeout: 10000,
    });
    expect(await deckCount(page), 'one deck after punching').toBe(1);
    await expect(page.locator('.card-stack__selected-message')).toHaveText(MESSAGE);
    await expect(page.locator('.deck-origin[data-origin="created"]').first()).toBeVisible();

    // ── 3. Card reader: feed the deck → it is read into CPU memory ───────────
    await page.getByRole('button', { name: 'Feed to card reader' }).click();
    await expect(page.locator('.room__panel-title')).toHaveText('Card reader');

    await page.getByRole('button', { name: /^Insert deck from Card stack/ }).click();
    // The reader reads column by column, then shows the decoded message.
    await expect(page.locator('.reader-readout__text')).toHaveText(MESSAGE, {
      timeout: 20000,
    });
    // Once read, the "what next?" controls appear.
    await expect(page.getByRole('button', { name: 'Wind it to tape' })).toBeVisible();

    // ── 4. Tape drive: wind CPU memory to tape ───────────────────────────────
    await page.getByRole('button', { name: 'Wind it to tape' }).click();
    await expect(page.locator('.room__panel-title')).toHaveText('Tape drive');
    await expect(page.locator('.tape-drive-station__loaded')).toContainText(MESSAGE);

    await page.getByRole('button', { name: 'Wind to tape' }).click();
    await expect(page.locator('.notice--success')).toContainText('Wound to tape', {
      timeout: 15000,
    });
    await expect(page.locator('.tape-strip__title')).toContainText('characters');

    // ── 5. Tape storage: store the reel (comes off the drive) ────────────────
    await page.getByRole('button', { name: 'File this reel at Tape storage' }).click();
    await expect(page.locator('.room__panel-title')).toHaveText('Tape storage');
    await page.getByRole('button', { name: 'Store', exact: true }).click();

    // The reel is now on the rack; the pending reel is gone (off the drive).
    const reel = page.locator('.tape-rack__reel');
    await expect(reel).toHaveCount(1);
    await expect(reel.first()).toContainText(MESSAGE.slice(0, 13));
    await expect(page.locator('.tape-storage-station__empty')).toBeVisible();

    // ── 6. Load the reel back onto the drive ─────────────────────────────────
    await reel.first().click();
    await expect(page.locator('.tape-storage-station__pending')).toBeVisible();
    await expect(page.locator('.tape-storage-station__pending')).toContainText(MESSAGE);
    // Loading takes the reel off the rack.
    await expect(page.locator('.tape-rack__reel')).toHaveCount(0);

    // ── 7. Card output: punch the loaded tape to a fresh deck ────────────────
    await focusStation(page, 'cardOutput');
    await expect(page.locator('.machine-station__status')).toContainText(MESSAGE);
    await page.getByRole('button', { name: 'Punch to cards' }).click();
    await expect(page.locator('.notice--success')).toContainText('placed on the Card stack', {
      timeout: 15000,
    });

    // The stack now has two decks, the newest marked "From tape".
    await focusStation(page, 'stack');
    expect(await deckCount(page), 'two decks after punching out the tape').toBe(2);
    await expect(page.locator('.deck-origin[data-origin="tape"]').first()).toBeVisible();

    // ── 8. Printer: print the message ────────────────────────────────────────
    await focusStation(page, 'printer');
    await page.getByRole('button', { name: 'Print', exact: true }).click();
    await expect(page.locator('.printout')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.printout__line--header')).toContainText('PUNCHLINE LISTING');
    await expect(page.locator('.printout')).toContainText(MESSAGE);

    // ── 9. Sorter: sort the stack ────────────────────────────────────────────
    await focusStation(page, 'sorter');
    await page.getByRole('button', { name: 'A–Z' }).click();
    await expect(page.locator('.sort-list .sort-chip')).toHaveCount(2, { timeout: 15000 });
    await expect(page.locator('.notice--success')).toContainText('Stack sorted', {
      timeout: 15000,
    });

    // ── 10. Tape storage: delete a reel ──────────────────────────────────────
    // The reel is still loaded on the drive from step 6, so the rack is empty;
    // wind and store it again so there is a reel to delete. Because a tape is
    // already mounted, the drive's button now reads "Wind again".
    await focusStation(page, 'tape');
    await page.getByRole('button', { name: 'Wind again' }).click();
    await expect(page.locator('.notice--success')).toContainText('Wound to tape', {
      timeout: 15000,
    });
    await page.getByRole('button', { name: 'File this reel at Tape storage' }).click();
    await page.getByRole('button', { name: 'Store', exact: true }).click();
    await expect(page.locator('.tape-rack__reel')).toHaveCount(1);

    // Delete it: first the trash button, then confirm.
    await page.getByRole('button', { name: /^Delete reel/ }).click();
    await page.getByRole('button', { name: /^Yes, delete reel/ }).click();
    await expect(page.locator('.tape-rack__reel')).toHaveCount(0);
    await expect(page.locator('.tape-rack__empty')).toBeVisible();
  });
});
