/**
 * Illustrative cost by team, business unit, and cost center.
 * Input, output, and total cost match Cost by model ($1.26M, 213.75B in, 71.25B out).
 * Cached input is the portion of input already cached (67.8B), not an extra bucket.
 */

import { modelChartColors, type ModelChartColors } from './modelColors';
import {
  splitClasses,
  TOKEN_TYPES,
  type ClassSplit,
  type TokenTypeId,
} from './tokenClasses';

export type GroupBy = 'team' | 'bu' | 'cc';

export const GROUP_BY_OPTIONS: { value: GroupBy; label: string }[] = [
  { value: 'team', label: 'Team' },
  { value: 'bu', label: 'Business unit' },
  { value: 'cc', label: 'Cost center' },
];

export const BUSINESS_UNIT_ORDER = [
  'Customer Service',
  'Manufacturing',
  'Engineering',
  'Corporate (Finance & IT)',
  'Unattributed',
] as const;

export const BUSINESS_UNIT_QUOTA: Record<string, number> = {
  Manufacturing: 450_000,
  'Customer Service': 480_000,
  Engineering: 300_000,
  'Corporate (Finance & IT)': 150_000,
};

export const DAILY_CATEGORIES = [
  'Aug 1',
  'Aug 2',
  'Aug 3',
  'Aug 4',
  'Aug 5',
  'Aug 6',
  'Aug 7',
  'Aug 8',
  'Aug 9',
  'Aug 10',
  'Aug 11',
];

/** Daily cost in $ thousands for every token type. Aug 9–10 are the engineering spike. */
export const DAILY_COST_THOUSANDS = [9.8, 10.1, 10.0, 9.9, 10.2, 10.0, 9.7, 10.3, 150.4, 153.6, 10.0];

export const SPIKE_DAY_INDEXES = new Set([8, 9]);

interface ChartMix {
  names: string[];
  normal: number[];
  spike: number[];
}

export const CHART_GROUPS: Record<GroupBy, ChartMix> = {
  bu: {
    names: [
      'Customer Service',
      'Manufacturing',
      'Engineering',
      'Corporate (Finance & IT)',
      'Unattributed',
    ],
    normal: [0.36, 0.28, 0.24, 0.08, 0.04],
    spike: [0.25, 0.1, 0.52, 0.05, 0.08],
  },
  team: {
    names: [
      'Quality Inspection',
      'Claims Processing',
      'Software Engineering',
      'Customer Support',
      'Other teams',
      'Unattributed',
    ],
    normal: [0.28, 0.26, 0.17, 0.1, 0.15, 0.04],
    spike: [0.1, 0.14, 0.5, 0.08, 0.1, 0.08],
  },
  cc: {
    names: ['CC-1001', 'CC-2040', 'CC-3100', 'CC-2055', 'Other cost centers', 'Unassigned'],
    normal: [0.28, 0.26, 0.17, 0.1, 0.15, 0.04],
    spike: [0.1, 0.14, 0.5, 0.08, 0.1, 0.08],
  },
};

const PALETTE_MODELS = [
  'Claude Sonnet 4.6',
  'Llama 3.3 70B',
  'Llama 3.1 405B',
  'Coding agent',
  'Qwen 32B',
] as const;

function swatchAt(index: number): ModelChartColors {
  return modelChartColors(PALETTE_MODELS[Math.min(index, PALETTE_MODELS.length - 1)]);
}

const UNATTRIBUTED_SWATCH = modelChartColors('');

export function businessUnitSwatch(name: string): ModelChartColors {
  const index = BUSINESS_UNIT_ORDER.indexOf(name as (typeof BUSINESS_UNIT_ORDER)[number]);
  if (index < 0 || index === BUSINESS_UNIT_ORDER.length - 1) return UNATTRIBUTED_SWATCH;
  return swatchAt(index);
}

export function chartSliceSwatch(name: string): ModelChartColors {
  if (name === 'Unattributed' || name === 'Unassigned') return UNATTRIBUTED_SWATCH;
  if (name === 'Other teams' || name === 'Other cost centers') return modelChartColors('Qwen 32B');
  const unit = BUSINESS_UNIT_ORDER.find((entry) => entry === name);
  if (unit) return businessUnitSwatch(unit);
  const team = BUSINESS_TEAMS.find((entry) => entry.name === name || entry.costCenter === name);
  if (team) return { color: team.color, emphasisColor: team.emphasisColor };
  return UNATTRIBUTED_SWATCH;
}

interface RawTeam {
  id: string;
  name: string;
  businessUnit: string;
  costCenter: string;
  costCenterName: string;
  tokens: number;
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
  requests: number;
  cost: number;
  /** Fractional change vs the previous period, applied to every token class. */
  delta: number;
  unattributed?: boolean;
}

const RAW_TEAMS: RawTeam[] = [
  {
    id: 'qi',
    name: 'Quality Inspection',
    businessUnit: 'Manufacturing',
    costCenter: 'CC-1001',
    costCenterName: 'Manufacturing Quality',
    tokens: 78,
    inputTokens: 58.5,
    cachedTokens: 19.9,
    outputTokens: 19.5,
    requests: 1.12,
    cost: 356_000,
    delta: 0.041,
  },
  {
    id: 'claims',
    name: 'Claims Processing',
    businessUnit: 'Customer Service',
    costCenter: 'CC-2040',
    costCenterName: 'Claims Operations',
    tokens: 52,
    inputTokens: 39,
    cachedTokens: 10.9,
    outputTokens: 13,
    requests: 0.58,
    cost: 318_000,
    delta: 0.098,
  },
  {
    id: 'swe',
    name: 'Software Engineering',
    businessUnit: 'Engineering',
    costCenter: 'CC-3100',
    costCenterName: 'Engineering Platform',
    tokens: 44,
    inputTokens: 33,
    cachedTokens: 14.9,
    outputTokens: 11,
    requests: 0.41,
    cost: 262_000,
    delta: 0.642,
  },
  {
    id: 'support',
    name: 'Customer Support',
    businessUnit: 'Customer Service',
    costCenter: 'CC-2055',
    costCenterName: 'Customer Support',
    tokens: 38,
    inputTokens: 28.5,
    cachedTokens: 10.8,
    outputTokens: 9.5,
    requests: 0.55,
    cost: 128_000,
    delta: 0.175,
  },
  {
    id: 'fin',
    name: 'Finance Operations',
    businessUnit: 'Corporate (Finance & IT)',
    costCenter: 'CC-5000',
    costCenterName: 'Finance',
    tokens: 21,
    inputTokens: 15.75,
    cachedTokens: 3.5,
    outputTokens: 5.25,
    requests: 0.3,
    cost: 64_000,
    delta: -0.021,
  },
  {
    id: 'ds',
    name: 'Data & Analytics',
    businessUnit: 'Engineering',
    costCenter: 'CC-3150',
    costCenterName: 'Data & Analytics',
    tokens: 16,
    inputTokens: 12,
    cachedTokens: 3.7,
    outputTokens: 4,
    requests: 0.14,
    cost: 48_000,
    delta: 0.38,
  },
  {
    id: 'it',
    name: 'Shared Platform / IT',
    businessUnit: 'Corporate (Finance & IT)',
    costCenter: 'CC-4200',
    costCenterName: 'Corporate IT',
    tokens: 12,
    inputTokens: 9,
    cachedTokens: 2.3,
    outputTokens: 3,
    requests: 0.1,
    cost: 34_000,
    delta: -0.045,
  },
  {
    id: 'un',
    name: 'Unattributed',
    businessUnit: 'Unattributed',
    costCenter: 'Unassigned',
    costCenterName: 'No cost center',
    tokens: 24,
    inputTokens: 18,
    cachedTokens: 1.8,
    outputTokens: 6,
    requests: 0.15,
    cost: 46_000,
    delta: 0.18,
    unattributed: true,
  },
];

export interface BusinessTeam {
  id: string;
  name: string;
  businessUnit: string;
  costCenter: string;
  costCenterName: string;
  requests: number;
  delta: number;
  unattributed: boolean;
  split: ClassSplit;
  color: string;
  emphasisColor: string;
}

let paletteIndex = 0;

export const BUSINESS_TEAMS: BusinessTeam[] = RAW_TEAMS.map((team) => {
  const swatch = team.unattributed
    ? UNATTRIBUTED_SWATCH
    : swatchAt(paletteIndex < 4 ? paletteIndex : 4);
  if (!team.unattributed) paletteIndex += 1;
  return {
    id: team.id,
    name: team.name,
    businessUnit: team.businessUnit,
    costCenter: team.costCenter,
    costCenterName: team.costCenterName,
    requests: team.requests,
    delta: team.delta,
    unattributed: Boolean(team.unattributed),
    color: swatch.color,
    emphasisColor: swatch.emphasisColor,
    split: splitClasses({
      allTokens: team.tokens,
      inputTokens: team.inputTokens,
      cachedTokens: team.cachedTokens,
      outputTokens: team.outputTokens,
      cost: team.cost,
    }),
  };
});

/** Cached input summed across teams. Cost by model uses the same fleet total. */
export const FLEET_CACHED_INPUT_BILLIONS = BUSINESS_TEAMS.reduce(
  (sum, team) => sum + team.split.tokens.cach,
  0,
);

export interface TypeMeasure {
  tokens: number;
  cost: number;
  prior: number;
}

export interface GroupMeasure {
  requests: number;
  costAll: number;
  byType: Record<TokenTypeId, TypeMeasure>;
}

export function emptyMeasure(): GroupMeasure {
  const byType = {} as Record<TokenTypeId, TypeMeasure>;
  for (const type of TOKEN_TYPES) {
    byType[type.value] = { tokens: 0, cost: 0, prior: 0 };
  }
  return { requests: 0, costAll: 0, byType };
}

export function measureOf(teams: readonly BusinessTeam[]): GroupMeasure {
  const measure = emptyMeasure();
  for (const team of teams) {
    measure.requests += team.requests;
    measure.costAll += team.split.cost.all;
    for (const type of TOKEN_TYPES) {
      const id = type.value;
      const cost = team.split.cost[id];
      measure.byType[id].tokens += team.split.tokens[id];
      measure.byType[id].cost += cost;
      measure.byType[id].prior += cost / (1 + team.delta);
    }
  }
  return measure;
}

export const FLEET_MEASURE = measureOf(BUSINESS_TEAMS);
