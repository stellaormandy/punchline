# Product: Punchline

## One-liner
Type a message, watch it get punched into 1960s-style 80-column punch cards, share the card image with a friend, and watch their screen decode it column by column, the way early card readers did. It teaches you how data used to be stored along the way.

## Hackathon context
- Built for Kiroween 2026 (Devpost), category: **Resurrection**: reviving an obsolete technology with a modern purpose.
- Deadline: Dec 4, 2026, 2:00 PM PT. Scope must stay achievable for a solo builder in 4 days.
- Judged equally on: Potential Impact, Technical Implementation, Design, Innovation, Presentation (3-min video).

## Origin story
The creator saw a live punch card demo at the Computer History Museum (Mountain View, CA), and it changed how she understood the evolution of computers and how remarkable it is that we now store and translate data instantly.

## Purpose
1. **Educate:** let anyone explore how data was physically stored and read on punch cards.
2. **Appreciate:** show how much effort once went into a single message.
3. **Be mindful:** encourage people to slow down and be more intentional with the instant messages they send today.

## Audience
Curious people of any age, students learning computing basics, and (future) museum visitors at an interactive exhibit. Assume no technical background.

## Core user flows (MVP)
1. **Compose → Punch:** user types a message; it becomes one or more punch cards, punched hole by hole with an animation (keypunch feel).
2. **Share:** user downloads or shares (Web Share API on mobile) a single PNG image containing the card deck.
3. **Upload → Decode:** friend uploads the PNG; the app reads it like a card reader: column by column, light passing through holes, characters typing out one at a time, with tape reels spinning.
4. **Learn:** tap any hole or column to see what it means (e.g. "Row 12 + Row 1 = A"). A slow-motion mode steps through decoding.
5. **Then vs Now:** after decoding, show a short comparison (e.g. how many cards the message needed, what it would have taken in the 1960s vs. today).

## Stretch goals (only if MVP is done)
- Challenge mode: decode a card by hand.
- Short "How it worked" explainer page (why 80 columns, why uppercase only, what a mispunch did).
- Sound effects (punch clack, reader whirr) with a mute toggle.
- Decoding a phone photo of a printed card.

## Design direction

Polished modern iOS-style app; 1960s tape/punch-card subject matter.

- **Feel:** Looks like a modern iOS app. Retro subject, modern execution. No gritty or skeuomorphic 1960s pastiche.
- **Font:** System font stack — `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`. Do NOT bundle Apple's SF fonts. Monospace system font only for card text.
- **Layout:** Large bold page titles, rounded "inset grouped" card surfaces on a soft off-white background, generous whitespace.
- **Navigation:** Bottom tab bar on mobile (Punch / Decode / Learn); top segmented control on desktop.
- **Surfaces:** Frosted-glass bars (`backdrop-filter: blur`); bottom sheets that slide up for Tap-to-Learn explanations and the share panel.
- **Motion:** Spring-based animations, subtle press/scale feedback on buttons, smooth, nothing jittery. Respect `prefers-reduced-motion`.
- **Icons:** Lucide (MIT-licensed). No Apple icons, SF Symbols, or proprietary icon sets.
- **Illustrations:** Retro machinery (tape reels, card reader, keypunch) as flat, minimal vector illustrations matching the modern style — not realistic or gritty.
- **Cards:** Cream/manila punch cards with crisp dark holes — the one "vintage" element and the visual hero.
- **Color scheme:** Light and dark mode.
- Respect `prefers-reduced-motion` across all animated UI.
- Works well on phone and desktop.

## Hard rules
- **No third-party trademarks** in the UI, assets, or demo: do not use "IBM" or any company name or logo. Say "1960s punch cards" or "80-column punch cards".
- No copyrighted music or images. All assets are original or properly licensed.
- No accounts or backend needed for the MVP; everything runs in the browser.

## Machine illustration style (Room stations)
Flat, simplified versions of the real 1960s machines: recognisable shapes, no fine detail, no gradients, no logos, brand names or model numbers anywhere.

- Rounded rectangles and circles, soft corners, thin outlines only where needed.
- Palette for machines: cool grey `#CAD1D8`, cream `#F8F7F2`, charcoal `#545454`, near-black `#1B1A18`, tan `#E4CFB4`, mid grey `#B4B4B4`, signature blue `#1D49A7`. Punch cards stay tan/cream.
- Each machine is a hand-authored inline SVG React component that closely matches the reference illustration sheet (shapes, proportions, palette). Animatable parts live in their own SVG groups (e.g. CPU lights, printer paper, tape reels and vacuum-column tape, tape rack reels, keypunch card, sorter pockets, card stack top card).
- Use plain station names only (e.g. "Card reader"), never model numbers or brand names.
