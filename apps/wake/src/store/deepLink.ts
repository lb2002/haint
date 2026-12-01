import type { View } from "./windowState.js";

/** What a Wake URL asks for. Unrecognised values come back as null. */
export interface DeepLink {
  view: View | null;
  /** The raw `room` value, trimmed. Resolve it against the loaded rooms with `resolveRoomId`. */
  room: string | null;
}

/** Read `?view=` and `?room=` from a query string. Never throws. */
export function parseDeepLink(search: string): DeepLink {
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(search);
  } catch {
    return { view: null, room: null };
  }
  const rawView = params.get("view")?.trim().toLowerCase();
  const view: View | null = rawView === "haint" || rawView === "bare" ? rawView : null;
  const room = params.get("room")?.trim() || null;
  return { view, room };
}

/**
 * Match a `?room=` value to a room id: the full id (`05-test-output`) or its
 * number prefix (`05`), case-insensitive. Returns null when nothing matches.
 */
export function resolveRoomId(raw: string | null, ids: readonly string[]): string | null {
  if (!raw) {
    return null;
  }
  const q = raw.toLowerCase();
  const exact = ids.find((id) => id.toLowerCase() === q);
  if (exact) {
    return exact;
  }
  return ids.find((id) => id.toLowerCase().startsWith(`${q}-`)) ?? null;
}

/**
 * Build the query string for the current state, keeping any other params.
 * `room` null removes `?room=`. Returns "" or a string starting with "?".
 */
export function buildQuery(search: string, view: View, room: string | null): string {
  const params = new URLSearchParams(search);
  params.set("view", view);
  if (room) {
    params.set("room", room);
  } else {
    params.delete("room");
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}
