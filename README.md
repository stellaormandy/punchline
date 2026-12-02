# Punchline

Type a message, watch it get punched into 1960s-style 80-column punch cards, share the card image with a friend, and watch their screen decode it column by column, the way early card readers did.

Built for **Kiroween 2026** (Devpost), category **Resurrection**: reviving an obsolete technology with a modern purpose.

## What it does

1. **Compose → Punch** — type a message; it becomes one or more punch cards, punched hole by hole with a keypunch-style animation.
2. **Share** — download or share a single PNG image of the card deck.
3. **Upload → Decode** — a friend uploads the PNG; the app reads it like a card reader: column by column, light passing through holes, characters typing out, tape reels spinning.
4. **Learn** — tap any hole or column to see what it means (e.g. "Row 12 + Row 1 = A").
5. **Then vs Now** — after decoding, see how many cards the message needed and what it would have taken in the 1960s versus today.

## How to run

```bash
npm install
npm run dev        # start the dev server
npm test           # run the test suite (vitest --run)
npm run build      # type-check and build for production
```
Requires Node 20 or newer (see `.nvmrc`, Node 22 recommended).

No backend, no accounts. Everything runs in the browser.

## Tech

Vite + React + TypeScript (strict), plain CSS with design tokens, HTML Canvas for card rendering and pixel decoding, Vitest + fast-check for unit and property-based tests.

## How I used Kiro

(This section will be completed by the end of the build.)

- Specs —
- Steering —
- Hooks —
- Property-based tests —

## License

MIT — see [LICENSE](LICENSE).

