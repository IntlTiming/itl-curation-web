import type { LabelProps } from 'recharts';

type StackRow = Record<string, unknown>;

// Props for a <LabelList> that draws the total across every stacked key at a given x position,
// above the topmost visible segment - per-segment labels would be too dense with up to 8
// categories, but a bare stack of color with no numbers at all would fail "labels so it's not
// purely visual comparison".
//
// Spread it into a <LabelList> on EVERY <Bar> of the stack, passing that bar's own key. Recharts
// 3 drops zero-height segments before rendering labels, so a label pinned to one fixed bar (e.g.
// the top of the stack order) only shows on columns where that bar is non-zero. Instead, each
// bar's label resolves to the total only when it is the highest non-zero segment in its row, so
// exactly one label renders per non-empty column.
//
// The value is computed from the row itself via a dataKey function rather than looked up by the
// label's `index`: that index counts only the segments that survived the zero-height filter, so
// it doesn't line up with the chart's data array.
export function stackTotalLabelProps(key: string, keys: readonly string[]) {
  return {
    dataKey: (row: StackRow) => {
      const values = keys.map((k) => Number(row[k]) || 0);
      const topNonZero = values.findLastIndex((value) => value !== 0);
      if (keys[topNonZero] !== key) return undefined;
      return values.reduce((sum, value) => sum + value, 0);
    },
    content: renderStackTotalLabel,
  };
}

function renderStackTotalLabel({ x, y, width, value }: LabelProps) {
  if (typeof value !== 'number' || typeof x !== 'number' || typeof width !== 'number') {
    return null;
  }
  return (
    <text
      x={x + width / 2}
      y={Number(y) - 6}
      textAnchor="middle"
      fontSize={11}
      className="fill-foreground"
    >
      {value}
    </text>
  );
}
