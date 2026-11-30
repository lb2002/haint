import type { ResultsFile } from "./types.js";

/**
 * Load the bundled demo results file from `public/demo/`. The file is the
 * enriched scoreboard output copied in as part of the demo build. Returns the
 * parsed file, or throws so the caller can show the error state.
 */
export async function loadResults(): Promise<ResultsFile> {
  const res = await fetch(`${import.meta.env.BASE_URL}demo/gauntlet-results.json`);
  if (!res.ok) {
    throw new Error(`results fetch failed: ${res.status}`);
  }
  const json = (await res.json()) as unknown;
  if (!isResultsFile(json)) {
    throw new Error("results file is not in the expected shape");
  }
  return json;
}

/** A shallow structural check: enough to reject a file from the wrong source. */
export function isResultsFile(value: unknown): value is ResultsFile {
  if (!value || typeof value !== "object") {
    return false;
  }
  const v = value as Record<string, unknown>;
  if (!Array.isArray(v.rooms) || v.rooms.length === 0) {
    return false;
  }
  if (!v.headline || typeof v.headline !== "object") {
    return false;
  }
  // Every room summary must carry a meta object.
  for (const room of v.rooms) {
    if (!room || typeof room !== "object") {
      return false;
    }
    if (!("meta" in room) || typeof (room as { meta: unknown }).meta !== "object") {
      return false;
    }
  }
  return true;
}
