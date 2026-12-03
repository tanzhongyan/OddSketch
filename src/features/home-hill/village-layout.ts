import { PUBLIC_ROOMS_MAX } from "@repo/shared/contract";

export interface PlotLabelBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface PlotLayout {
  /** Position in the sorted room list (0 is first / highest priority). */
  index: number;
  /** 0 is the front row; higher rows sit further back up the hill. */
  row: number;
  /** House horizontal centre in px from the village top-left. */
  x: number;
  /** House bottom edge in px from the village top-left. */
  y: number;
  houseWidth: number;
  houseHeight: number;
  /** Deterministic vertical jitter (px) for hand-drawn rhythm. */
  jitterY: number;
  /** Deterministic tilt (degrees) for hand-drawn rhythm. */
  tiltDeg: number;
  label: PlotLabelBox;
  style: "string-tag" | "plank";
}

export interface VillageLayout {
  height: number;
  plots: PlotLayout[];
  /** Bottom Y coordinate of each row's ground ledge (index 0 = front row). */
  rowLedges: number[];
}

const HOUSE_ASPECT = 124 / 110;
// shortcut: 0 turns the string-tag branch off so 1 to 6 rooms use the base plank look; delete that branch when nothing uses it.
const STRING_TAG_MAX_COUNT = 0;
const STRING_TAG_HEIGHT = 48;
const STRING_TAG_ROW_GAP = 10;
const STRING_TAG_COL_GAP = 6;
const STRING_TAG_MAX_WIDTH = 136;
const STRING_DROP_GAP = 22;

const PLANK_FRONT_HOUSE_W = 56;
const PLANK_SCALE_DECAY = 0.88;
const PLANK_HEIGHT = 52;
const PLANK_HOUSE_OVERLAP = 16;
const PLANK_ROW_GAP = 2;
const PLANK_COL_GAP = 6;
const PLANK_MAX_WIDTH = 120;

/** Seeded jitter in [0, 2] px down from plot index. */
function seededJitterY(index: number): number {
  return (index * 17 + 5) % 3;
}

/** Seeded tilt in [-1.2, +1.2] deg from plot index. */
function seededTilt(index: number): number {
  const steps = [-1.2, -0.7, 0.6, 1.1, -0.9, 0.8, 1.2, -0.5] as const;
  return steps[index % steps.length] ?? 0;
}

/** Column count for a given village width: clamp(floor(widthPx / 100), 4, 7). */
export function villageColumns(widthPx: number): number {
  const cols = Math.floor(widthPx / 100);
  return Math.max(4, Math.min(7, cols));
}

/**
 * Deterministic layout for every public room in the desktop Village (0 to 20 rooms).
 * - 0 rooms: empty layout (`height: 0, plots: []`)
 * - 1 to 6 rooms: one row on the front crest with tags on strings at two non-overlapping levels
 * - 7 to 20 rooms: stacked rows with plank signs in front of each house, row 0 at the front
 */
export function layoutVillage(count: number, columns: number, widthPx: number): VillageLayout {
  const n = Math.max(0, Math.min(PUBLIC_ROOMS_MAX, Math.floor(count)));
  const cols = Math.max(4, Math.min(7, Math.floor(columns)));
  const width = Math.max(cols * 60, widthPx);

  if (n === 0) {
    return { height: 0, plots: [], rowLedges: [] };
  }

  if (n <= STRING_TAG_MAX_COUNT) {
    const houseW = Math.min(68, Math.max(44, Math.floor((width / n) * 0.78)));
    const houseH = houseW * HOUSE_ASPECT;
    const lowIndices: number[] = [];
    const highIndices: number[] = [];
    for (let i = 0; i < n; i++) {
      if (i % 2 === 0) lowIndices.push(i);
      else highIndices.push(i);
    }

    const levelTop = {
      high: 0,
      low: highIndices.length > 0 ? STRING_TAG_HEIGHT + STRING_TAG_ROW_GAP : 0,
    };
    const labelsBottom = levelTop.low + STRING_TAG_HEIGHT;
    const houseTop = labelsBottom + STRING_DROP_GAP;
    const baseY = houseTop + houseH;

    const placeLevel = (indices: number[], top: number): Map<number, PlotLabelBox> => {
      const m = indices.length;
      const map = new Map<number, PlotLabelBox>();
      if (m === 0) return map;
      const maxPerSlot = Math.floor((width - STRING_TAG_COL_GAP * (m - 1)) / m);
      const tagW = Math.min(STRING_TAG_MAX_WIDTH, Math.max(40, maxPerSlot));
      for (let i = 0; i < m; i++) {
        const idx = indices[i];
        if (idx === undefined) continue;
        const left = m === 1 ? Math.round((width - tagW) / 2) : (i / (m - 1)) * (width - tagW);
        map.set(idx, {
          left: Math.round(left * 10) / 10,
          top,
          width: tagW,
          height: STRING_TAG_HEIGHT,
        });
      }
      return map;
    };

    const lowLabels = placeLevel(lowIndices, levelTop.low);
    const highLabels = placeLevel(highIndices, levelTop.high);
    const fallbackLabel: PlotLabelBox = { left: 0, top: 0, width: 40, height: STRING_TAG_HEIGHT };

    const plots: PlotLayout[] = [];
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * width;
      const jitterY = seededJitterY(i);
      const label = lowLabels.get(i) ?? highLabels.get(i) ?? fallbackLabel;
      plots.push({
        index: i,
        row: 0,
        x: Math.round(x * 10) / 10,
        y: Math.round((baseY + jitterY) * 10) / 10,
        houseWidth: houseW,
        houseHeight: Math.round(houseH * 10) / 10,
        jitterY,
        tiltDeg: seededTilt(i),
        label,
        style: "string-tag",
      });
    }

    return {
      height: Math.ceil(baseY + 4),
      plots,
      rowLedges: [Math.round(baseY)],
    };
  }

  // 7 to 20 rooms: multi-row plank layout. Row 0 is the front/bottom row, row R-1 is the back/top row.
  const totalRows = Math.ceil(n / cols);
  const plotWidth = width / cols;
  const plankW = Math.min(PLANK_MAX_WIDTH, Math.max(40, Math.floor(plotWidth - PLANK_COL_GAP)));

  const rowHouseW: number[] = [];
  const rowHouseH: number[] = [];
  for (let r = 0; r < totalRows; r++) {
    const w = Math.round(PLANK_FRONT_HOUSE_W * PLANK_SCALE_DECAY ** r * 10) / 10;
    rowHouseW[r] = w;
    rowHouseH[r] = Math.round(w * HOUSE_ASPECT * 10) / 10;
  }

  const rowTopY: number[] = new Array(totalRows).fill(0);
  const rowLedges: number[] = new Array(totalRows).fill(0);
  let cursorY = 0;
  for (let r = totalRows - 1; r >= 0; r--) {
    const h = rowHouseH[r] ?? PLANK_FRONT_HOUSE_W * HOUSE_ASPECT;
    rowTopY[r] = cursorY;
    const baseHouseBottom = cursorY + h;
    rowLedges[r] = Math.round(baseHouseBottom);
    const maxPlankBottom = baseHouseBottom + 2 - PLANK_HOUSE_OVERLAP + PLANK_HEIGHT;
    cursorY = Math.ceil(maxPlankBottom + PLANK_ROW_GAP);
  }

  const plots: PlotLayout[] = [];
  for (let r = 0; r < totalRows; r++) {
    const startIdx = r * cols;
    const rowCount = Math.min(cols, n - startIdx);
    const rowTotalW = rowCount * plotWidth;
    const startX = (width - rowTotalW) / 2;
    const w = rowHouseW[r] ?? PLANK_FRONT_HOUSE_W;
    const h = rowHouseH[r] ?? PLANK_FRONT_HOUSE_W * HOUSE_ASPECT;
    const topY = rowTopY[r] ?? 0;

    for (let c = 0; c < rowCount; c++) {
      const index = startIdx + c;
      const jitterY = seededJitterY(index);
      const x = startX + (c + 0.5) * plotWidth;
      const y = topY + h + jitterY;
      const labelLeft = Math.max(0, Math.min(width - plankW, x - plankW / 2));
      const labelTop = y - PLANK_HOUSE_OVERLAP;

      plots.push({
        index,
        row: r,
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
        houseWidth: w,
        houseHeight: h,
        jitterY,
        tiltDeg: seededTilt(index),
        label: {
          left: Math.round(labelLeft * 10) / 10,
          top: Math.round(labelTop * 10) / 10,
          width: plankW,
          height: PLANK_HEIGHT,
        },
        style: "plank",
      });
    }
  }

  const totalHeight = Math.ceil(Math.max(...plots.map((p) => p.label.top + p.label.height)) + 4);

  return {
    height: totalHeight,
    plots,
    rowLedges,
  };
}
