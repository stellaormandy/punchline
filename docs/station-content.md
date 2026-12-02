# Punchline — Station Content

Source of truth for every station's callouts, explanation, fun fact, "Learn more" link and interaction.
Kiro: build `src/content/stations.ts` from this file. Keep the wording; do not add brand names or model numbers to any app text.

Writing rules: plain language, no jargon without a quick explanation, 1–2 sentences per callout, 2–3 sentences per explanation.

---

## CPU (center tile, labelled "CPU" under the "punchline" title)

**Role:** The brain of the room. Every other machine sends data here or receives data from here.

**Callouts**
- **Console lights** — Each light showed a bit inside the machine. Operators could watch data move by watching the lights blink.
- **Memory** — Held both the program and the data. The largest version held 16,000 characters. Your phone holds millions of times more.
- **Control buttons** — Operators started, stopped and stepped through programs by hand.

**How it really worked**
The processor did arithmetic, made decisions and copied or compared data, one instruction at a time. Its program was loaded from punched cards or tape, then it pulled in data from the card reader or tape drives and sent results to the printer, the card punch or back to tape.

**Fun fact:** The smallest version had about 1,400 characters of memory, roughly the length of a short email.

**Learn more:** [IBM 1401 Demo Lab — Computer History Museum](https://ibm1401.computerhistory.org)

**Interaction:** Lights blink whenever data moves anywhere in the room. Tap the CPU to see what's "in memory" right now (the current message, shown as characters).

---

## Card reader (middle right)

**Role:** How cards got into the computer.

**Callouts**
- **Input hopper** — Put a deck in here, face down. Cards were pulled in one at a time.
- **Reading station** — Small metal brushes touched each card. Wherever there was a hole, electricity flowed through and the machine knew a hole was there.
- **Stacker** — Cards that had been read dropped into a tray here, still in order.

**How it really worked**
The reader turned holes into electrical signals and sent them to the CPU's memory. A single deck could be hundreds or thousands of cards, fed through at hundreds of cards a minute.

**Fun fact:** If a card was bent or torn, it could jam the reader. Operators learned to flatten damaged cards and re-punch them.

**Learn more:** [About the Computer History Museum's IBM 1401 machines](https://computerhistory.org/blog/about-the-computer-history-museums-ibm-1401-machines/)

**Interaction:** Insert a deck (pick one from the Card stack, or upload a friend's deck image). Watch it read column by column as the message types out.

---

## Card output (the reader's punch side, top right of the reader)

**Role:** Where the computer made brand-new cards.

**Callouts**
- **Punch unit** — The computer punched results into blank cards automatically, no typing needed.
- **Output tray** — New decks landed here, ready to be stored, sorted or sent somewhere else.

**How it really worked**
The card reader and card punch were two halves of the same cabinet. Cards went in one side to be read, and the computer could punch fresh decks of results out the other side.

**Fun fact:** Computers used punched cards to "save" results long before most offices had magnetic storage.

**Learn more:** [About the Computer History Museum's IBM 1401 machines](https://computerhistory.org/blog/about-the-computer-history-museums-ibm-1401-machines/)

**Interaction:** New decks (punched at the Keypunch or copied from tape) appear here, then slide over onto the Card stack.

---

## Card stack (top right)

**Role:** Your collection of decks: the ones you made and the ones friends sent you.

**Callouts**
- **Printed top edge** — The characters were printed along the top so people could read a card without a machine.
- **Columns 73–80** — Reserved for sequence numbers, so a dropped deck could be put back in order.
- **Cut corner** — The top-left corner was cut so you could spot an upside-down card instantly.

**How it really worked**
Punched cards were how data was stored and moved for decades. Each card held one line of up to 80 characters, so a big program or a company's records could fill boxes and boxes of cards.

**Fun fact:** One famous stack of 62,500 punched cards held about 5 MB, roughly the size of one photo on your phone today.

**Learn more:** [Punched Cards — Computer History Museum](https://www.computerhistory.org/revolution/punched-cards/2)

**Interaction:** Flip through your decks. Select one to send, delete, sort, print, or feed back into the Card reader.

---

## Keypunch (bottom middle)

**Role:** Where data was created. You type, it punches.

**Callouts**
- **Keyboard** — Each key punched the hole pattern for one character into the current column.
- **Punch station** — Steel punches cut small rectangular holes through the card.
- **Printing head** — Printed each typed character along the top edge of the card.
- **Chip box** — The tiny punched-out pieces fell in here. That's where the phrase "bit bucket" comes from.

**How it really worked**
Keypunch operators, mostly women, typed data onto cards at desks, often in large rooms full of keypunches. The keypunch worked on its own, with no computer attached. Finished decks were carried to the computer room.

**Fun fact:** Skilled operators kept up about 200 cards an hour, all day long.

**Learn more:** [Punched Cards — Computer History Museum](https://www.computerhistory.org/revolution/punched-cards/2)

**Interaction:** Type a message and press "Punch it". Each card slides along the track as its holes are punched. The finished deck goes to the Card stack.

---

## Sorter (bottom right)

**Role:** Put cards in order before computers could do it electronically.

**Callouts**
- **Feed hopper** — Load the deck here. Cards were pulled from the bottom one at a time.
- **Reading brush** — Looked at just one column of each card.
- **Pockets** — Real sorters had 13: one for each of the 12 hole rows, plus one for cards with no hole in that column (rejects).

**How it really worked**
The sorter could only look at one column per pass. To sort by a longer value, operators sorted on the last column first, gathered the pockets back up in order, and ran the deck through again for each column. Programmers now call this a radix sort.

**Fun fact:** Once computers had tape drives, they could sort data electronically, and machines like this slowly disappeared.

**Learn more:** [Punched Cards and the Computer Age — Computer History Museum](https://www.computerhistory.org/revolution/punched-cards/2/211)

**Interaction:** Sort your Card stack (newest, oldest, A–Z, length). Cards fly into the 13 pockets, then gather back up in the new order.

---

## Printer (top middle)

**Role:** Turned data into something people could read on paper.

**Callouts**
- **Paper feed** — Long folded paper fed through continuously, one line at a time.
- **Print line** — A whole line printed at once, not one letter at a time like a typewriter.
- **Output** — Reports, bills and lists stacked up on the far side.

**How it really worked**
The CPU sent each line of text to the printer, which printed whole lines at high speed. This is how businesses got paychecks, invoices and reports out of the computer.

**Fun fact:** It printed over 600 lines per minute, and it was loud. You can hear it in the Computer History Museum's live demos.

**Learn more:** [About the Computer History Museum's IBM 1401 machines](https://computerhistory.org/blog/about-the-computer-history-museums-ibm-1401-machines/)

**Interaction:** Choose a deck and print it. The message prints line by line on a scrolling paper strip.

---

## Tape drive (left, tall)

**Role:** Read and wrote data on magnetic tape, much faster and more compactly than cards.

**Callouts**
- **Reels** — One reel holds your data tape and can be taken off and stored. The other winds the tape onto the machine as it's read or written.
- **Read/write head** — Where data is written as tiny magnetized spots. Each character is a stripe of dots across 7 tracks (6 for data, 1 to check for errors), a lot like a column on a card.
- **Vacuum column** — A loop of tape hangs here, held by suction. It lets the tape start and stop instantly without snapping, which is why the reels jerk around in bursts.

**How it really worked**
Data from cards went through the CPU and was written onto tape. Tape could only be read from start to end, so data was usually sorted before it was stored, letting the computer work through it in one smooth pass.

**Fun fact:** One company converted 40 million punched cards onto just several hundred tapes.

**Learn more:** [Magnetic Tape — Computer History Museum](https://www.computerhistory.org/revolution/memory-storage/8/258)

**Interaction:** With a deck loaded from the Card reader, press "Wind to tape". The reels spin in bursts, the vacuum loop moves, and your message appears as a strip of 7-track dots. Out comes a tape reel to store.

---

## Tape storage (bottom left)

**Role:** The library of saved tapes, where your decks live long-term.

**Callouts**
- **Tape rack** — Each reel is one saved deck. Real computer rooms had whole walls of them.
- **Labels** — Every reel was labelled by hand so operators could find the right one.

**How it really worked**
Tapes were taken off the drive and filed on racks, sometimes for years. When a job needed old data, an operator found the right reel and mounted it back on a drive.

**Fun fact:** Tape is still used today for long-term backups because it's cheap, portable and lasts a long time.

**Learn more:** [Storing Information — Computer History Museum](https://www.computerhistory.org/revolution/memory-storage/8/257)

**Interaction:** Drag a new reel from the Tape drive onto the rack (or press "Store"). Tap a stored reel to load it back onto the drive and read it.

---

## Callout anchors (for drawing the leader lines)

Each callout's leader line ends at a point on the machine drawing. Points are in the illustration's own viewBox units (the numbers in each SVG's `viewBox`), so they stay correct at any zoom: convert with the station's `drawn` rect from `src/lib/sceneLayout.ts` (`worldX = drawn.x + px * drawn.w / viewBoxWidth`, same for y). "Side" is where the label box should sit relative to the machine. Avoid "bottom": a box below the machine would sit on top of the station name.

| Station (viewBox) | Callout | Point (x, y) | Side |
|---|---|---|---|
| CPU (280×150) | Console lights | 60, 46 | left |
| | Memory | 40, 100 | left |
| | Control buttons | 204, 72 | right |
| Card reader (280×150) | Input hopper | 72, 30 | left |
| | Reading station | 140, 72 | top |
| | Stacker | 208, 30 | right |
| Card output (200×180) | Punch unit | 100, 66 | left |
| | Output tray | 100, 144 | right |
| Card stack (200×160) | Printed top edge | 100, 42 | top |
| | Columns 73–80 | 162, 58 | right |
| | Cut corner | 46, 38 | left |
| Keypunch (220×200) | Keyboard | 164, 150 | right |
| | Punch station | 150, 62 | right |
| | Printing head | 100, 44 | top |
| | Chip box | 30, 100 | left |
| Sorter (240×150) | Feed hopper | 181, 22 | right |
| | Reading brush | 60, 42 | left |
| | Pockets | 204, 116 | right |
| Printer (240×180) | Paper feed | 70, 44 | left |
| | Print line | 120, 102 | right |
| | Output | 140, 22 | top |
| Tape drive (180×280) | Reels | 66, 66 | left |
| | Read/write head | 140, 105 | right |
| | Vacuum column | 90, 190 | right |
| Tape storage (220×160) | Tape rack | 173, 56 | right |
| | Labels | 47, 110 | left |

## Fact-check notes (not shown in the app)

- Memory 1,400–16,000 characters; printer 600+ lines/min; card reader/punch as one unit; tape replacing sorters: CHM blog "About the Computer History Museum's IBM 1401 Machines".
- 7-track tape (6 data + 1 parity); vacuum columns absorb tension: IBM 7-track / IBM 729 references.
- 62,500 cards = 5 MB (SAGE program deck): CHM Revolution, "Punched Cards & Paper Tape".
- Keypunch operators mostly women; printed characters at the top of a column; "bit bucket": CHM Revolution "Punched Card's Pedigree" and keypunch references.
- ~200 cards/hour per operator: Columbia University Computing History.
- Columns 73–80 for sequence numbers: Columbia University Computing History, "Punched cards".
- 13 pockets, one column per pass, radix sort: sorter operating manuals (CHM 1401 site) and references.
- 40 million cards onto several hundred tapes (first 1401 customer): ibm-1401.info (CHM 1401 volunteer site).
- Tape still used today for its low cost, portability and offline capacity: CHM Revolution "Magnetic Tape".

## History notes (from CHM "The Punched Card's Pedigree")

Source: https://www.computerhistory.org/revolution/punched-cards/2/4 (reworded, no brand names). Shown in each panel under the fun fact.

- CPU: Hollerith's 1890 census machines; cards were the main data storage for about 80 years.
- Card reader: Jacquard loom (1801), player pianos, Babbage's Analytical Engine card reader.
- Card stack: no worldwide card standard; 21–80 columns; rectangular holes on 80-column cards in 1928; 96-column card in the 1970s.
- Keypunch: punching was treated as clerical "women's work"; most operators were women.
- Sorter: machines were usually rented monthly, repairs included.
- Tape storage: motorized "tub files"; replacing them was a goal of the first disk drive.
