/**
 * Two small preferences kept in localStorage: whether the first-run guide was
 * dismissed, and whether the wail is on. Storage can be missing or throw
 * (private mode, blocked cookies), so every access is wrapped. A failed read
 * is `null`, which callers treat as "cannot remember".
 */

export const GUIDE_KEY = "haint.wake.guide-dismissed";
export const SOUND_KEY = "haint.wake.sound";

export function readPref(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** True when the value was stored. */
export function writePref(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** True when localStorage works, so a dismissal can be remembered. */
export function canRemember(): boolean {
  try {
    const probe = "haint.wake.probe";
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

/** The guide shows only on a first visit, with storage working and motion allowed. */
export function shouldShowGuide(reducedMotion: boolean): boolean {
  if (reducedMotion || !canRemember()) {
    return false;
  }
  return readPref(GUIDE_KEY) !== "1";
}

export function dismissGuide(): void {
  writePref(GUIDE_KEY, "1");
}

/** Sound is off unless the visitor turned it on. */
export function soundPref(): boolean {
  return readPref(SOUND_KEY) === "on";
}

export function setSoundPref(on: boolean): void {
  writePref(SOUND_KEY, on ? "on" : "off");
}
