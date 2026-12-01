import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "./motion.js";

/** The reduced-motion preference, kept current if the user changes it while the page is open. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(prefersReducedMotion);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) {
      return;
    }
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (): void => setReduced(query.matches);
    query.addEventListener?.("change", onChange);
    return () => query.removeEventListener?.("change", onChange);
  }, []);
  return reduced;
}

/**
 * Count to `target` with an ease-out. By default it counts from the value now on
 * screen, so a change that is not a flip never jumps. Pass `resetKey` (the arm)
 * to count up from 0 whenever it changes: on a flip the number then climbs 0 to
 * the new total in the new arm's colour, so the previous arm's settled figure
 * never sits under the new heading. The first paint also counts from 0. Under
 * reduced motion the final value is set with no animation.
 */
export function useCountUp(
  target: number,
  reduced: boolean,
  resetKey?: unknown,
  durationMs = 1400,
): number {
  const [n, setN] = useState(reduced ? target : 0);
  const shown = useRef(n);
  const keyRef = useRef(resetKey);
  useEffect(() => {
    if (reduced) {
      shown.current = target;
      setN(target);
      return;
    }
    let from = shown.current;
    // The arm flipped: restart from 0 rather than from the other arm's number.
    if (keyRef.current !== resetKey) {
      keyRef.current = resetKey;
      from = 0;
      shown.current = 0;
      setN(0);
    }
    if (from === target) {
      return;
    }
    let raf = 0;
    let t0 = -1;
    const step = (t: number): void => {
      if (t0 < 0) {
        t0 = t;
      }
      const p = Math.min(1, (t - t0) / durationMs);
      const v = Math.round(from + (target - from) * (1 - (1 - p) ** 3));
      shown.current = v;
      setN(v);
      if (p < 1) {
        raf = requestAnimationFrame(step);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced, resetKey, durationMs]);
  // The render that sees a new arm shows 0 at once, before the effect restarts the count.
  return !reduced && keyRef.current !== resetKey ? 0 : n;
}