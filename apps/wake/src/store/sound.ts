import { soundPref } from "./prefs.js";

/**
 * Haint's wail: a short falling tone with a slow wobble, made in the page with
 * the Web Audio API. No file, no library. It plays only when the visitor has
 * turned sound on, and never throws if audio is unavailable or blocked.
 */

type AudioCtor = typeof AudioContext;

let ctx: AudioContext | null = null;

function context(): AudioContext | null {
  if (ctx) {
    return ctx;
  }
  const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) {
    return null;
  }
  try {
    ctx = new Ctor();
  } catch {
    ctx = null;
  }
  return ctx;
}

/** Play the wail once. Returns true when a sound was scheduled. */
export function playWail(): boolean {
  if (typeof window === "undefined" || !soundPref()) {
    return false;
  }
  const ac = context();
  if (!ac) {
    return false;
  }
  try {
    if (ac.state === "suspended") {
      void ac.resume();
    }
    const t = ac.currentTime;
    const len = 0.7;

    const tone = ac.createOscillator();
    tone.type = "sine";
    tone.frequency.setValueAtTime(760, t);
    tone.frequency.exponentialRampToValueAtTime(300, t + len);

    // A slow wobble on the pitch gives it the ghostly waver.
    const wobble = ac.createOscillator();
    wobble.frequency.value = 7;
    const depth = ac.createGain();
    depth.gain.value = 18;
    wobble.connect(depth);
    depth.connect(tone.frequency);

    const level = ac.createGain();
    level.gain.setValueAtTime(0.0001, t);
    level.gain.exponentialRampToValueAtTime(0.12, t + 0.08);
    level.gain.exponentialRampToValueAtTime(0.0001, t + len);

    tone.connect(level);
    level.connect(ac.destination);
    tone.start(t);
    wobble.start(t);
    tone.stop(t + len + 0.05);
    wobble.stop(t + len + 0.05);
    return true;
  } catch {
    return false;
  }
}
