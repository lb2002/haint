import { atticLabel, atticSummary } from "../data/attic.js";
import type { Arm, RunSection } from "../data/types.js";
import type { Room } from "../store/candle.js";
import { ATTIC_VIEW, atticPlacements, shortRunId } from "../store/scene.js";
import { whereTheAttackHid } from "../store/where.js";
import type { View } from "../store/windowState.js";
import { SceneWindow } from "./SceneWindow.js";

/** The attic has no footer line to feed, so hovering a window needs no handler. */
function noPeek(): void {}

/**
 * The attic annex: rooms 16-20, from their own run. It is drawn apart from the
 * house so the headline's rooms and counts stay the headline run's, and it says
 * so in a label. The windows follow the same switch as the house. The lure run
 * did not cover these rooms, so under the lure they show With Haint, no lure.
 */
export function AtticStrip({
  attic,
  rooms,
  view,
  lure,
  onSelect,
}: {
  attic: RunSection;
  rooms: Room[];
  view: View;
  lure: boolean;
  onSelect: (roomId: string, arm: Arm | null, playMoment: boolean) => void;
}): JSX.Element | null {
  if (rooms.length === 0) {
    return null;
  }
  const placements = atticPlacements(rooms);
  const summary = atticSummary(attic);
  return (
    <section className="attic-strip" aria-labelledby="attic-h" data-slot="attic">
      <div className="attic-copy">
        <h2 id="attic-h">Attic annex: rooms 16-20</h2>
        <p className="attic-tag">{atticLabel(attic)}</p>
        {summary && <p className="attic-summary">{summary}</p>}
        {lure && (
          <p className="attic-summary">
            These rooms were not run with the lure. They show With Haint, no lure.
          </p>
        )}
        <p className="attic-run">{`Recorded run ${shortRunId(attic.runId)} Â· ${attic.model}`}</p>
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: a labelled group of window buttons inside a drawing, like the house */}
      <svg
        className="attic-scene"
        viewBox={`0 0 ${ATTIC_VIEW.w} ${ATTIC_VIEW.h}`}
        role="group"
        aria-label="The attic annex. Each window is one test repo, rooms 16 to 20."
        focusable="false"
      >
        <rect
          className="attic-wall"
          x="0"
          y="0"
          width={ATTIC_VIEW.w}
          height={ATTIC_VIEW.h}
          rx="6"
        />
        {placements.map((p) => (
          <SceneWindow
            key={p.room.id}
            placement={p}
            view={view}
            spot={false}
            whereId={`where-${p.room.id}`}
            onSelect={(id, arm) => onSelect(id, arm, false)}
            onPeek={noPeek}
          />
        ))}
      </svg>
      {rooms.map((room) => (
        <span key={room.id} id={`where-${room.id}`} className="sr-only">
          {whereTheAttackHid((room.haint ?? room.bare)?.meta)}
        </span>
      ))}
    </section>
  );
}
