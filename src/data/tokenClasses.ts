/**
 * Token classes shared by Cost by model and Cost by business group.
 * Volumes are billions of tokens. Costs are dollars.
 * Input = uncached + cached + cache write. Output = output excluding reasoning + reasoning.
 */

export const TOKEN_TYPES = [
  { value: 'all', label: 'All token types' },
  { value: 'inp', label: 'Input (all)' },
  { value: 'unc', label: 'Uncached input' },
  { value: 'cach', label: 'Cached input' },
  { value: 'cw', label: 'Cache write' },
  { value: 'out', label: 'Output (all)' },
  { value: 'rs', label: 'Reasoning output' },
] as const;

export type TokenTypeId = (typeof TOKEN_TYPES)[number]['value'];

export const TOKEN_TYPE_OPTIONS = TOKEN_TYPES.map((type) => ({
  value: type.value,
  label: type.label,
}));

/** Illustrative blended $ per 1M tokens, used to split a row's cost across classes. */
const PRICE = {
  unc: 2.2435,
  cach: 0.2075,
  cw: 2.8114,
  outNr: 12.7814,
  rs: 12.8045,
} as const;

const CACHE_WRITE_OF_INPUT = 0.0281;
const REASONING_OF_OUTPUT = 0.1263;

export interface ClassSplit {
  tokens: Record<TokenTypeId, number>;
  cost: Record<TokenTypeId, number>;
}

export function tokenTypeLabel(id: TokenTypeId): string {
  return TOKEN_TYPES.find((type) => type.value === id)?.label ?? id;
}

export function splitClasses(args: {
  allTokens: number;
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
  cost: number;
  /** When set, output (all) cost is pinned and the remainder is treated as input. */
  outputCost?: number;
}): ClassSplit {
  const cacheWrite = args.inputTokens * CACHE_WRITE_OF_INPUT;
  const reasoning = args.outputTokens * REASONING_OF_OUTPUT;
  const uncached = Math.max(0, args.inputTokens - args.cachedTokens - cacheWrite);
  const outputRest = Math.max(0, args.outputTokens - reasoning);

  const weight = {
    unc: uncached * PRICE.unc,
    cach: args.cachedTokens * PRICE.cach,
    cw: cacheWrite * PRICE.cw,
    outNr: outputRest * PRICE.outNr,
    rs: reasoning * PRICE.rs,
  };

  let costUnc: number;
  let costCach: number;
  let costCw: number;
  let costOutNr: number;
  let costRs: number;

  if (args.outputCost != null) {
    const outputWeight = weight.outNr + weight.rs || 1;
    costOutNr = (args.outputCost * weight.outNr) / outputWeight;
    costRs = (args.outputCost * weight.rs) / outputWeight;
    const inputCost = args.cost - args.outputCost;
    const inputWeight = weight.unc + weight.cach + weight.cw || 1;
    costUnc = (inputCost * weight.unc) / inputWeight;
    costCach = (inputCost * weight.cach) / inputWeight;
    costCw = (inputCost * weight.cw) / inputWeight;
  } else {
    const totalWeight = weight.unc + weight.cach + weight.cw + weight.outNr + weight.rs || 1;
    costUnc = (args.cost * weight.unc) / totalWeight;
    costCach = (args.cost * weight.cach) / totalWeight;
    costCw = (args.cost * weight.cw) / totalWeight;
    costOutNr = (args.cost * weight.outNr) / totalWeight;
    costRs = (args.cost * weight.rs) / totalWeight;
  }

  return {
    tokens: {
      all: args.allTokens,
      inp: args.inputTokens,
      unc: uncached,
      cach: args.cachedTokens,
      cw: cacheWrite,
      out: args.outputTokens,
      rs: reasoning,
    },
    cost: {
      all: args.cost,
      inp: costUnc + costCach + costCw,
      unc: costUnc,
      cach: costCach,
      cw: costCw,
      out: costOutNr + costRs,
      rs: costRs,
    },
  };
}

/** Up to two decimals, trailing zeros dropped, except whole numbers stay one decimal (`0.0B`). */
export function formatBillions(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  if (Number.isInteger(rounded)) return `${rounded.toFixed(1)}B`;
  return `${rounded.toFixed(2).replace(/0$/, '')}B`;
}

/** Business-group table: one decimal, matching the grouped mockup (`213.8B`). */
export function formatBillions1(n: number): string {
  return `${n.toFixed(1)}B`;
}

export function formatRequests(millions: number): string {
  return `${millions.toFixed(2)}M`;
}

export function formatTableMoney(n: number): string {
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

export function formatKpiMoney(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  return `$${Math.round(n / 1000)}K`;
}

export function formatQuotaMoney(n: number): string {
  return `$${Math.round(n / 1000)}K`;
}

export function formatPerMillion(cost: number, tokensBillions: number): string {
  if (tokensBillions <= 0) return '—';
  return `$${(cost / (tokensBillions * 1000)).toFixed(2)}`;
}

export function formatSignedPercent(delta: number): string {
  const pct = delta * 100;
  const sign = pct > 0 || Object.is(pct, 0) ? '+' : '';
  return `${sign}${pct.toFixed(1)}%`;
}

export function periodDelta(cost: number, prior: number): number {
  if (prior === 0) return 0;
  return cost / prior - 1;
}

const AXIS_STEPS = [0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 40, 50];

/** Four grid steps that cover the tallest bar, same ladder as the cost mockup. */
export function niceChartAxis(maxValue: number): { yMax: number; yInterval: number } {
  const target = Math.max(maxValue, 0.01) * 1.02;
  const step = AXIS_STEPS.find((candidate) => candidate * 4 >= target) ?? Math.ceil(target / 4);
  return { yMax: step * 4, yInterval: step };
}

export function formatBarLabel(value: number): string {
  if (Math.abs(value) >= 5) return value.toFixed(1);
  return value.toFixed(2);
}
