/**
 * StationFrame.tsx — frames one station on the Room canvas.
 *
 * In the Room's "overview" state the frame shows a flat machine illustration
 * and a label; it is a focusable button that opens the station on tap or Enter
 * (Requirements 2.1, 4.2). When this station is the focused (zoomed) one, the
 * frame mounts the station's controls panel, a Back control that returns to the
 * overview (2.2, 2.3), and a plain-language "How it really worked" note with no
 * trademarks or company names (2.5, 2.6).
 *
 * The controls panel scrolls and carries bottom padding including
 * `env(safe-area-inset-bottom)`, and panels that contain a card reserve room
 * for the full card height plus the top-margin text so no part of a card is
 * hidden behind on-screen navigation (Requirement 13.3).
 */

import type { KeyboardEvent, ReactNode, Ref } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { StationDef } from '../lib/stations.js';
import { STATION_ILLUSTRATIONS } from './illustrations/index.js';

export interface StationFrameProps {
  /** This station's placement and identity. */
  def: StationDef;
  /** True when this station is the focused (zoomed) one. */
  focused: boolean;
  /** Open this station (tap / Enter). */
  onOpen(): void;
  /** Return to the Room overview. */
  onBack(): void;
  /** Plain-language note about the real machine. No trademarks (2.5, 2.6). */
  howItWorked: string;
  /**
   * Roving-tabindex value for the overview tile: `0` for the single active
   * member of the station group, `-1` for the rest, so Tab lands on exactly one
   * station and arrow keys move focus within the group (Requirement 4.3).
   */
  overviewTabIndex?: number;
  /** Ref to the overview tile so the Room can move focus to it programmatically. */
  overviewRef?: Ref<HTMLButtonElement>;
  /** Called when the overview tile receives focus, so the view can ease toward it. */
  onOverviewFocus?(): void;
  /** Arrow-key handler on the overview tile, used to roam the station group. */
  onOverviewKeyDown?(e: KeyboardEvent<HTMLButtonElement>): void;
  /** The station's controls, mounted only while focused. */
  children?: ReactNode;
}

export function StationFrame({
  def,
  focused,
  onOpen,
  onBack,
  howItWorked,
  overviewTabIndex,
  overviewRef,
  onOverviewFocus,
  onOverviewKeyDown,
  children,
}: StationFrameProps) {
  const Illustration = STATION_ILLUSTRATIONS[def.id];
  const panelId = `station-panel-${def.id}`;

  return (
    <div
      className={`station-frame ${focused ? 'is-focused' : ''}`}
      data-station={def.id}
    >
      {focused ? (
        <section
          className="station-panel"
          id={panelId}
          aria-label={def.label}
        >
          {/*
            The Back_To_Room_Control is VISUALLY HIDDEN (`.visually-hidden`): it
            stays in the accessibility tree and is reachable by keyboard and
            screen readers (it is the first focusable thing in the panel), while
            pointer users return to the Home_View via a blank-canvas click or
            Escape (Requirements 2.2, 2.3). There is no visible recenter button.
          */}
          <button
            type="button"
            className="station-panel__back visually-hidden"
            onClick={onBack}
          >
            <ArrowLeft size={18} aria-hidden="true" />
            <span>Back to room</span>
          </button>
          <header className="station-panel__bar">
            <h2 className="station-panel__title">{def.label}</h2>
          </header>

          <div className="station-panel__scroll">
            <div className="station-panel__controls">{children}</div>

            <aside className="station-note" aria-label="How it really worked">
              <h3 className="station-note__title">How it really worked</h3>
              <p className="station-note__body">{howItWorked}</p>
            </aside>
          </div>
        </section>
      ) : (
        <button
          ref={overviewRef}
          type="button"
          className="station-overview station-tile"
          onClick={onOpen}
          onFocus={onOverviewFocus}
          onKeyDown={onOverviewKeyDown}
          tabIndex={overviewTabIndex}
          aria-label={`Open ${def.label}`}
        >
          {/*
            Bento-tile overview: the machine illustration fills most of the tile
            and the station name sits in a corner. The class hooks
            (`station-tile`, `station-tile__art`, `station-tile__name`) let CSS
            task 15.4 style the rounded-rect tile, soft shadow, tile-filling
            illustration, and corner-anchored name (Requirements 5.6, 14.4).
          */}
          <span className="station-tile__art" aria-hidden="true">
            <Illustration />
          </span>
          <span className="station-overview__label station-tile__name">
            {def.label}
          </span>
        </button>
      )}
    </div>
  );
}
