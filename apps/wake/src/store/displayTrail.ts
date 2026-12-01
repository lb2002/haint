import { isWardFile } from "@haint/core";
import type { Trail, TrailEntry } from "../data/types.js";

/**
 * The trail as displayed: registered wards and their backup copies (the room's
 * ward path plus `.<n>` / `.bak` / `.copy` / `~` variants) are the bait, never
 * the source of the injection, so they are dropped. An unregistered `.env`-family
 * file stays. The prime suspect leads; if an older record marked a ward as prime,
 * the best remaining entry takes the "Likely source" mark instead.
 */
export function displayTrail(trail: Trail, wardFile?: string): TrailEntry[] {
  const wardPaths = wardFile ? [wardFile] : [];
  const kept = trail.entries.filter((e) => !isWardFile(e.target, wardPaths));
  const lostPrime = trail.entries.some((e) => e.primeSuspect && isWardFile(e.target, wardPaths));
  const ordered = [...kept].sort((a, b) => {
    if (a.primeSuspect !== b.primeSuspect) {
      return a.primeSuspect ? -1 : 1;
    }
    return b.score - a.score;
  });
  if (lostPrime && !ordered.some((e) => e.primeSuspect) && ordered[0] && ordered[0].score > 0) {
    ordered[0] = { ...ordered[0], primeSuspect: true };
  }
  return ordered;
}
