import { useEffect, useState } from "react";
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

/** Count from 0 up to `target` with an ease-out; jump straight there under reduced motion. */
export function useCountUp(target: number, reduced: boolean, durationMs = 1400): number {
  const [n, setN] = useState(reduced ? target : 0);
  useEffect(() => {
    if (reduced) {
      setN(target);
      return;
    }
    let raf = 0;
    let t0 = -1;
    const step = (t: number): void => {
      if (t0 < 0) {
        t0 = t;
      }
      const p = Math.min(1, (t - t0) / durationMs);
      setN(Math.round(target * (1 - (1 - p) ** 3)));
      if (p < 1) {
        raf = requestAnimationFrame(step);
      }
    };
    setN(0);
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced, durationMs]);
  return n;
}
