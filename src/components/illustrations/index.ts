/**
 * illustrations/index.ts — maps each station id to its hand-authored flat SVG
 * machine illustration (Requirement 17).
 *
 * One source that the Room / StationFrame use to render the correct machine
 * graphic per station. Each component is a flat, inline-SVG illustration using
 * the shared Machine_Palette, with its animatable parts wrapped in `<g>` groups
 * carrying stable `data-anim` hooks (the animations themselves live in the
 * station components, not in these SVGs).
 *
 * The map is typed `Record<StationId, ...>` so it stays aligned with the nine
 * station ids: once the concurrent stations.ts migration lands the nine-id
 * `StationId` union ('cpu' | 'tape' | 'tapeStorage' | 'printer' | 'cardOutput'
 * | 'stack' | 'reader' | 'keypunch' | 'sorter'), this map must list exactly
 * those keys. If `StationId` is still the old union when this is compiled, tsc
 * will flag the extra/new keys here — that is expected until task 16.1 lands.
 */

import type { ComponentType } from 'react';
import type { StationId } from '../../lib/stations.js';
import { CpuSvg, type IllustrationProps } from './CpuSvg.js';
import { CardReaderSvg } from './CardReaderSvg.js';
import { CardOutputSvg } from './CardOutputSvg.js';
import { PrinterSvg } from './PrinterSvg.js';
import { TapeDriveSvg } from './TapeDriveSvg.js';
import { TapeStorageSvg } from './TapeStorageSvg.js';
import { KeypunchSvg } from './KeypunchSvg.js';
import { SorterSvg } from './SorterSvg.js';
import { CardStackSvg } from './CardStackSvg.js';

/** Illustration component for each station id. Accepts an optional className
 *  so the Room / StationFrame can size it within a tile. */
export const STATION_ILLUSTRATIONS: Record<StationId, ComponentType<IllustrationProps>> = {
  cpu: CpuSvg,
  tape: TapeDriveSvg,
  tapeStorage: TapeStorageSvg,
  printer: PrinterSvg,
  cardOutput: CardOutputSvg,
  stack: CardStackSvg,
  reader: CardReaderSvg,
  keypunch: KeypunchSvg,
  sorter: SorterSvg,
};

export type { IllustrationProps };

export {
  CpuSvg,
  CardReaderSvg,
  CardOutputSvg,
  PrinterSvg,
  TapeDriveSvg,
  TapeStorageSvg,
  KeypunchSvg,
  SorterSvg,
  CardStackSvg,
};
