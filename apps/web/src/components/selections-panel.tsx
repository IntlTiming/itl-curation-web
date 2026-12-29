import { useId, useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from 'recharts';
import { Loading } from '@/components/loading';
import { stackTotalLabelProps } from '@/components/overview/stack-total-label';
import {
  FOCUS_BUCKETS,
  focusBucketOf,
  TABLE_BUCKET_ORDER,
  USER_FOCUS_BUCKETS,
  USER_TABLE_BUCKET_ORDER,
  userFocusBucketOf,
} from '@/components/selections/focus-buckets';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useLocalStorageState } from '@/hooks/use-local-storage-state';
import type { Playstyle } from '@/hooks/use-overview';
import { useSelectionsSummary, type SelectionSummaryRow } from '@/hooks/use-selections-summary';

const PLAYSTYLE_OPTIONS: { value: Playstyle; label: string }[] = [
  { value: 'SINGLE', label: 'Single' },
  { value: 'DOUBLE', label: 'Double' },
];

type FocusMode = 'DERIVED' | 'USER';

const PLAYSTYLE_STORAGE_KEY = 'itl-selections-playstyle';
const FOCUS_MODE_STORAGE_KEY = 'itl-selections-focus-mode';

const FOCUS_MODE_OPTIONS: { value: FocusMode; label: string }[] = [
  { value: 'DERIVED', label: 'Derived focus' },
  { value: 'USER', label: 'User focus' },
];

type Bucket = { key: string; label: string; colorVar: string };

// The categories the chart and table break selections down by.
type Breakdown = {
  buckets: readonly Bucket[]; // stacking order, bottom of a column up
  tableBuckets: readonly Bucket[]; // left-to-right column order
  bucketKeyOf: (row: SelectionSummaryRow) => string;
};

const DERIVED_BREAKDOWN: Breakdown = {
  buckets: FOCUS_BUCKETS,
  tableBuckets: TABLE_BUCKET_ORDER.map((key) => FOCUS_BUCKETS.find((b) => b.key === key)!),
  bucketKeyOf: (row) => focusBucketOf(row.derivedFocus),
};

const USER_BREAKDOWN: Breakdown = {
  buckets: USER_FOCUS_BUCKETS,
  tableBuckets: USER_TABLE_BUCKET_ORDER.map((key) =>
    USER_FOCUS_BUCKETS.find((b) => b.key === key)!,
  ),
  bucketKeyOf: (row) => userFocusBucketOf(row.focus, row.singleTechCode),
};

// "Other" only catches focus values the app doesn't know about, so it's left out when it would be
// empty. Checked against every row, not just the current playstyle's, so the buckets don't change
// when the playstyle does.
function buildUserBreakdown(rows: SelectionSummaryRow[]): Breakdown {
  if (rows.some((row) => USER_BREAKDOWN.bucketKeyOf(row) === 'other')) return USER_BREAKDOWN;
  return {
    ...USER_BREAKDOWN,
    buckets: USER_BREAKDOWN.buckets.filter(({ key }) => key !== 'other'),
    tableBuckets: USER_BREAKDOWN.tableBuckets.filter(({ key }) => key !== 'other'),
  };
}

type MeterRow = { meter: number; total: number } & Record<string, number>;

function emptyMeterRow(meter: number, buckets: readonly Bucket[]): MeterRow {
  const row: MeterRow = { meter, total: 0 };
  for (const { key } of buckets) row[key] = 0;
  return row;
}

// One row per meter from the lowest to the highest selected meter. Gaps are filled with zero rows
// so the chart's x-axis and the table read as a continuous difficulty range, like the reference
// spreadsheet.
function buildMeterRows(
  rows: SelectionSummaryRow[],
  playstyle: Playstyle,
  { buckets, bucketKeyOf }: Breakdown,
): MeterRow[] {
  const scoped = rows.filter((row) => row.playstyle === playstyle);
  if (scoped.length === 0) return [];
  const meters = scoped.map((row) => row.meter);
  const min = Math.min(...meters);
  const max = Math.max(...meters);
  const byMeter = new Map<number, MeterRow>();
  for (let meter = min; meter <= max; meter++) byMeter.set(meter, emptyMeterRow(meter, buckets));
  for (const row of scoped) {
    const entry = byMeter.get(row.meter)!;
    entry[bucketKeyOf(row)] += row.count;
    entry.total += row.count;
  }
  return [...byMeter.values()];
}

// Listed top to bottom in the same order the segments stack visually (last bucket on top), so
// the legend reads like the column it describes. Hand-built for the same reason as
// category-breakdown-chart.tsx's Legend: Recharts' own legend can't be given a fixed order.
function Legend({ buckets }: { buckets: readonly Bucket[] }) {
  return (
    <div className="flex flex-row flex-wrap gap-x-4 gap-y-1.5 text-xs lg:flex-col">
      {[...buckets].reverse().map((bucket) => (
        <div key={bucket.key} className="flex items-center gap-1.5">
          <div
            className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
            style={{ backgroundColor: bucket.colorVar }}
          />
          <span className="text-muted-foreground">{bucket.label}</span>
        </div>
      ))}
    </div>
  );
}

function DistributionChart({ data, buckets }: { data: MeterRow[]; buckets: readonly Bucket[] }) {
  const bucketKeys = buckets.map((bucket) => bucket.key);
  const config: ChartConfig = Object.fromEntries(
    buckets.map((bucket) => [bucket.key, { label: bucket.label, color: bucket.colorVar }]),
  );

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
      <ChartContainer config={config} className="aspect-auto h-80 w-full min-w-0 flex-1">
        <BarChart data={data} margin={{ top: 16 }}>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="meter"
            tickLine={false}
            axisLine={false}
            label={{ value: 'Meter', position: 'insideBottom', offset: -4 }}
          />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} width="auto" />
          <ChartTooltip
            content={
              <ChartTooltipContent
                className="min-w-56"
                labelFormatter={(_, payload) => `Meter ${payload?.[0]?.payload?.meter ?? ''}`}
              />
            }
            // Tooltip lists buckets top-of-stack first, matching the legend.
            itemSorter={(item) => -bucketKeys.indexOf(item.dataKey as string)}
          />
          {buckets.map((bucket) => (
            <Bar key={bucket.key} dataKey={bucket.key} stackId="a" fill={bucket.colorVar}>
              <LabelList {...stackTotalLabelProps(bucket.key, bucketKeys)} />
            </Bar>
          ))}
        </BarChart>
      </ChartContainer>
      <Legend buckets={buckets} />
    </div>
  );
}

function DistributionTable({ data, buckets }: { data: MeterRow[]; buckets: readonly Bucket[] }) {
  const columnTotals = useMemo(() => {
    const totals = emptyMeterRow(0, buckets);
    for (const row of data) {
      for (const { key } of buckets) totals[key] += row[key];
      totals.total += row.total;
    }
    return totals;
  }, [data, buckets]);

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="border-r">Meter</TableHead>
          {buckets.map(({ key, label }) => (
            <TableHead key={key} className="text-right">
              {label}
            </TableHead>
          ))}
          <TableHead className="border-l text-right">Totals</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.map((row) => (
          <TableRow key={row.meter}>
            <TableCell className="border-r font-medium">{row.meter}</TableCell>
            {buckets.map(({ key }) => (
              <TableCell
                key={key}
                className={row[key] === 0 ? 'text-muted-foreground text-right' : 'text-right'}
              >
                {row[key]}
              </TableCell>
            ))}
            <TableCell className="border-l text-right font-medium">{row.total}</TableCell>
          </TableRow>
        ))}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell className="border-r">Totals</TableCell>
          {buckets.map(({ key }) => (
            <TableCell key={key} className="text-right">
              {columnTotals[key]}
            </TableCell>
          ))}
          <TableCell className="border-l text-right">{columnTotals.total}</TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  );
}

export function SelectionsPanel({ eventSlug }: { eventSlug: string }) {
  const result = useSelectionsSummary(eventSlug);
  const [playstyle, setPlaystyle] = useLocalStorageState<Playstyle>(
    PLAYSTYLE_STORAGE_KEY,
    'SINGLE',
  );
  const [focusMode, setFocusMode] = useLocalStorageState<FocusMode>(
    FOCUS_MODE_STORAGE_KEY,
    'DERIVED',
  );
  const groupId = useId();

  const rows = result.status === 'loaded' ? result.rows : undefined;
  const breakdown = useMemo(
    () => (focusMode === 'USER' ? buildUserBreakdown(rows ?? []) : DERIVED_BREAKDOWN),
    [rows, focusMode],
  );
  const data = useMemo(
    () => buildMeterRows(rows ?? [], playstyle, breakdown),
    [rows, playstyle, breakdown],
  );
  const total = data.reduce((sum, row) => sum + row.total, 0);

  if (result.status === 'loading') {
    return <Loading message="Loading selections…" />;
  }

  if (result.status === 'error') {
    return (
      <p className="text-destructive text-sm">Couldn't load the selections. Try refreshing.</p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-4">
        <span className="text-sm font-medium">Playstyle</span>
        <RadioGroup
          value={playstyle}
          onValueChange={(value) => setPlaystyle(value as Playstyle)}
          className="flex h-8 flex-row items-center gap-4"
        >
          {PLAYSTYLE_OPTIONS.map(({ value, label }) => {
            const id = `${groupId}-${value}`;
            return (
              <div key={value} className="flex items-center gap-2">
                <RadioGroupItem value={value} id={id} />
                <Label htmlFor={id}>{label}</Label>
              </div>
            );
          })}
        </RadioGroup>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <span className="text-sm font-medium">Focus</span>
        <RadioGroup
          value={focusMode}
          onValueChange={(value) => setFocusMode(value as FocusMode)}
          className="flex h-8 flex-row items-center gap-4"
        >
          {FOCUS_MODE_OPTIONS.map(({ value, label }) => {
            const id = `${groupId}-${value}`;
            return (
              <div key={value} className="flex items-center gap-2">
                <RadioGroupItem value={value} id={id} />
                <Label htmlFor={id}>{label}</Label>
              </div>
            );
          })}
        </RadioGroup>
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-semibold tabular-nums">{total}</span>
          <span className="text-muted-foreground text-sm">
            {playstyle === 'SINGLE' ? 'Single' : 'Double'} charts selected
          </span>
        </div>
        {result.excludedCount > 0 && (
          <p className="text-muted-foreground text-xs">
            {result.excludedCount} selected{' '}
            {result.excludedCount === 1 ? 'submission is' : 'submissions are'} ignored or failed to
            parse, and {result.excludedCount === 1 ? "isn't" : "aren't"} counted here.
          </p>
        )}
      </div>

      {data.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          No {playstyle === 'SINGLE' ? 'Single' : 'Double'} charts selected yet. Tick the Selected
          checkbox on the Reviews tab to add some.
        </p>
      ) : (
        <>
          <div className="flex flex-col gap-3 rounded-md border p-3">
            <span className="text-sm font-medium">Target tech distribution per meter</span>
            <DistributionChart data={data} buckets={breakdown.buckets} />
          </div>
          <div className="rounded-md border">
            <DistributionTable data={data} buckets={breakdown.tableBuckets} />
          </div>
        </>
      )}
    </div>
  );
}
