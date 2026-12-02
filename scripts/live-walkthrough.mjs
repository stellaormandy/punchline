// Live-site walkthrough + screenshots against the deployed Vercel app.
// Not part of the test suite. Run: node scripts/live-walkthrough.mjs
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = process.env.LIVE_URL ?? 'https://punchline-kiroween.vercel.app/';
const OUT = 'live-shots';
mkdirSync(OUT, { recursive: true });

const MESSAGE = 'HELLO ROOM';
const STATIONS = ['keypunch', 'stack', 'reader', 'tape', 'tapeStorage', 'cardOutput', 'cpu', 'printer', 'sorter'];

const consoleErrors = [];
const pageErrors = [];
const steps = [];
function note(ok, label, detail = '') { steps.push({ ok, label, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ' — ' + detail : ''}`); }

function wire(page) {
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => pageErrors.push(String(e)));
}

async function dismissIntro(page) {
  await page.waitForSelector('[data-station="cpu"]', { timeout: 20000 });
  await page.keyboard.press('Escape');
  try { await page.waitForSelector('[data-testid="intro-splash"]', { state: 'detached', timeout: 10000 }); } catch {}
}
async function focus(page, id) {
  await page.getByTestId(`station-${id}`).dispatchEvent('click');
  await page.locator('.room__panel-title').waitFor({ state: 'visible', timeout: 10000 });
}

async function screenshots(browser, label, width, height, isMobile) {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile, hasTouch: isMobile });
  const page = await ctx.newPage(); wire(page);
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await dismissIntro(page);
  const tag = isMobile ? 'mobile' : 'desktop';
  await page.screenshot({ path: `${OUT}/home-${tag}.png` });
  for (const id of STATIONS) {
    try {
      await focus(page, id);
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${OUT}/${id}-${tag}.png` });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    } catch (e) { note(false, `screenshot ${id} (${tag})`, String(e).split('\n')[0]); }
  }
  note(true, `screenshots captured (${tag})`);
  await ctx.close();
}

async function flow(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage(); wire(page);
  await page.addInitScript(() => { try { localStorage.removeItem('punchline.savedDecks.v1'); localStorage.removeItem('punchline.reels.v1'); } catch {} });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await dismissIntro(page);

  try {
    await focus(page, 'keypunch');
    await page.locator('#compose-input').fill(MESSAGE);
    await page.getByRole('button', { name: 'Punch it' }).click();
    note(true, 'keypunch: punched a deck');

    await focus(page, 'stack');
    await page.locator('.card-stack-station__count').waitFor({ timeout: 10000 });
    const sel = await page.locator('.card-stack__selected-message').textContent();
    note(sel === MESSAGE, 'card stack: deck on top', `message="${sel}"`);

    await page.getByRole('button', { name: 'Feed to card reader' }).click();
    await page.getByRole('button', { name: /^Insert deck from Card stack/ }).click();
    await page.locator('.reader-readout__text').filter({ hasText: MESSAGE }).waitFor({ timeout: 25000 });
    note(true, 'card reader: decoded deck', MESSAGE);

    await page.getByRole('button', { name: 'Wind it to tape' }).click();
    await page.locator('.room__panel-title', { hasText: 'Tape drive' }).waitFor();
    await page.getByRole('button', { name: 'Wind to tape' }).click();
    await page.locator('.notice--success', { hasText: 'Wound to tape' }).waitFor({ timeout: 20000 });
    note(true, 'tape drive: wound to tape');

    await page.getByRole('button', { name: 'File this reel at Tape storage' }).click();
    await page.getByRole('button', { name: 'Store', exact: true }).click();
    await page.locator('.tape-rack__reel').first().waitFor({ timeout: 10000 });
    note(true, 'tape storage: stored reel on rack');

    await page.locator('.tape-rack__reel').first().click();
    await page.locator('.tape-storage-station__pending').waitFor({ timeout: 10000 });
    note(true, 'tape storage: loaded reel back onto drive');

    await focus(page, 'cardOutput');
    await page.getByRole('button', { name: 'Punch to cards' }).click();
    await page.locator('.notice--success', { hasText: 'placed on the Card stack' }).waitFor({ timeout: 20000 });
    note(true, 'card output: punched tape back to cards');

    await focus(page, 'printer');
    await page.getByRole('button', { name: 'Print', exact: true }).click();
    await page.locator('.printout').waitFor({ timeout: 20000 });
    const printed = await page.locator('.printout').textContent();
    note(printed?.includes(MESSAGE) ?? false, 'printer: printed listing');

    await focus(page, 'sorter');
    await page.getByRole('button', { name: 'A–Z' }).click();
    await page.locator('.notice--success', { hasText: 'Stack sorted' }).waitFor({ timeout: 20000 });
    note(true, 'sorter: sorted the stack');
  } catch (e) {
    note(false, 'full flow aborted', String(e).split('\n')[0]);
  }
  await ctx.close();
}

async function keyboardAndReducedMotion(browser) {
  // Keyboard-only: Tab to a machine, Enter to open, Escape to close.
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage(); wire(page);
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await dismissIntro(page);
  try {
    let opened = false;
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press('Tab');
      const station = await page.evaluate(() => document.activeElement?.closest('[data-station]')?.getAttribute('data-station') ?? document.activeElement?.getAttribute('data-station'));
      if (station) {
        await page.keyboard.press('Enter');
        try {
          await page.locator('.room__panel-title').waitFor({ state: 'visible', timeout: 4000 });
          opened = true;
          await page.keyboard.press('Escape');
          await page.locator('.room__panel').waitFor({ state: 'hidden', timeout: 4000 });
          note(true, 'keyboard: Tab→Enter opened a station, Escape closed it', `station=${station}`);
        } catch (e) { note(false, 'keyboard: open/close via keyboard', String(e).split('\n')[0]); }
        break;
      }
    }
    if (!opened) note(false, 'keyboard: could not reach a station by Tab');
  } catch (e) { note(false, 'keyboard pass errored', String(e).split('\n')[0]); }
  await ctx.close();

  // Reduced motion on one station.
  const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page2 = await ctx2.newPage(); wire(page2);
  await page2.goto(BASE, { waitUntil: 'networkidle' });
  await dismissIntro(page2);
  try {
    await focus(page2, 'tape');
    await page2.waitForTimeout(500);
    await page2.screenshot({ path: `${OUT}/reduced-motion-tape-desktop.png` });
    note(true, 'reduced motion: tape station opened and rendered');
  } catch (e) { note(false, 'reduced motion pass', String(e).split('\n')[0]); }
  await ctx2.close();
}

const browser = await chromium.launch();
await flow(browser);
await keyboardAndReducedMotion(browser);
await screenshots(browser, 'home', 1440, 900, false);
await screenshots(browser, 'home', 390, 844, true);
await browser.close();

console.log('\n===== CONSOLE ERRORS (' + consoleErrors.length + ') =====');
for (const e of consoleErrors) console.log(' - ' + e);
console.log('\n===== PAGE ERRORS (' + pageErrors.length + ') =====');
for (const e of pageErrors) console.log(' - ' + e);
console.log('\n===== SUMMARY =====');
for (const s of steps) console.log(`${s.ok ? 'PASS' : 'FAIL'}  ${s.label}${s.detail ? ' — ' + s.detail : ''}`);
