import type { SectionId } from "./house.js";

/** The drawing's coordinate space. Buttons are placed in percentages of it. */
export const HOUSE_W = 1000;
export const HOUSE_H = 780;

/** Height of the number plate under each window. */
export const LABEL_H = 24;

export interface Slot {
  x: number;
  y: number;
  w: number;
  /** Window height, not counting the number plate. */
  h: number;
}

interface Band {
  x0: number;
  x1: number;
  /** Top of the first row of windows. */
  y: number;
  cols: number;
  w: number;
  h: number;
  /** Distance between row tops, for bands with more than one row. */
  pitch: number;
}

/**
 * Where each band's windows may sit. Bands match the drawing in HauntedHouse:
 * the attic sits inside the roof, the cellar below the ground line, and the
 * living quarters in the side wing.
 */
export const BANDS: Record<Exclude<SectionId, "guest">, Band> = {
  attic: { x0: 200, x1: 500, y: 150, cols: 4, w: 96, h: 56, pitch: 0 },
  first: { x0: 76, x1: 624, y: 272, cols: 4, w: 116, h: 72, pitch: 0 },
  ground: { x0: 76, x1: 624, y: 418, cols: 6, w: 88, h: 84, pitch: 0 },
  cellar: { x0: 76, x1: 624, y: 596, cols: 6, w: 88, h: 84, pitch: 0 },
  living: { x0: 700, x1: 964, y: 232, cols: 2, w: 106, h: 50, pitch: 78 },
};

/**
 * Lay `count` windows evenly inside a band. A band with several rows fills
 * each row to `cols` and centres the last, shorter row. Windows shrink if a
 * row would not fit.
 */
export function layoutBand(id: Exclude<SectionId, "guest">, count: number): Slot[] {
  const band = BANDS[id];
  const perRow = Math.max(1, Math.min(band.cols, count));
  const slots: Slot[] = [];
  const width = band.x1 - band.x0;
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / perRow);
    const col = i % perRow;
    const inRow = Math.min(perRow, count - row * perRow);
    const w = Math.min(band.w, (width - 8 * (inRow + 1)) / inRow);
    const gap = (width - inRow * w) / (inRow + 1);
    slots.push({
      x: band.x0 + gap + col * (w + gap),
      y: band.y + row * band.pitch,
      w,
      h: band.h,
    });
  }
  return slots;
}
