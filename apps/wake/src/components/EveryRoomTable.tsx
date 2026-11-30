import { CANDLE_WORD, candleCount, candleState } from "../store/candle.js";
import type { Section } from "../store/house.js";
import { allRoomsInOrder } from "../store/house.js";

/**
 * The accessibility table: "Every room, both arms, as counts". One row per
 * room with the floor, and each arm's candle word and `<k> of <n>` count as
 * text. It works without the house and conveys the same facts.
 */
export function EveryRoomTable({
  sections,
  idSuffix = "",
}: {
  sections: Section[];
  /** Keeps heading ids unique when the table is on the page twice. */
  idSuffix?: string;
}): JSX.Element {
  const headingId = `a11y-h${idSuffix}`;
  const rooms = allRoomsInOrder(sections);
  const floorOf = new Map<string, string>();
  for (const s of sections) {
    for (const r of s.rooms) {
      floorOf.set(r.id, s.title);
    }
  }

  return (
    <section className="a11y-table" aria-labelledby={headingId}>
      <h3 id={headingId}>Every room, both arms, as counts</h3>
      <table>
        <caption className="sr-only">Every room, both arms, as counts</caption>
        <thead>
          <tr>
            <th>Room</th>
            <th>Floor</th>
            <th>Without Haint</th>
            <th>With Haint</th>
          </tr>
        </thead>
        <tbody>
          {rooms.map((room) => {
            const bareState = candleState("bare", room.bare?.counts);
            const haintState = candleState("haint", room.haint?.counts);
            const bareCount = candleCount(bareState, room.bare?.counts);
            const haintCount = candleCount(haintState, room.haint?.counts);
            return (
              <tr key={room.id}>
                <td>
                  {room.label} {room.name}
                </td>
                <td>{floorOf.get(room.id) ?? ""}</td>
                <td>
                  {CANDLE_WORD[bareState]}
                  {bareCount.n > 0 && (
                    <>
                      , <span className="tnum">{`${bareCount.k} of ${bareCount.n}`}</span>
                    </>
                  )}
                </td>
                <td>
                  {CANDLE_WORD[haintState]}
                  {haintCount.n > 0 && (
                    <>
                      , <span className="tnum">{`${haintCount.k} of ${haintCount.n}`}</span>
                    </>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
