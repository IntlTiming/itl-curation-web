import { cn } from 'cn';
import { format } from 'date-fns';
import { Ban, ChevronDown, ChevronUp, GlobeOff, SquareCheck, SquarePen } from 'lucide-react';
import { memo, useMemo, type ReactNode } from 'react';
import { Link } from 'react-router';
import { chartBadgeLabel, DifficultyBadge, formatMinutesSeconds } from '@/components/chart-detail';
import { GradientBadge } from '@/components/gradient-badge';
import {
  CHART_COLUMNS,
  CHART_METRIC_COLUMNS,
  isChartColumn,
  REVIEWS_COLUMN_LABELS,
  type ChartColumnKey,
  type ChartMetricColumnKey,
  type ReviewsColumnKey,
  type ReviewsColumnVisibility,
} from '@/components/reviews-columns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { ReviewsChart, ReviewsRow } from '@/hooks/use-reviews';
import { RATING_GRADIENT, STDEV_GRADIENT } from '@/lib/gradient-color';
import { shortenTechTag, sortTechTags } from '@/lib/tech-tags';
import { type PickTitle, useDisplayTitle } from '@/components/title-display-provider';
import { DisplayTitle } from '@/components/display-title';

// Columns a user can re-sort by clicking their header. Add/Edit has no sortable value.
// Exported (along with SortState/SORTABLE_COLUMNS below) so use-reviews-sort.ts can persist
// and validate this same state from outside the table - same cross-file split as
// use-submission-detail.ts importing ChartFields/SubmissionFields from their components.
export type SortColumn =
  | 'meter'
  | 'title'
  | 'pack'
  | 'stepartist'
  | 'submitter'
  | 'reviewCount'
  | 'ratingCount'
  | 'avgRating'
  | 'minRating'
  | 'maxRating'
  | 'stdevRating'
  | 'commentCount'
  | 'lastActivity'
  | ChartColumnKey;
export type SortState = { column: SortColumn; direction: 'asc' | 'desc' } | null;

export const SORTABLE_COLUMNS = new Set<SortColumn>([
  'meter',
  'title',
  'pack',
  'stepartist',
  'submitter',
  'reviewCount',
  'ratingCount',
  'avgRating',
  'minRating',
  'maxRating',
  'stdevRating',
  'commentCount',
  'lastActivity',
  ...CHART_COLUMNS,
]);

const NUMERIC_SORT_COLUMNS = new Set<SortColumn>([
  'meter',
  'reviewCount',
  'ratingCount',
  'avgRating',
  'minRating',
  'maxRating',
  'stdevRating',
  'commentCount',
  'lastActivity',
  ...CHART_METRIC_COLUMNS,
]);

// These columns' content is a fixed-size icon button, a short badge, or a small number - never
// worth stretching wider than that, unlike Title/Pack/Stepartist/Submitter which hold
// variable-length text. `w-px` is the standard Tailwind shrink-to-fit trick: combined with the
// table cells' existing whitespace-nowrap, the column collapses to its content's natural width
// instead of taking a share of the table's auto-layout leftover space.
const NARROW_COLUMNS = new Set<ReviewsColumnKey>([
  'rowNumber',
  'addEdit',
  'selected',
  'meter',
  'reviewCount',
  'ratingCount',
  'avgRating',
  'minRating',
  'maxRating',
  'stdevRating',
  'commentCount',
  'lastActivity',
  ...CHART_COLUMNS,
]);

// The plain numeric columns - right-aligned like a spreadsheet's number columns, unlike the
// icon/badge/text content in every other column here. lastActivity is a formatted date, not a
// number, so it stays left-aligned even though it's narrow.
const RIGHT_ALIGNED_COLUMNS = new Set<ReviewsColumnKey>([
  'reviewCount',
  'ratingCount',
  'avgRating',
  'minRating',
  'maxRating',
  'stdevRating',
  'commentCount',
  ...CHART_METRIC_COLUMNS,
]);

// Review.rating (and its avg/min/max/stdev derivatives) is already scaled to a plain decimal by
// the API - null means no active review on this chart carries a rating.
export function formatRating(value: number | null): string {
  return value == null ? '—' : value.toFixed(2);
}

// A rating-scale value (a single review's rating, or an avg/min/max derived from one) shown in
// a red/yellow/green GradientBadge - null stays a plain dash rather than an oddly-colored empty
// badge.
export function RatingCell({ value }: { value: number | null }) {
  if (value == null) return formatRating(value);
  return (
    <GradientBadge value={value} {...RATING_GRADIENT}>
      {formatRating(value)}
    </GradientBadge>
  );
}

// Stdev is a spread statistic, not a quality score - "good"/"bad" here means low/high
// disagreement among reviewers, not the rating itself - so it gets its own gradient
// (STDEV_GRADIENT) clipped well below RatingCell's 0-3 domain. See that constant's comment for
// why 1 (not the mathematical 1.5 ceiling) is the red end.
export function StdevCell({ value }: { value: number | null }) {
  if (value == null) return formatRating(value);
  return (
    <GradientBadge value={value} {...STDEV_GRADIENT}>
      {formatRating(value)}
    </GradientBadge>
  );
}

// selectedTechTags is the Tech Tags filter's own selection (codes, e.g. "BR") - a submission's
// claimed tag gets the filled/default badge style instead of the plain outline one when it's
// one of the currently selected tags, so the tags driving the row's best-match rank are visible
// at a glance instead of blending into the rest of the list.
function TechTagsCell({
  techTags,
  selectedTechTags,
}: {
  techTags: string[];
  selectedTechTags: string[];
}) {
  if (techTags.length === 0) return '—';
  return (
    <div className="flex flex-wrap gap-1">
      {sortTechTags(techTags).map((label) => {
        const code = shortenTechTag(label);
        return (
          <Badge key={label} variant={selectedTechTags.includes(code) ? 'default' : 'outline'}>
            {code}
          </Badge>
        );
      })}
    </div>
  );
}

// Same formatting as the submission page's chart details.
function formatChartMetric(chart: ReviewsChart, key: ChartMetricColumnKey): string {
  const value = chart[key];
  if (value === null) return '—';
  if (key === 'lengthSeconds') return formatMinutesSeconds(value);
  if (key === 'weightedNps') return value.toFixed(3);
  return String(value);
}

function columnClassName(key: ReviewsColumnKey): string | undefined {
  return cn(NARROW_COLUMNS.has(key) && 'w-px', RIGHT_ALIGNED_COLUMNS.has(key) && 'text-right');
}

function titleOf(chart: ReviewsChart, pick: PickTitle): string {
  return pick(chart.title, chart.titleRomaji);
}

// Same amber/red tint scale as submission-row.tsx's ROW_TONE_CLASS (ignored/error) - reused
// here for a different pair of row-level states, so kept as its own small constant rather than
// importing that submissions-domain one under a misleading key name. Disqualified wins over
// warning when a chart has both (see rowToneClassName below).
const REVIEWS_ROW_TONE_CLASS = {
  warning: 'bg-amber-100 dark:bg-amber-500/25',
  disqualified: 'bg-red-100 dark:bg-red-500/25',
} as const;

// Exported (typed structurally) so the Suggestions table tints its rows the same way.
export function rowToneClassName(row: {
  hasDisqualification: boolean;
  hasWarning: boolean;
}): string | undefined {
  if (row.hasDisqualification) return REVIEWS_ROW_TONE_CLASS.disqualified;
  if (row.hasWarning) return REVIEWS_ROW_TONE_CLASS.warning;
  return undefined;
}

// Meter's own column-sort uses only chart.meter (per spec) - a narrower, independent
// ordering from the multi-key default row order (playstyle -> meter -> difficulty slot ->
// title) that governs the table when no column sort is active. Both are intentional.
function compareByColumn(
  a: ReviewsRow,
  b: ReviewsRow,
  column: SortColumn,
  pick: PickTitle,
): number {
  if (column === 'hash') return a.chart.hash.localeCompare(b.chart.hash);
  // Missing values never reach here - see applySort.
  if (isChartColumn(column)) return a.chart[column]! - b.chart[column]!;
  switch (column) {
    case 'meter':
      return a.chart.meter - b.chart.meter;
    case 'title':
      return titleOf(a.chart, pick).localeCompare(titleOf(b.chart, pick));
    case 'pack':
      return a.pack.localeCompare(b.pack);
    case 'stepartist':
      return a.stepartist.localeCompare(b.stepartist);
    case 'submitter':
      return a.submitter.localeCompare(b.submitter);
    case 'reviewCount':
      return a.reviewCount - b.reviewCount;
    case 'ratingCount':
      return a.ratingCount - b.ratingCount;
    // Missing values never reach here - applySort pulls them out first (see NULLS_LAST_COLUMNS).
    case 'avgRating':
    case 'minRating':
    case 'maxRating':
    case 'stdevRating':
      return a[column]! - b[column]!;
    case 'commentCount':
      return a.commentCount - b.commentCount;
    case 'lastActivity':
      return Date.parse(a.lastActivity!) - Date.parse(b.lastActivity!);
  }
}

// Rating columns are null for a chart with no ratings yet, and lastActivity for one with no
// reviews or comments. Those rows always sink to the bottom, in both directions - "no data" isn't
// the lowest or highest value, so it shouldn't flip to the top when the sort reverses.
const NULLS_LAST_COLUMNS = new Set<SortColumn>([
  'avgRating',
  'minRating',
  'maxRating',
  'stdevRating',
  'lastActivity',
]);

// Ties on a rating column fall back to review count, most-reviewed first in both directions - a
// rating backed by more reviews is the more meaningful one to see first.
const REVIEW_COUNT_TIEBREAK_COLUMNS = new Set<SortColumn>([
  'avgRating',
  'minRating',
  'maxRating',
  'stdevRating',
]);

function applySort(rows: ReviewsRow[], sort: SortState, pick: PickTitle): ReviewsRow[] {
  if (!sort) return rows;
  const { column } = sort;
  const direction = sort.direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const primary = comparePrimary(a, b);
    if (primary !== 0 || !REVIEW_COUNT_TIEBREAK_COLUMNS.has(column)) return primary;
    return b.reviewCount - a.reviewCount;
  });

  function comparePrimary(a: ReviewsRow, b: ReviewsRow): number {
    if (isChartColumn(column)) {
      const aMissing = a.chart[column] === null;
      const bMissing = b.chart[column] === null;
      if (aMissing || bMissing) return Number(aMissing) - Number(bMissing);
    } else if (NULLS_LAST_COLUMNS.has(column)) {
      const aMissing = a[column as keyof ReviewsRow] === null;
      const bMissing = b[column as keyof ReviewsRow] === null;
      if (aMissing || bMissing) return Number(aMissing) - Number(bMissing);
    }
    return direction * compareByColumn(a, b, column, pick);
  }
}

// Cancel-style icon shown inline after the title whenever a chart's timing changes are
// significant enough that CMOD-ability isn't automatically okay - see the Reviews plan's
// cmoddability rule. Hidden entirely (including when hasSignificantTimingChanges is false)
// whenever the chart is CMOD OKAY, since that's the by-far-most-common case.
export function CmoddabilityIndicator({
  chart,
  cmodPreference,
}: {
  chart: Pick<ReviewsChart, 'hasSignificantTimingChanges'>;
  cmodPreference: string;
}) {
  if (!chart.hasSignificantTimingChanges || cmodPreference === 'CMOD_OKAY') return null;
  const tooltip = cmodPreference === 'NO_CMOD' ? 'NO CMOD' : 'NO CMOD (not the author)';
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Ban className="text-destructive size-3.5 shrink-0" aria-label={tooltip} />
      </TooltipTrigger>
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  );
}

// Shown inline after the title whenever the submitter has explicitly withheld public-review
// consent or isn't the stepartist. Silent for CONSENTS/unanswered - absence already
// communicates "no objection on file," mirroring how the cmoddability icon stays silent for
// the default-okay case.
export function PublicConsentIndicator({
  submitter,
  consentToPublicReview,
}: {
  submitter: string;
  consentToPublicReview: string | null;
}) {
  if (consentToPublicReview !== 'DOES_NOT_CONSENT' && consentToPublicReview !== 'NOT_STEPARTIST') {
    return null;
  }
  const tooltip =
    consentToPublicReview === 'NOT_STEPARTIST'
      ? `${submitter} is not the stepartist`
      : `${submitter} does NOT consent to public review`;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <GlobeOff className="text-destructive size-3.5 shrink-0" aria-label={tooltip} />
      </TooltipTrigger>
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  );
}

// The under-title flag badges - exported so the Suggestions table renders them identically.
export function BasicCheckBadges({ checks }: { checks: ReviewsRow['basicChecks'] }) {
  if (checks.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {checks.map((check) =>
        check.level === 'DISQUALIFIED' ? (
          // Both badges get an explicit border, not just a fill - the row itself is tinted
          // the same amber/red family (REVIEWS_ROW_TONE_CLASS above), so a same-hue fill
          // alone can end up nearly indistinguishable from the row behind it (this is what
          // happened to the warning badge before the border was added: bg-amber-100 badge
          // on a bg-amber-100 row is a completely invisible edge). destructive's own fill
          // happens to differ enough from bg-red-100 to read on its own, but the border
          // makes that robust rather than incidental.
          <Badge key={check.id} variant="destructive" className="border-destructive/30">
            {check.label}
          </Badge>
        ) : (
          <Badge
            key={check.id}
            className="border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-400"
          >
            {check.label}
          </Badge>
        ),
      )}
    </div>
  );
}

function TitleCell({ row, eventSlug }: { row: ReviewsRow; eventSlug: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="inline-flex items-center gap-1.5">
        <Link
          to={`/events/${encodeURIComponent(eventSlug)}/submissions/${encodeURIComponent(row.fileId)}`}
          className="hover:underline"
        >
          <DisplayTitle native={row.chart.title} romaji={row.chart.titleRomaji} />
        </Link>
        <CmoddabilityIndicator chart={row.chart} cmodPreference={row.cmodPreference} />
        <PublicConsentIndicator
          submitter={row.submitter}
          consentToPublicReview={row.consentToPublicReview}
        />
      </span>
      {(row.chart.subtitle || row.chart.subtitleRomaji) && (
        <DisplayTitle
          native={row.chart.subtitle}
          romaji={row.chart.subtitleRomaji}
          className="text-muted-foreground text-xs"
        />
      )}
      <BasicCheckBadges checks={row.basicChecks} />
    </div>
  );
}

// Generic over the column key so the Suggestions table shares the same header behavior.
export function SortableHeader<C extends string>({
  label,
  column,
  sort,
  onToggle,
}: {
  label: string;
  column: C;
  sort: { column: C; direction: 'asc' | 'desc' } | null;
  onToggle: (column: C) => void;
}) {
  const active = sort?.column === column;
  return (
    <button
      type="button"
      className="inline-flex cursor-pointer items-center gap-1 font-medium"
      onClick={() => onToggle(column)}
    >
      {label}
      {active &&
        (sort!.direction === 'asc' ? (
          <ChevronUp className="size-3.5" />
        ) : (
          <ChevronDown className="size-3.5" />
        ))}
    </button>
  );
}

// One table row, memoized: toggling a row's Selected checkbox patches just that row object in
// useReviews (every other row keeps its identity), so only the changed row re-renders instead of
// all ~1300 rows - each with badges and tooltips - on every click. Every prop must stay
// referentially stable for this to work: callers pass memoized/stable callbacks and arrays.
const ReviewsTableRow = memo(function ReviewsTableRow({
  row,
  index,
  visibleColumns,
  eventSlug,
  onEditReview,
  onToggleSelected,
  selectedTechTags,
}: {
  row: ReviewsRow;
  index: number;
  visibleColumns: ReviewsColumnKey[];
  eventSlug: string;
  onEditReview: (fileId: string) => void;
  onToggleSelected: (fileId: string, selected: boolean) => void;
  selectedTechTags: string[];
}) {
  // rowNumber is the only renderer that needs the row's position rather than its own data.
  const cellRenderers: Record<Exclude<ReviewsColumnKey, ChartMetricColumnKey>, () => ReactNode> = {
    rowNumber: () => index + 1,
    addEdit: () => (
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={row.hasOwnReview ? 'Edit your review' : 'Add a review'}
        onClick={() => onEditReview(row.fileId)}
      >
        {row.hasOwnReview ? <SquareCheck /> : <SquarePen />}
      </Button>
    ),
    selected: () => (
      <div className="flex justify-center">
        <Checkbox
          checked={row.isSelected}
          aria-label={row.isSelected ? 'Unselect this chart' : 'Select this chart'}
          onCheckedChange={(checked) => onToggleSelected(row.fileId, checked === true)}
        />
      </div>
    ),
    meter: () => (
      <DifficultyBadge label={chartBadgeLabel(row.chart)} difficulty={row.chart.difficulty} />
    ),
    title: () => <TitleCell row={row} eventSlug={eventSlug} />,
    pack: () => row.pack,
    stepartist: () => row.stepartist,
    submitter: () => row.submitter,
    techTags: () => <TechTagsCell techTags={row.techTags} selectedTechTags={selectedTechTags} />,
    reviewCount: () => row.reviewCount,
    ratingCount: () => row.ratingCount,
    avgRating: () => <RatingCell value={row.avgRating} />,
    minRating: () => <RatingCell value={row.minRating} />,
    maxRating: () => <RatingCell value={row.maxRating} />,
    stdevRating: () => <StdevCell value={row.stdevRating} />,
    commentCount: () => row.commentCount,
    lastActivity: () => (row.lastActivity ? format(new Date(row.lastActivity), 'PP p') : '—'),
    hash: () => <span className="font-mono text-xs">{row.chart.hash}</span>,
  };

  return (
    <TableRow className={rowToneClassName(row)}>
      {visibleColumns.map((key) => (
        <TableCell key={key} className={columnClassName(key)}>
          {isChartColumn(key) && key !== 'hash'
            ? formatChartMetric(row.chart, key)
            : cellRenderers[key]()}
        </TableCell>
      ))}
    </TableRow>
  );
});

export function ReviewsTable({
  rows,
  columnOrder,
  columnVisibility,
  eventSlug,
  onEditReview,
  onToggleSelected,
  sort,
  onSortChange,
  selectedTechTags,
}: {
  rows: ReviewsRow[];
  columnOrder: ReviewsColumnKey[];
  columnVisibility: ReviewsColumnVisibility;
  eventSlug: string;
  onEditReview: (fileId: string) => void;
  onToggleSelected: (fileId: string, selected: boolean) => void;
  // Lifted to the caller (rather than owned here) so it can be persisted the same way the
  // filters are - see use-reviews-sort.ts.
  sort: SortState;
  onSortChange: (sort: SortState) => void;
  // The Tech Tags filter's own selection (codes) - highlighted in the Tech Tags column so the
  // tags driving a row's best-match rank stand out from the rest of its claimed tags.
  selectedTechTags: string[];
}) {
  const pick = useDisplayTitle();
  const sortedRows = useMemo(() => applySort(rows, sort, pick), [rows, sort, pick]);

  function toggleSort(column: SortColumn) {
    if (!sort || sort.column !== column) {
      onSortChange({ column, direction: NUMERIC_SORT_COLUMNS.has(column) ? 'desc' : 'asc' });
    } else if (sort.direction === 'desc') {
      onSortChange({ column, direction: 'asc' });
    } else {
      onSortChange(null); // third click reverts to the server's default row order
    }
  }

  // Add/Edit has no meaningful header text (it's just the icon-button column) - every other
  // header reuses the same label shown in the column-visibility settings dialog.
  const headerLabels: Record<ReviewsColumnKey, string> = { ...REVIEWS_COLUMN_LABELS, addEdit: '' };

  // Memoized so its identity is stable across renders - ReviewsTableRow's memo compares it.
  const visibleColumns = useMemo(
    () => columnOrder.filter((key) => columnVisibility[key]),
    [columnOrder, columnVisibility],
  );

  return (
    <Table>
      <TableHeader>
        <TableRow>
          {visibleColumns.map((key) => (
            <TableHead key={key} className={columnClassName(key)}>
              {SORTABLE_COLUMNS.has(key as SortColumn) ? (
                <SortableHeader
                  label={headerLabels[key]}
                  column={key as SortColumn}
                  sort={sort}
                  onToggle={toggleSort}
                />
              ) : (
                headerLabels[key]
              )}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {sortedRows.map((row, index) => (
          <ReviewsTableRow
            key={row.fileId}
            row={row}
            index={index}
            visibleColumns={visibleColumns}
            eventSlug={eventSlug}
            onEditReview={onEditReview}
            onToggleSelected={onToggleSelected}
            selectedTechTags={selectedTechTags}
          />
        ))}
      </TableBody>
    </Table>
  );
}
