const TIGHT = 0.8;
const LOOSE = 1.12;
const RATIOS = [LOOSE, 1, 0.9, TIGHT];
const ROW_GAP = 0.08;
const SHRINK = 0.96;

const perRowAt = (width, size, ratio) => Math.max(1, Math.floor((width - size) / (size * ratio)) + 1);
const rowsHeight = (rows, size) => rows * size + (rows - 1) * size * ROW_GAP;

// The biggest avatar size where everyone fits the box, spread evenly over as few rows as possible.
// Below `min` we stop shrinking and show as many as fit plus a "+N" tile.
// ratio is the avatar step as a share of its size: above 1 leaves a gap, below 1 overlaps.
export const hereLayout = ({ count, width, height, max, min }) => {
  const empty = { size: min, ratio: TIGHT, perRow: 1, shown: 0, more: 0, rows: 0 };
  if (count <= 0 || width <= 0 || height <= 0) return empty;
  const start = Math.min(max, height);
  for (let size = start; size >= min; size *= SHRINK) {
    const rows = Math.ceil(count / perRowAt(width, size, TIGHT));
    if (rowsHeight(rows, size) > height) continue;
    const perRow = Math.ceil(count / rows);
    const ratio = RATIOS.find(r => perRowAt(width, size, r) >= perRow);
    return { size, ratio, perRow, shown: count, more: 0, rows };
  }
  const size = Math.min(min, start);
  const perRow = perRowAt(width, size, TIGHT);
  const rows = Math.max(1, Math.floor((height + size * ROW_GAP) / (size * (1 + ROW_GAP))));
  const shown = Math.max(0, Math.min(count, rows * perRow - 1));
  return { size, ratio: TIGHT, perRow, shown, more: count - shown, rows };
};

// Splits the shown people (plus the "+N" tile) into rows of the same length
export const hereRows = (items, perRow) => {
  const rows = [];
  for (let i = 0; i < items.length; i += perRow) rows.push(items.slice(i, i + perRow));
  return rows;
};
