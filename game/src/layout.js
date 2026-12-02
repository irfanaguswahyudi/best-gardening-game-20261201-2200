// Shared bed-grid geometry: the single source of truth for where the 16 beds
// are drawn (render.js) and where a canvas click lands (input.js). Neither
// module owns it, so a layout change cannot silently desync the two.
export const GRID = Object.freeze({ x: 313, y: 174, w: 150, h: 106, gx: 18, gy: 14 });
export const BED_COLS = 4;
export const BED_COUNT = 16;

export function bedIndexAt(x, y) {
  const stepX = GRID.w + GRID.gx;
  const stepY = GRID.h + GRID.gy;
  const col = Math.floor((x - GRID.x) / stepX);
  const row = Math.floor((y - GRID.y) / stepY);
  if (col < 0 || col >= BED_COLS || row < 0 || row >= BED_COLS) return -1;
  const localX = x - GRID.x - col * stepX;
  const localY = y - GRID.y - row * stepY;
  if (localX < 0 || localX > GRID.w || localY < 0 || localY > GRID.h) return -1;
  return row * BED_COLS + col;
}

export function bedCenter(index) {
  const col = index % BED_COLS;
  const row = Math.floor(index / BED_COLS);
  return {
    x: GRID.x + col * (GRID.w + GRID.gx) + GRID.w / 2,
    y: GRID.y + row * (GRID.h + GRID.gy) + GRID.h / 2,
  };
}
