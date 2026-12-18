// Rows keep one fixed height so resizing the window never makes the collage jump; tiles stay close to square
export const TILE = 160;
const GAP = 6;
const MIN_COLS = 4;

// The big first tile takes four cells of the two rows
export const collageColumns = width => Math.max(MIN_COLS, Math.round((width + GAP) / (TILE + GAP)));

export const collageCapacity = columns => columns * 2 - 3;

// A short queue uses fewer columns at the plain tile size instead of stretching.
// The tile that ends the top row takes both rows when one cell would be left empty.
export const wideCollage = (width, count) => {
  const fit = collageColumns(width);
  const columns = Math.max(MIN_COLS, Math.min(fit, Math.ceil((count + 3) / 2)));
  const shown = Math.min(count, collageCapacity(columns));
  const fixed = columns < fit ? columns * TILE + (columns - 1) * GAP : null;
  return { columns, shown, width: fixed, fillLast: collageCapacity(columns) - shown === 1 };
};
