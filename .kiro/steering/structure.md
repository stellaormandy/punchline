# Structure

```
/
├─ .kiro/                 # steering, specs, hooks (must be committed, never gitignored)
├─ public/
├─ src/
│  ├─ lib/                # pure logic, no React, fully tested
│  │  ├─ hollerith.ts     # encoding table + encode/decode of single columns
│  │  ├─ deck.ts          # message → cards (72-char text + sequence cols 73–80)
│  │  ├─ geometry.ts      # card dimensions, hole positions, fiducial positions
│  │  ├─ render.ts        # cards → canvas/PNG
│  │  └─ decodeImage.ts   # PNG → cards → message
│  ├─ components/         # React UI (Card, Keypunch, Reader, TapeReels, HoleTooltip, ...)
│  ├─ pages/              # Compose, Decode, Learn
│  ├─ styles/
│  └─ main.tsx
├─ tests/                 # Vitest + fast-check tests mirroring src/lib
├─ LICENSE                # MIT
└─ README.md              # what it is, how to run, how Kiro was used
```

## Conventions
- Keep all encoding/decoding logic in `src/lib` as pure functions. UI components call these and never duplicate the rules.
- One component per file, named in PascalCase.
- Animations live in components, never in `src/lib`.
- Write tests alongside every new `src/lib` function.
- Keep the README up to date, including a "How I used Kiro" section (specs, steering, hooks, property-based tests).
