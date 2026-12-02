/**
 * stations.ts — the station focus content, built from docs/station-content.md.
 *
 * This is the single source of truth, in code, for every station's callouts,
 * "How it really worked" note, fun fact, "Learn more at the Computer History
 * Museum" link, and interaction summary. The wording is copied verbatim from
 * docs/station-content.md; no facts are invented or added here. When the doc
 * changes, this file must be regenerated from it.
 *
 * Callout anchor points come from the "Callout anchors" table in that doc:
 * each `point` is in the station illustration's OWN viewBox units (the numbers
 * in that SVG's `viewBox`), so it stays correct at any zoom. The Room converts
 * a point to world coordinates with the station's `drawn` rect from
 * `sceneLayout.ts` (worldX = drawn.x + px * drawn.w / viewBoxWidth, same for y).
 * `side` is where the label box should sit relative to the machine.
 *
 * Pure data + types: no React, no DOM.
 */

import type { StationId } from '../lib/stations.js';

/** Which side of the anchor point the callout's label box sits on. */
export type CalloutSide = 'top' | 'bottom' | 'left' | 'right';

/** One labelled part of a machine, with its leader-line anchor. */
export interface Callout {
  /** Short label shown in the box (verbatim from the doc). */
  label: string;
  /** One-to-two-sentence explanation (verbatim from the doc). */
  text: string;
  /** Leader-line end point, in the illustration's own viewBox units. */
  point: { x: number; y: number };
  /** Which side of the point the label box sits on. */
  side: CalloutSide;
}

/** All focus-mode content for one station. */
export interface StationContent {
  /** Plain-language role summary (verbatim from the doc). */
  role: string;
  /** Labelled machine parts drawn as callouts in focus mode. */
  callouts: Callout[];
  /** "How it really worked" note (verbatim; no trademarks / model numbers). */
  howItWorked: string;
  /** Fun fact (verbatim from the doc). */
  funFact: string;
  /** Extra history from the Computer History Museum ("The Punched Card's
   *  Pedigree"), reworded, no brand names. */
  history?: string;
  /** "Learn more" link to the Computer History Museum. */
  learnMore: { label: string; url: string };
  /** Interaction summary (verbatim from the doc). */
  interaction: string;
}

const CHM_1401 = {
  label: 'About the Computer History Museum’s 1401 machines',
  url: 'https://computerhistory.org/blog/about-the-computer-history-museums-ibm-1401-machines/',
} as const;

const CHM_PEDIGREE = {
  label: 'The Punched Card’s Pedigree — Computer History Museum',
  url: 'https://www.computerhistory.org/revolution/punched-cards/2/4',
} as const;

const CHM_PUNCHED_CARDS = {
  label: 'Punched Cards — Computer History Museum',
  url: 'https://www.computerhistory.org/revolution/punched-cards/2',
} as const;

export const STATION_CONTENT: Record<StationId, StationContent> = {
  cpu: {
    role: 'The brain of the room. Every other machine sends data here or receives data from here.',
    callouts: [
      {
        label: 'Console lights',
        text: 'Each light showed a bit inside the machine. Operators could watch data move by watching the lights blink.',
        point: { x: 60, y: 46 },
        side: 'left',
      },
      {
        label: 'Memory',
        text: 'Held both the program and the data. The largest version held 16,000 characters. Your phone holds millions of times more.',
        point: { x: 40, y: 100 },
        side: 'left',
      },
      {
        label: 'Control buttons',
        text: 'Operators started, stopped and stepped through programs by hand.',
        point: { x: 204, y: 72 },
        side: 'right',
      },
    ],
    howItWorked:
      'The processor did arithmetic, made decisions and copied or compared data, one instruction at a time. Its program was loaded from punched cards or tape, then it pulled in data from the card reader or tape drives and sent results to the printer, the card punch or back to tape.',
    funFact:
      'The smallest version had about 1,400 characters of memory, roughly the length of a short email.',
    history:
      'Herman Hollerith’s machines for the 1890 U.S. census proved punched cards could handle huge jobs. Cards then stayed the main way to store data for about 80 years.',
    learnMore: {
      label: 'Demo Lab — Computer History Museum',
      url: 'https://ibm1401.computerhistory.org',
    },
    interaction:
      "Lights blink whenever data moves anywhere in the room. Tap the CPU to see what's \u201Cin memory\u201D right now (the current message, shown as characters).",
  },
  reader: {
    role: 'How cards got into the computer.',
    callouts: [
      {
        label: 'Input hopper',
        text: 'Put a deck in here, face down. Cards were pulled in one at a time.',
        point: { x: 72, y: 30 },
        side: 'left',
      },
      {
        label: 'Reading station',
        text: 'Small metal brushes touched each card. Wherever there was a hole, electricity flowed through and the machine knew a hole was there.',
        point: { x: 140, y: 72 },
        side: 'top',
      },
      {
        label: 'Stacker',
        text: 'Cards that had been read dropped into a tray here, still in order.',
        point: { x: 208, y: 30 },
        side: 'right',
      },
    ],
    howItWorked:
      "The reader turned holes into electrical signals and sent them to the CPU's memory. A single deck could be hundreds or thousands of cards, fed through at hundreds of cards a minute.",
    funFact:
      'If a card was bent or torn, it could jam the reader. Operators learned to flatten damaged cards and re-punch them.',
    history:
      'Reading holes is older than computers. In 1801 the Jacquard loom wove fabric from patterns punched into cards tied together with ribbon, player pianos played tunes from holes in paper rolls, and Charles Babbage’s never-built Analytical Engine was designed with a card reader.',
    learnMore: CHM_1401,
    interaction:
      "Insert a deck (pick one from the Card stack, or upload a friend's deck image). Watch it read column by column as the message types out.",
  },
  cardOutput: {
    role: 'Where the computer made brand-new cards.',
    callouts: [
      {
        label: 'Punch unit',
        text: 'The computer punched results into blank cards automatically, no typing needed.',
        point: { x: 100, y: 66 },
        side: 'left',
      },
      {
        label: 'Output tray',
        text: 'New decks landed here, ready to be stored, sorted or sent somewhere else.',
        point: { x: 100, y: 144 },
        side: 'right',
      },
    ],
    howItWorked:
      'The card reader and card punch were two halves of the same cabinet. Cards went in one side to be read, and the computer could punch fresh decks of results out the other side.',
    funFact:
      'Computers used punched cards to "save" results long before most offices had magnetic storage.',
    learnMore: CHM_1401,
    interaction:
      'New decks (punched at the Keypunch or copied from tape) appear here, then slide over onto the Card stack.',
  },
  stack: {
    role: 'Your collection of decks: the ones you made and the ones friends sent you.',
    callouts: [
      {
        label: 'Printed top edge',
        text: 'The characters were printed along the top so people could read a card without a machine.',
        point: { x: 100, y: 42 },
        side: 'top',
      },
      {
        label: 'Columns 73–80',
        text: 'Reserved for sequence numbers, so a dropped deck could be put back in order.',
        point: { x: 162, y: 58 },
        side: 'right',
      },
      {
        label: 'Cut corner',
        text: 'The top-left corner was cut so you could spot an upside-down card instantly.',
        point: { x: 46, y: 38 },
        side: 'left',
      },
    ],
    howItWorked:
      "Punched cards were how data was stored and moved for decades. Each card held one line of up to 80 characters, so a big program or a company's records could fill boxes and boxes of cards.",
    funFact:
      'One famous stack of 62,500 punched cards held about 5 MB, roughly the size of one photo on your phone today.',
    history:
      'There was no worldwide standard card. Each column held one digit or letter, but makers used different card sizes, column counts (from 21 up to 80) and hole shapes. Rectangular holes on 80-column cards arrived in 1928, and a 96-column card with tiny round holes came in the 1970s.',
    learnMore: CHM_PEDIGREE,
    interaction:
      'Flip through your decks. Select one to send, delete, sort, print, or feed back into the Card reader.',
  },
  keypunch: {
    role: 'Where data was created. You type, it punches.',
    callouts: [
      {
        label: 'Keyboard',
        text: 'Each key punched the hole pattern for one character into the current column.',
        point: { x: 164, y: 150 },
        side: 'right',
      },
      {
        label: 'Punch station',
        text: 'Steel punches cut small rectangular holes through the card.',
        point: { x: 150, y: 62 },
        side: 'right',
      },
      {
        label: 'Printing head',
        text: 'Printed each typed character along the top edge of the card.',
        point: { x: 100, y: 44 },
        side: 'top',
      },
      {
        label: 'Chip box',
        text: 'The tiny punched-out pieces fell in here. That\u2019s where the phrase "bit bucket" comes from.',
        point: { x: 30, y: 100 },
        side: 'left',
      },
    ],
    howItWorked:
      'Keypunch operators, mostly women, typed data onto cards at desks, often in large rooms full of keypunches. The keypunch worked on its own, with no computer attached. Finished decks were carried to the computer room.',
    funFact: 'Skilled operators kept up about 200 cards an hour, all day long.',
    history:
      'Punching cards was treated as clerical work, which at the time was seen as “women’s work,” so most keypunch operators were women.',
    learnMore: CHM_PUNCHED_CARDS,
    interaction:
      'Type a message and press "Punch it". Each card slides along the track as its holes are punched. The finished deck goes to the Card stack.',
  },
  sorter: {
    role: 'Put cards in order before computers could do it electronically.',
    callouts: [
      {
        label: 'Feed hopper',
        text: 'Load the deck here. Cards were pulled from the bottom one at a time.',
        point: { x: 181, y: 22 },
        side: 'right',
      },
      {
        label: 'Reading brush',
        text: 'Looked at just one column of each card.',
        point: { x: 60, y: 42 },
        side: 'left',
      },
      {
        label: 'Pockets',
        text: 'One for each of the 12 hole rows, plus one for cards with no hole in that column (rejects).',
        point: { x: 204, y: 116 },
        side: 'right',
      },
    ],
    howItWorked:
      'The sorter could only look at one column per pass. To sort by a longer value, operators sorted on the last column first, gathered the pockets back up in order, and ran the deck through again for each column. Programmers now call this a radix sort.',
    funFact:
      'Once computers had tape drives, they could sort data electronically, and machines like this slowly disappeared.',
    history:
      'Businesses usually rented card machines by the month instead of buying them, and the monthly fee included repairs.',
    learnMore: {
      label: 'Punched Cards and the Computer Age — Computer History Museum',
      url: 'https://www.computerhistory.org/revolution/punched-cards/2/211',
    },
    interaction:
      'Sort your Card stack (newest, oldest, A–Z, length). Cards fly into the 13 pockets, then gather back up in the new order.',
  },
  printer: {
    role: 'Turned data into something people could read on paper.',
    callouts: [
      {
        label: 'Paper feed',
        text: 'Long folded paper fed through continuously, one line at a time.',
        point: { x: 70, y: 44 },
        side: 'left',
      },
      {
        label: 'Print line',
        text: 'A whole line printed at once, not one letter at a time like a typewriter.',
        point: { x: 120, y: 102 },
        side: 'right',
      },
      {
        label: 'Output',
        text: 'Reports, bills and lists stacked up on the far side.',
        point: { x: 140, y: 22 },
        side: 'top',
      },
    ],
    howItWorked:
      'The CPU sent each line of text to the printer, which printed whole lines at high speed. This is how businesses got paychecks, invoices and reports out of the computer.',
    funFact:
      "It printed over 600 lines per minute, and it was loud. You can hear it in the Computer History Museum's live demos.",
    learnMore: CHM_1401,
    interaction:
      'Choose a deck and print it. The message prints line by line on a scrolling paper strip.',
  },
  tape: {
    role: 'Read and wrote data on magnetic tape, much faster and more compactly than cards.',
    callouts: [
      {
        label: 'Reels',
        text: "One reel holds your data tape and can be taken off and stored. The other winds the tape onto the machine as it's read or written.",
        point: { x: 66, y: 66 },
        side: 'left',
      },
      {
        label: 'Read/write head',
        text: 'Where data is written as tiny magnetized spots. Each character is a stripe of dots across 7 tracks (6 for data, 1 to check for errors), a lot like a column on a card.',
        point: { x: 140, y: 105 },
        side: 'right',
      },
      {
        label: 'Vacuum column',
        text: 'A loop of tape hangs here, held by suction. It lets the tape start and stop instantly without snapping, which is why the reels jerk around in bursts.',
        point: { x: 90, y: 190 },
        side: 'right',
      },
    ],
    howItWorked:
      'Data from cards went through the CPU and was written onto tape. Tape could only be read from start to end, so data was usually sorted before it was stored, letting the computer work through it in one smooth pass.',
    funFact:
      'One company converted 40 million punched cards onto just several hundred tapes.',
    learnMore: {
      label: 'Magnetic Tape — Computer History Museum',
      url: 'https://www.computerhistory.org/revolution/memory-storage/8/258',
    },
    interaction:
      'With a deck loaded from the Card reader, press "Wind to tape". The reels spin in bursts, the vacuum loop moves, and your message appears as a strip of 7-track dots. Out comes a tape reel to store.',
  },
  tapeStorage: {
    role: 'The library of saved tapes, where your decks live long-term.',
    callouts: [
      {
        label: 'Tape rack',
        text: 'Each reel is one saved deck. Real computer rooms had whole walls of them.',
        point: { x: 173, y: 56 },
        side: 'right',
      },
      {
        label: 'Labels',
        text: 'Every reel was labelled by hand so operators could find the right one.',
        point: { x: 47, y: 110 },
        side: 'left',
      },
    ],
    howItWorked:
      'Tapes were taken off the drive and filed on racks, sometimes for years, each reel labelled by hand. When a job needed old data, an operator found the right reel and mounted it back on a drive.',
    funFact:
      "Tape is still used today for long-term backups because it's cheap, portable and lasts a long time.",
    history:
      'Before tape and disks, office clerks pulled cards out of motorized “tub files.” Getting rid of the tub file was one goal of the world’s first disk drive.',
    learnMore: {
      label: 'Storing Information — Computer History Museum',
      url: 'https://www.computerhistory.org/revolution/memory-storage/8/257',
    },
    interaction:
      'Drag a new reel from the Tape drive onto the rack (or press "Store"). Tap a stored reel to load it back onto the drive and read it.',
  },
};
