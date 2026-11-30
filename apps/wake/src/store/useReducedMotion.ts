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
 * Count from the value now on screen to `target` with an ease-out, so a flip
 * (27 to 24 and back) never passes through 0. The first paint still counts up
 * from 0. Under reduced motion the final value is set with no animation.
 */
export function useCountUp(target: number, reduced: boolean, durationMs = 1400): number {
  const [n, setN] = useState(reduced ? target : 0);
  const shown = useRef(n);
  useEffect(() => {
    if (reduced) {
      shown.current = target;
      setN(target);
      return;
    }
    const from = shown.current;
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
  }, [target, reduced, durationMs]);
  return n;
}