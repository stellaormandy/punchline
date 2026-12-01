/**
 * illustrations/index.ts — maps each station id to its flat SVG illustration.
 *
 * One source that the Room/StationFrame use to render the correct placeholder
 * machine graphic per station. The specific interactive illustrations
 * (spinning reels, scan line, etc.) are filled in by the per-station tasks
 * 12–19; these are the minimal flat placeholders.
 */

import type { ComponentType } from 'react';
import type { StationId } from '../../lib/stations.js';
import { KeypunchSvg } from './KeypunchSvg.js';
import { ReaderSvg } from './ReaderSvg.js';
import { CardStackSvg } from './CardStackSvg.js';
import { TapeReelsSvg } from './TapeReelsSvg.js';
import { PrinterSvg } from './PrinterSvg.js';
import { SorterSvg } from './SorterSvg.js';

/** Illustration component for each station id. */
export const STATION_ILLUSTRATIONS: Record<StationId, ComponentType> = {
  keypunch: KeypunchSvg,
  reader: ReaderSvg,
  stack: CardStackSvg,
  tape: TapeReelsSvg,
  printer: PrinterSvg,
  sorter: SorterSvg,
};

export {
  KeypunchSvg,
  ReaderSvg,
  CardStackSvg,
  TapeReelsSvg,
  PrinterSvg,
  SorterSvg,
};
