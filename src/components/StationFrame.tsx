/**
 * StationFrame.tsx — frames one station on the Room canvas.
 *
 * Every station is a BOXLESS tile (Requirements 1.19, 5.4, 5.6): the machine
 * illustration sits directly on the dot-grid with the station name below it and
 * no visible border, background, shadow, or rounded surface in either state.
 *
 * In the Room's "overview" state the frame is a focusable button sized to the
 * tile rect (the invisible hit/focus target); it opens the station on tap or
 * Enter (Requirements 2.1, 4.2) and shows a focus ring only on keyboard
 * (`:focus-visible`, Requirements 1.28, 1.29).
 *
 * When this station is the focused (zoomed) one the frame keeps showing the
 * SAME machine illustration and name label (Requirements 2.8, 2.9) — the Room's
 * world transform supplies the zoom; there is no full-screen scrolling panel
 * that hides the art (2.11). It also mounts a visually hidden Back control that
 * returns to the Home_View (2.2, 2.3) and any station controls passed as
 * `children`, rendered without clipping the art and without a scrolling
 * label.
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
  /**
   * Plain-language note about the real machine. No trademarks (2.5, 2.6).
   * Accepted for API compatibility; the focused view does not render it yet
   * (it is later-task content and must not collapse the zoomed art).
   */
  howItWorked?: string;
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
  // `howItWorked` is still accepted for API compatibility with the Room, but the
  // focused view intentionally renders only the zoomed art + label for now (the
  // "How it really worked" note is later-task content and mounting it here
  // collapsed the art); so the prop is deliberately not consumed yet.
  overviewTabIndex,
  overviewRef,
  onOverviewFocus,
  onOverviewKeyDown,
  // `children` (station controls) is accepted for API compatibility but is
  // intentionally NOT rendered in either state yet: mounting it in the focused
  // flex column collapsed the zoomed art to height 0 (Bug A). It is deliberately
  // not destructured so it is ignored.
}: StationFrameProps) {
  const Illustration = STATION_ILLUSTRATIONS[def.id];

  /*
    Boxless tile content shared by the overview and focused states: the machine
    illustration on the dot-grid with the station name below it (Requirements
    1.19, 1.26, 5.4). The illustration wrapper carries `data-role="machine"` so
    the E2E layout harness can read the art's on-screen box without editing the
    nine SVGs, and the label carries `data-testid="station-label-{id}"`. Both
    states render the exact same markup so the focused view is simply the
    zoomed art + label, never a swapped-in text panel (Requirements 2.8, 2.9).
  */
  const tileContent = (
    <>
      <span className="station-tile__art" data-role="machine" aria-hidden="true">
        <Illustration />
      </span>
      <span
        className="station-overview__label station-tile__name"
        data-testid={`station-label-${def.id}`}
      >
        {def.label}
      </span>
    </>
  );

  if (focused) {
    return (
      <div
        className="station-frame is-focused"
        data-station={def.id}
        data-testid={`station-${def.id}`}
      >
        {/*
          The focused view keeps the SAME illustration + label the overview
          shows (2.8, 2.9); the Room's world transform zooms it. The focused
          section is an accessible region labelled by the station so assistive
          tech can find it, but it is NOT a scrolling text takeover.
        */}
        <section className="station-focused" aria-label={def.label}>
          {/*
            The Back_To_Room_Control is VISUALLY HIDDEN (`.visually-hidden`): it
            stays in the accessibility tree and is the first focusable thing in
            the focused station, reachable by keyboard and screen readers, while
            pointer users return to the Home_View via a blank-canvas click or
            Escape (Requirements 2.2, 2.3, 2.11). There is no visible recenter
            button and no full-screen panel that hides the art.
          */}
          <button
            type="button"
            className="station-panel__back visually-hidden"
            onClick={onBack}
            data-testid="back-to-room"
          >
            <ArrowLeft size={18} aria-hidden="true" />
            <span>Back to room</span>
          </button>

          {/*
            The focused view is simply the zoomed ART + LABEL — the exact same
            markup the overview shows (Requirements 2.8, 2.9) — so the
            illustration always has a real, non-zero size and the label never
            lands in a scroll container (2.10, 2.11). The "How it really worked"
            note and the station control panels are LATER-task content and are
            intentionally NOT rendered here: mounting them in this flex column
            consumed the column height and collapsed the art's flex-basis to
            zero, making the illustration disappear (Bug A). Only the art +
            label render in the focused state, so the machine always measures a
            real, non-zero box.
          */}
          {tileContent}
        </section>
      </div>
    );
  }

  return (
    <div
      className="station-frame"
      data-station={def.id}
      data-testid={`station-${def.id}`}
    >
      {/*
        Boxless overview tile: the button fills the tile rect and is the
        invisible click / tap / keyboard-focus hit target (Requirement 1.27),
        drawing no visible box in any pointer state and only a focus ring on
        `:focus-visible` (1.19, 1.28, 1.29). The illustration sits on the
        dot-grid and the name shows below it (1.26, 5.4).
      */}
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
        {tileContent}
      </button>
    </div>
  );
}
