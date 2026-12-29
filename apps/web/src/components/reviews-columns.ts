// Shared column metadata for the Reviews table and its column-visibility settings dialog -
// kept separate from both so neither has to import the other.

import { sanitizeOrder, withDefaults } from '@/lib/column-settings';

// The parsed chart's own hash and measured stats, in their default order. Keys match ReviewsChart's
// field names. Hidden as a group by the "Hide chart columns" checkbox in the columns dialog.
export const CHART_COLUMNS = [
  'hash',
  'totalSteps',
  'totalRolls',
  'totalHolds',
  'totalMines',
  'lengthSeconds',
  'totalMeasures',
  'totalStreamMeasures',
  'totalTrueStreamMeasures',
  'weightedNps',
  'bracketCount',
  'halfCrossoverCount',
  'fullCrossoverCount',
  'downFootswitchCount',
  'upFootswitchCount',
  'footswitchCount',
  'doublestepCount',
  'jackCount',
  'sideswitchCount',
] as const;

export type ChartColumnKey = (typeof CHART_COLUMNS)[number];
export type ChartMetricColumnKey = Exclude<ChartColumnKey, 'hash'>;

export const CHART_METRIC_COLUMNS = CHART_COLUMNS.filter(
  (key): key is ChartMetricColumnKey => key !== 'hash',
);

const CHART_COLUMN_SET = new Set<string>(CHART_COLUMNS);

export function isChartColumn(key: string): key is ChartColumnKey {
  return CHART_COLUMN_SET.has(key);
}

export type ReviewsColumnKey =
  | 'rowNumber'
  | 'addEdit'
  | 'selected'
  | 'meter'
  | 'title'
  | 'pack'
  | 'stepartist'
  | 'submitter'
  | 'techTags'
  | 'reviewCount'
  | 'ratingCount'
  | 'avgRating'
  | 'minRating'
  | 'maxRating'
  | 'stdevRating'
  | 'commentCount'
  | 'lastActivity'
  | ChartColumnKey;

export type ReviewsColumnVisibility = Record<ReviewsColumnKey, boolean>;

// The canonical key set and its default order - also the value new users (or a fresh browser
// profile) start with before ever reordering columns via the settings dialog.
export const REVIEWS_COLUMN_ORDER: ReviewsColumnKey[] = [
  'rowNumber',
  'addEdit',
  'selected',
  'meter',
  'title',
  'pack',
  'stepartist',
  'submitter',
  'techTags',
  'reviewCount',
  'ratingCount',
  'avgRating',
  'minRating',
  'maxRating',
  'stdevRating',
  'commentCount',
  'lastActivity',
  ...CHART_COLUMNS,
];

// See lib/column-settings.ts for why both of these exist.
export function sanitizeColumnOrder(order: ReviewsColumnKey[]): ReviewsColumnKey[] {
  // An order saved before the chart columns existed gets them at the end, rather than wherever
  // that user happened to have moved Last activity (their preceding column in the default order).
  const withChartColumns = order.some(isChartColumn) ? order : [...order, ...CHART_COLUMNS];
  return sanitizeOrder(withChartColumns, REVIEWS_COLUMN_ORDER);
}

export function sanitizeColumnVisibility(
  visibility: ReviewsColumnVisibility,
): ReviewsColumnVisibility {
  return withDefaults(visibility, DEFAULT_REVIEWS_COLUMN_VISIBILITY);
}

export const REVIEWS_COLUMN_LABELS: Record<ReviewsColumnKey, string> = {
  rowNumber: '#',
  addEdit: 'Add/Edit',
  selected: 'Selected',
  meter: 'Meter',
  title: 'Title',
  pack: 'Pack',
  stepartist: 'Stepartist',
  submitter: 'Submitter',
  techTags: 'Tech Tags',
  reviewCount: '# reviews',
  ratingCount: '# ratings',
  avgRating: 'Avg. rating',
  minRating: 'Min. rating',
  maxRating: 'Max rating',
  stdevRating: 'Stdev rating',
  commentCount: '# comments',
  lastActivity: 'Last activity',
  hash: 'Hash',
  totalSteps: 'Steps',
  totalRolls: 'Rolls',
  totalHolds: 'Holds',
  totalMines: 'Mines',
  lengthSeconds: 'Length',
  totalMeasures: 'Total measures',
  totalStreamMeasures: 'Stream measures',
  totalTrueStreamMeasures: 'True stream measures',
  weightedNps: 'Weighted NPS',
  bracketCount: 'Brackets',
  halfCrossoverCount: 'Half crossovers',
  fullCrossoverCount: 'Full crossovers',
  downFootswitchCount: 'Down footswitches',
  upFootswitchCount: 'Up footswitches',
  footswitchCount: 'Footswitches',
  doublestepCount: 'Doublesteps',
  jackCount: 'Jacks',
  sideswitchCount: 'Sideswitches',
};

// Meter and Title are the table's forced-visible identity columns - a curator can't hide
// them, unlike every other column here.
export const FORCED_VISIBLE_REVIEWS_COLUMNS: ReviewsColumnKey[] = ['meter', 'title'];

export const DEFAULT_REVIEWS_COLUMN_VISIBILITY: ReviewsColumnVisibility = {
  rowNumber: true,
  addEdit: true,
  selected: true,
  meter: true,
  title: true,
  pack: true,
  stepartist: true,
  submitter: true,
  techTags: false,
  reviewCount: true,
  ratingCount: true,
  avgRating: true,
  minRating: false,
  maxRating: false,
  stdevRating: false,
  commentCount: false,
  lastActivity: true,
  // Opt-in: these also stay hidden until "Hide chart columns" is unchecked.
  hash: false,
  totalSteps: false,
  totalRolls: false,
  totalHolds: false,
  totalMines: false,
  lengthSeconds: false,
  totalMeasures: false,
  totalStreamMeasures: false,
  totalTrueStreamMeasures: false,
  weightedNps: false,
  bracketCount: false,
  halfCrossoverCount: false,
  fullCrossoverCount: false,
  downFootswitchCount: false,
  upFootswitchCount: false,
  footswitchCount: false,
  doublestepCount: false,
  jackCount: false,
  sideswitchCount: false,
};

// What the table actually shows: hiding the chart columns overrides their individual checkboxes
// without changing them, so unhiding brings back the same set.
export function applyHideChartColumns(
  visibility: ReviewsColumnVisibility,
  hideChartColumns: boolean,
): ReviewsColumnVisibility {
  if (!hideChartColumns) return visibility;
  const next = { ...visibility };
  for (const key of CHART_COLUMNS) next[key] = false;
  return next;
}

export const REVIEWS_COLUMN_STORAGE_KEY = 'itl-reviews-columns';
export const REVIEWS_COLUMN_ORDER_STORAGE_KEY = 'itl-reviews-column-order';
export const REVIEWS_HIDE_CHART_COLUMNS_STORAGE_KEY = 'itl-reviews-hide-chart-columns';
