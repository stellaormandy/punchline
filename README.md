# Punchline

**An explorable 1960s punch-card computer room in your browser.** Type a message, watch it get punched into 80-column cards, send the deck to a friend, and watch their screen decode it column by column, the way early card readers did.

🔗 **Live app:** https://punchline-kiroween.vercel.app/

Built solo for **Kiroween 2026** (Devpost), category **Resurrection**: bringing an obsolete way of storing and moving data back to life, so people can feel how much work a single message used to take.

## What it does

The app opens with a tape reel punching the word *punchline* into the title, then drops you into a dot-grid room with nine machines connected by arrows that show how data really flowed between them.

**Send a message the 1960s way**

1. **Keypunch:** type a message (or hit *Surprise me*) and press *Punch it*. The card slides along the track while its holes are punched one column at a time. Your name goes on a *FROM* header card.
2. **Card stack:** the finished deck lands on your stack, where you can flip through, sort, delete or send decks.
3. **Send it:** share a link or download the deck as an image. When a friend opens the link, the deck lands on their stack as *Received*.
4. **Card reader:** decodes the deck column by column, typing the message out as light passes through the holes. It also decodes an uploaded image of a deck, and warns you if a card is out of order, damaged, or isn't a Punchline deck.
5. **Then vs Now:** see how many cards and holes your message took, compared with the few bytes it takes today.

**The rest of the room**

- **Sorter:** sorts your stack (newest, oldest, A–Z, length) with cards flying into its 13 pockets.
- **Printer:** prints a deck line by line on a scrolling paper strip.
- **Tape drive and Tape storage:** wind a deck onto magnetic tape (shown as 7-track dots), store the reel on a rack, and load it back later.
- **Card output:** the computer punches a stored tape back out as a fresh deck.
- **CPU:** lights blink whenever data moves anywhere in the room. Tap it to see what's "in memory".

**Learning built in**

- Every machine has callouts on its parts, a short *How it really worked* note, a fun fact and a link to the Computer History Museum.
- Tap any hole on a card to see what it means, e.g. "Row 12 + Row 1 = A".
- A guided first run walks you through punching, sending and decoding your first card.
- Machine sounds are synthesised live with the Web Audio API, with a mute button.
- Keyboard navigation (arrow keys move along the data path) and reduced-motion support.

Messages use real punch-card (Hollerith) code: 80 columns × 12 rows = 960 hole positions per card. Each letter is a *zone* punch (row 12, 11 or 0) plus a digit punch; **P** is rows 11 and 7.

## How to run

```bash
npm install
npm run dev        # start the dev server at http://localhost:5173
npm test           # unit + property-based tests (Vitest + fast-check)
npm run test:e2e   # end-to-end tests (Playwright)
npm run build      # type-check and build for production
```
Requires Node 20 or newer (see `.nvmrc`, Node 22 recommended).

No backend and no accounts: decks are saved in `localStorage`, so nothing leaves your browser.

## Tech

React 18 + TypeScript (strict) with Vite · one SVG scene with a viewBox camera for the room · HTML Canvas for rendering and decoding card images · Framer Motion · Web Audio API · Vitest, fast-check and Playwright (**219 unit and property tests**, plus end-to-end tests of the full machine flow).

## How I used Kiro

Everything Kiro used is in [`.kiro/`](.kiro).

- **Spec-driven development:** three specs, each with requirements → design → tasks, approved stage by stage before any code was written:
  - [`punchline-mvp`](.kiro/specs/punchline-mvp): the punch-card engine, image format and decoder.
  - [`punchline-room`](.kiro/specs/punchline-room): the explorable room and all nine machines. Its `design.md` ends with "Implementation update" notes recording how the design changed (for example, replacing a fragile panning room with a single SVG scene).
  - [`room-phone-layout`](.kiro/specs/room-phone-layout): a second room arrangement for phones that leaves the desktop layout unchanged.
- **Vibe coding vs specs:** I used Spec mode for new features and Vibe mode for small, targeted fixes, starting a fresh session for each step.
- **Steering docs:** [`product.md`](.kiro/steering/product.md), [`tech.md`](.kiro/steering/tech.md) and [`structure.md`](.kiro/steering/structure.md) hold the product goals, visual style (flat, simplified 1960s machines, fixed palette, no brand names), stack and folder rules, plus a credit-budget rule: run the tests once per step, and stop and ask if a fix fails twice.
- **Agent hooks:** [`run-tests-on-save`](.kiro/hooks/run-tests-on-save.json) runs the whole test suite whenever I save a file in `src/lib` or `tests`, so a broken encoder or decoder shows up immediately.
- **MCP:** a Playwright browser server ([`.kiro/settings/mcp.json`](.kiro/settings/mcp.json)) let Kiro open the app, screenshot it at desktop and phone sizes, and catch overlapping or cut-off machines that unit tests couldn't see. It's disabled by default to save credits.
- **Property-based testing:** the specs define correctness properties, tested with fast-check. For example, any message survives a full round trip from text → punch cards → PNG image → decoded text. Layout tests also check that no two machines or labels in the room overlap.

All station text comes from one fact-checked content file, [`docs/station-content.md`](docs/station-content.md), and a unit test keeps brand names and model numbers out of the Then vs Now text.

## License

MIT — see [LICENSE](LICENSE).

