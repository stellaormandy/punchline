/**
 * surprise.ts — "Surprise me" messages for the keypunch, for when you don't
 * feel like typing. Every character here can be punched (029 code).
 */

const int = (rand: () => number, lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));

/** Each entry is a template; some roll random numbers. */
const TEMPLATES: ((rand: () => number) => string)[] = [
  () => 'HELLO FROM 1964! THIS MESSAGE IS MADE OF HOLES.',
  () => 'DO NOT FOLD, SPINDLE OR MUTILATE.',
  () => 'MY FEELINGS DO NOT FIT ON ONE CARD. SEE CARD 2.',
  () => 'BREAKING NEWS: LOCAL COMPUTER FILLS ENTIRE ROOM.',
  () => 'THE QUICK BROWN FOX JUMPS OVER THE LAZY KEYPUNCH.',
  () => 'ONE CARD, 80 COLUMNS, ZERO EMOJIS.',
  () => 'ROSES ARE RED, HOLES ARE PUNCHED, I MADE YOU THIS DECK WHILE EATING MY LUNCH.',
  () => 'MY TAPE DRIVE MISSES YOU.',
  () => 'PLEASE KEEP THESE CARDS IN ORDER. (OR LET THE SORTER DO IT.)',
  () => "TODAY'S FORTUNE: A STACK OF CARDS IS WORTH A THOUSAND KEYSTROKES.",
  () => 'IN 1890, CARDS LIKE THESE COUNTED A WHOLE COUNTRY. TODAY THEY SAY HI.',
  () => 'THIS MESSAGE TRAVELLED AT THE SPEED OF A FEW HUNDRED CARDS PER MINUTE.',
  (r) => {
    const nums = new Set<number>();
    while (nums.size < 6) nums.add(int(r, 1, 80));
    return `LUCKY NUMBERS: ${[...nums].sort((a, b) => a - b).join(', ')}`;
  },
  (r) => `SECRET CODE #${int(r, 1000, 9999)}: THE PRINTER KNOWS.`,
  (r) => `MEET ME AT THE CARD READER AT ${int(r, 1, 12)}:${String(int(r, 0, 5) * 10).padStart(2, '0')}.`,
  (r) => `YOU ARE ${int(r, 90, 100)}% AWESOME. THE COMPUTER CHECKED TWICE.`,
  (r) => `DECK #${int(r, 100, 999)} OF ${int(r, 1000, 9999)}. DO NOT DROP.`,
];

/** Pick a random fun message, avoiding `previous` when possible. */
export function surpriseMessage(previous = '', rand: () => number = Math.random): string {
  for (let i = 0; i < 6; i++) {
    const msg = TEMPLATES[Math.floor(rand() * TEMPLATES.length)]!(rand);
    if (msg !== previous) return msg;
  }
  return TEMPLATES[0]!(rand);
}

export const SURPRISE_COUNT = TEMPLATES.length;
