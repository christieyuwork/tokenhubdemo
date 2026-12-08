import { useMemo, useState } from 'react';
import {
  DataRow,
  DateInput,
  HeaderRow,
  IconButton,
  type DateRangeValue,
} from '@cake-admin/cakeand';
import { ArrowDown, ArrowUp } from 'lucide-react';
import styled from 'styled-components';
import { StackedBarChart, type StackedBarSeries } from '../charts/StackedBarChart';
import { FLEET_CACHED_INPUT_BILLIONS } from '../data/businessGroups';
import { modelBadgeColor, modelChartColors } from '../data/modelColors';
import {
  formatBarLabel,
  formatBillions,
  formatBillions1,
  formatKpiMoney,
  formatPerMillion,
  formatRequests,
  formatTableMoney,
  niceChartAxis,
  splitClasses,
  TOKEN_TYPE_OPTIONS,
  tokenTypeLabel,
  type ClassSplit,
  type TokenTypeId,
} from '../data/tokenClasses';
import {
  CellBadge,
  choiceSetting,
  CompactDataCell,
  dateRangeSetting,
  filterSettings,
  MetricCard,
  MetricGrid,
  ReportHeader,
  ReportPanel,
  ReportTable,
  SortableHeaderCell,
  TotalDataRow,
  ValueBadge,
  WideDataCell,
  reportCol,
  ReportFilterDropdown,
} from './ReportPage';

const CATEGORIES = [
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

const DAILY_TOTALS = [9.8, 10.1, 10.0, 9.9, 10.2, 10.0, 9.7, 10.3, 150.4, 153.6, 10.0];

const CHAT_COST = 0.24;

interface ModelSeries {
  name: string;
  share: number;
}

const MODEL_SERIES: ModelSeries[] = [
  { name: 'Claude Sonnet 4.6', share: 0.52 },
  { name: 'Llama 3.3 70B', share: 0.18 },
  { name: 'Llama 3.1 405B', share: 0.22 },
  { name: 'Coding + ThinkStation PGX', share: 0.08 },
];

interface ModelSource {
  id: string;
  model: string;
  provider: string;
  inputTokens: string;
  inputB: number;
  outputTokens: string;
  outputB: number;
  requests: string;
  requestsB: number;
  cost: string;
  costValue: number;
  perMillion: string;
  /** Output (all) dollars from the token-type mockup. Other classes share the remainder. */
  outputCost: number;
}

const MODEL_SOURCES: ModelSource[] = [
  {
    id: 'claude-sonnet',
    model: 'Claude Sonnet 4.6',
    provider: 'Public cloud',
    inputTokens: '97.5B',
    inputB: 97.5,
    outputTokens: '32.5B',
    outputB: 32.5,
    requests: '1.50M',
    requestsB: 1.5,
    cost: '$780,000',
    costValue: 780000,
    perMillion: '$6.00',
    outputCost: 552500,
  },
  {
    id: 'llama-405b',
    model: 'Llama 3.1 405B Instruct',
    provider: 'Lenovo / in-country',
    inputTokens: '71.25B',
    inputB: 71.25,
    outputTokens: '23.75B',
    outputB: 23.75,
    requests: '0.60M',
    requestsB: 0.6,
    cost: '$262,000',
    costValue: 262000,
    perMillion: '$2.76',
    outputCost: 200000,
  },
  {
    id: 'llama-70b',
    model: 'Llama 3.3 70B Instruct',
    provider: 'Lenovo infrastructure',
    inputTokens: '26.25B',
    inputB: 26.25,
    outputTokens: '8.75B',
    outputB: 8.75,
    requests: '1.00M',
    requestsB: 1,
    cost: '$60,000',
    costValue: 60000,
    perMillion: '$1.71',
    outputCost: 54500,
  },
  {
    id: 'coding-pgx',
    model: 'Coding agent + ThinkStation PGX',
    provider: 'Public cloud + ThinkStation PGX',
    inputTokens: '18.75B',
    inputB: 18.75,
    outputTokens: '6.25B',
    outputB: 6.25,
    requests: '0.25M',
    requestsB: 0.25,
    cost: '$154,000',
    costValue: 154000,
    perMillion: '$6.16',
    outputCost: 110000,
  },
];

const INPUT_TOTAL_B = MODEL_SOURCES.reduce((sum, row) => sum + row.inputB, 0);

interface ModelRow extends ModelSource {
  split: ClassSplit;
}

const MODEL_ROWS: ModelRow[] = MODEL_SOURCES.map((row) => ({
  ...row,
  split: splitClasses({
    allTokens: row.inputB + row.outputB,
    inputTokens: row.inputB,
    cachedTokens: (row.inputB / INPUT_TOTAL_B) * FLEET_CACHED_INPUT_BILLIONS,
    outputTokens: row.outputB,
    cost: row.costValue,
    outputCost: row.outputCost,
  }),
}));

const TOTAL = {
  inputTokens: '213.75B',
  cachedTokens: formatBillions(MODEL_ROWS.reduce((sum, row) => sum + row.split.tokens.cach, 0)),
  outputTokens: '71.25B',
  requests: '3.35M',
  cost: '$1,256,000',
  perMillion: '$4.41',
};

const ALL = 'all';

const GRAIN_OPTIONS = [
  { value: ALL, label: 'All' },
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
];

const PROVIDER_OPTIONS = [
  { value: ALL, label: 'All' },
  { value: 'Public cloud', label: 'Public cloud' },
  { value: 'Lenovo infrastructure', label: 'Lenovo infrastructure' },
  { value: 'Lenovo / in-country', label: 'Lenovo / in-country' },
  { value: 'Public cloud + ThinkStation PGX', label: 'Public cloud + ThinkStation PGX' },
];

const MODEL_OPTIONS = [
  { value: ALL, label: 'All' },
  ...MODEL_SERIES.map((item) => ({ value: item.name, label: item.name })),
];

const TotalLabel = styled.span`
  color: var(--color-text-icon-primary);
  font-size: var(--type-size-body);
  font-weight: var(--font-weight-bold);
  line-height: 1.35;
`;

type SortKey =
  | 'model'
  | 'provider'
  | 'inputTokens'
  | 'cachedTokens'
  | 'outputTokens'
  | 'typeTokens'
  | 'requests'
  | 'cost'
  | 'perMillion';

type SortDir = 'asc' | 'desc';

const ALL_COLUMNS: { key: SortKey; label: string; wide?: boolean }[] = [
  { key: 'model', label: 'Model' },
  { key: 'provider', label: 'Provider', wide: true },
  { key: 'inputTokens', label: 'Input tokens' },
  { key: 'cachedTokens', label: 'Cached tokens' },
  { key: 'outputTokens', label: 'Output tokens' },
  { key: 'requests', label: 'Requests' },
  { key: 'cost', label: 'Cost' },
  { key: 'perMillion', label: 'Cost per 1M tokens' },
];

function columnsFor(tokenType: TokenTypeId) {
  if (tokenType === 'all') return ALL_COLUMNS;
  const label = tokenTypeLabel(tokenType);
  return [
    { key: 'model' as const, label: 'Model' },
    { key: 'provider' as const, label: 'Provider', wide: true },
    { key: 'typeTokens' as const, label: `${label} tokens` },
    { key: 'requests' as const, label: 'Requests' },
    { key: 'cost' as const, label: `${label} cost` },
    { key: 'perMillion' as const, label: 'Cost per 1M tokens' },
  ];
}

/** Parse display metrics like "18.57B", "9.67M", "$340,000", "$16.44" into numbers. */
function metricValue(raw: string): number {
  const cleaned = raw.replace(/[$,]/g, '').trim();
  const match = cleaned.match(/^(-?[\d.]+)\s*([BMK])?$/i);
  if (!match) return Number(cleaned) || 0;
  const n = Number(match[1]);
  const suffix = (match[2] || '').toUpperCase();
  const mult = suffix === 'B' ? 1e9 : suffix === 'M' ? 1e6 : suffix === 'K' ? 1e3 : 1;
  return n * mult;
}

function sortValue(row: ModelRow, key: SortKey, tokenType: TokenTypeId): string | number {
  switch (key) {
    case 'model':
      return row.model;
    case 'provider':
      return row.provider;
    case 'inputTokens':
      return row.split.tokens.inp;
    case 'cachedTokens':
      return row.split.tokens.cach;
    case 'outputTokens':
      return row.split.tokens.out;
    case 'typeTokens':
      return row.split.tokens[tokenType];
    case 'requests':
      return row.requestsB;
    case 'cost':
      return tokenType === 'all' ? row.costValue : row.split.cost[tokenType];
    case 'perMillion':
      if (tokenType === 'all') return metricValue(row.perMillion);
      return row.split.tokens[tokenType] <= 0
        ? 0
        : row.split.cost[tokenType] / (row.split.tokens[tokenType] * 1000);
  }
}

export function CostByModel() {
  const [range, setRange] = useState<DateRangeValue>({ start: '', end: '' });
  const [grain, setGrain] = useState(ALL);
  const [provider, setProvider] = useState(ALL);
  const [model, setModel] = useState(ALL);
  const [tokenType, setTokenType] = useState<TokenTypeId>('all');
  const [sortKey, setSortKey] = useState<SortKey>('cost');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  const columns = columnsFor(tokenType);
  const activeSortKey = columns.some((column) => column.key === sortKey) ? sortKey : 'cost';

  const rows = useMemo(() => {
    const filtered = MODEL_ROWS.filter(
      (row) =>
        (provider === ALL || row.provider === provider) && (model === ALL || row.model === model),
    );
    return [...filtered].sort((left, right) => {
      const a = sortValue(left, activeSortKey, tokenType);
      const b = sortValue(right, activeSortKey, tokenType);
      const cmp =
        typeof a === 'string' && typeof b === 'string'
          ? a.localeCompare(b, undefined, { sensitivity: 'base' })
          : Number(a) - Number(b);
      return sortDir === 'desc' ? -cmp : cmp;
    });
  }, [activeSortKey, model, provider, sortDir, tokenType]);

  const typeTotals = useMemo(() => {
    return rows.reduce(
      (sum, row) => {
        sum.cost += row.split.cost[tokenType];
        sum.tokens += row.split.tokens[tokenType];
        sum.allCost += row.costValue;
        sum.allTokens += row.split.tokens.all;
        sum.requests += row.requestsB;
        return sum;
      },
      { cost: 0, tokens: 0, allCost: 0, allTokens: 0, requests: 0 },
    );
  }, [rows, tokenType]);

  function handleSort(key: SortKey) {
    if (activeSortKey === key) {
      setSortDir((current) => (current === 'desc' ? 'asc' : 'desc'));
      return;
    }
    setSortKey(key);
    setSortDir('desc');
  }

  const typeShare = typeTotals.allCost === 0 ? 0 : typeTotals.cost / typeTotals.allCost;

  const chartSeries = useMemo<StackedBarSeries[]>(
    () =>
      MODEL_SERIES.filter((item) => model === ALL || item.name === model).map((item) => {
        const chart = modelChartColors(item.name);
        return {
          name: item.name,
          color: chart.color,
          emphasisColor: chart.emphasisColor,
          data: DAILY_TOTALS.map((total) => total * item.share * (tokenType === 'all' ? 1 : typeShare)),
        };
      }),
    [model, tokenType, typeShare],
  );

  const chartTotals = useMemo(
    () =>
      DAILY_TOTALS.map((total) => {
        const share =
          model === ALL ? 1 : (MODEL_SERIES.find((item) => item.name === model)?.share ?? 0);
        return total * share * (tokenType === 'all' ? 1 : typeShare);
      }),
    [model, tokenType, typeShare],
  );

  const axis =
    tokenType === 'all'
      ? { yMax: 160, yInterval: 40 }
      : niceChartAxis(Math.max(0, ...chartTotals));

  const typeLabel = tokenTypeLabel(tokenType);
  const chartTitle =
    tokenType === 'all'
      ? 'Daily cost by model ($ thousands)'
      : `Daily ${typeLabel.toLowerCase()} cost by model ($ thousands)`;
  const costShareText =
    typeShare * 100 >= 10 ? `${(typeShare * 100).toFixed(0)}%` : `${(typeShare * 100).toFixed(1)}%`;
  const tokenShareText =
    typeTotals.allTokens === 0
      ? '0.0%'
      : `${((typeTotals.tokens / typeTotals.allTokens) * 100).toFixed(1)}%`;

  const tableCols = (
    tokenType === 'all'
      ? [
          reportCol.compact,
          reportCol.wide,
          reportCol.metric,
          reportCol.metric,
          reportCol.metric,
          reportCol.metric,
          reportCol.metric,
          reportCol.metric,
        ]
      : [
          reportCol.compact,
          reportCol.wide,
          reportCol.metric,
          reportCol.metric,
          reportCol.metric,
          reportCol.metric,
        ]
  ).join(' ');

  return (
    <>
      <ReportHeader
        title="Cost by model"
        description="Tokens and cost for each model."
        filtersPlacement="below"
        appliedFilters={filterSettings(
          dateRangeSetting(range, () => setRange({ start: '', end: '' })),
          choiceSetting('grain', 'Grain', grain, () => setGrain(ALL), GRAIN_OPTIONS),
          choiceSetting('provider', 'Provider', provider, () => setProvider(ALL), PROVIDER_OPTIONS),
          choiceSetting('model', 'Model', model, () => setModel(ALL), MODEL_OPTIONS),
          choiceSetting(
            'token-type',
            'Token type',
            tokenType,
            () => setTokenType('all'),
            TOKEN_TYPE_OPTIONS,
          ),
        )}
        filters={
          <>
            <DateInput
              mode="range"
              label="Date range"
              showHelper={false}
              rangeValue={range}
              onRangeValueChange={setRange}
            />
            <ReportFilterDropdown label="Grain" options={GRAIN_OPTIONS} value={grain} onValueChange={setGrain} />
            <ReportFilterDropdown
              label="Provider"
              options={PROVIDER_OPTIONS}
              value={provider}
              onValueChange={setProvider}
            />
            <ReportFilterDropdown label="Model" options={MODEL_OPTIONS} value={model} onValueChange={setModel} />
            <ReportFilterDropdown
              label="Token type"
              options={TOKEN_TYPE_OPTIONS}
              value={tokenType}
              onValueChange={(value) => setTokenType(value as TokenTypeId)}
            />
          </>
        }
      />
      <MetricGrid>
        {tokenType === 'all' ? (
          <>
            <MetricCard label="Total cost" value="$1.26M" caption="all workloads" />
            <MetricCard label="Total tokens" value="285.0B" caption="3:1 input/output mix" />
            <MetricCard label="Requests" value="3.35M" caption="all models" />
            <MetricCard
              label="Cost / chat"
              value="$0.24"
              caption="Starting $0.24 · optimized $0.06"
            />
          </>
        ) : (
          <>
            <MetricCard
              label={`${typeLabel} cost`}
              value={formatKpiMoney(typeTotals.cost)}
              caption={`${costShareText} of total cost`}
            />
            <MetricCard
              label={`${typeLabel} tokens`}
              value={formatBillions1(typeTotals.tokens)}
              caption={`${tokenShareText} of all tokens`}
            />
            <MetricCard
              label="Requests"
              value={formatRequests(typeTotals.requests)}
              caption="all models"
            />
            <MetricCard
              label="Cost / chat"
              value={`$${(CHAT_COST * typeShare).toFixed(2)}`}
              caption={`${typeLabel.toLowerCase()} only`}
            />
          </>
        )}
      </MetricGrid>
      <ReportPanel title={chartTitle}>
        <StackedBarChart
          categories={CATEGORIES}
          series={chartSeries}
          totals={chartTotals}
          yMin={0}
          yMax={axis.yMax}
          yInterval={axis.yInterval}
          height={290}
          formatLabel={tokenType === 'all' ? undefined : formatBarLabel}
          ariaLabel={`${chartTitle}, August 1 through August 11`}
        />
      </ReportPanel>
      <ReportPanel title={tokenType === 'all' ? 'By model' : `By model · ${typeLabel}`}>
        <ReportTable
          aria-label="Cost by model"
          $cols={tableCols}
          header={
            <HeaderRow>
              {columns.map(({ key, label, wide }) => {
                const sorted = activeSortKey === key;
                const nextDir = sorted && sortDir === 'desc' ? 'ascending' : 'descending';
                return (
                  <SortableHeaderCell
                    key={key}
                    $wide={wide}
                    active={sorted}
                    aria-sort={sorted ? (sortDir === 'desc' ? 'descending' : 'ascending') : 'none'}
                    onClick={() => handleSort(key)}
                    actions={
                      sorted ? (
                        <IconButton
                          size="xs"
                          variant="tonal"
                          label={`Sort ${label} ${nextDir}`}
                          icon={sortDir === 'asc' ? <ArrowUp /> : <ArrowDown />}
                          onClick={(event) => {
                            event.stopPropagation();
                            handleSort(key);
                          }}
                        />
                      ) : undefined
                    }
                  >
                    {label}
                  </SortableHeaderCell>
                );
              })}
            </HeaderRow>
          }
        >
          {rows.map((row) => (
            <DataRow key={row.id} selectable={false}>
              <CompactDataCell>
                <CellBadge color={modelBadgeColor(row.model)} tone="subtle" dot={false}>
                  {row.model}
                </CellBadge>
              </CompactDataCell>
              <WideDataCell>
                <ValueBadge>{row.provider}</ValueBadge>
              </WideDataCell>
              {tokenType === 'all' ? (
                <>
                  <CompactDataCell>
                    <ValueBadge>{row.inputTokens}</ValueBadge>
                  </CompactDataCell>
                  <CompactDataCell>
                    <ValueBadge>{formatBillions(row.split.tokens.cach)}</ValueBadge>
                  </CompactDataCell>
                  <CompactDataCell>
                    <ValueBadge>{row.outputTokens}</ValueBadge>
                  </CompactDataCell>
                  <CompactDataCell>
                    <ValueBadge>{row.requests}</ValueBadge>
                  </CompactDataCell>
                  <CompactDataCell>
                    <ValueBadge>{row.cost}</ValueBadge>
                  </CompactDataCell>
                  <CompactDataCell>
                    <ValueBadge>{row.perMillion}</ValueBadge>
                  </CompactDataCell>
                </>
              ) : (
                <>
                  <CompactDataCell>
                    <ValueBadge>{formatBillions(row.split.tokens[tokenType])}</ValueBadge>
                  </CompactDataCell>
                  <CompactDataCell>
                    <ValueBadge>{row.requests}</ValueBadge>
                  </CompactDataCell>
                  <CompactDataCell>
                    <ValueBadge>{formatTableMoney(row.split.cost[tokenType])}</ValueBadge>
                  </CompactDataCell>
                  <CompactDataCell>
                    <ValueBadge>
                      {formatPerMillion(row.split.cost[tokenType], row.split.tokens[tokenType])}
                    </ValueBadge>
                  </CompactDataCell>
                </>
              )}
            </DataRow>
          ))}
          <TotalDataRow>
            <CompactDataCell>
              <TotalLabel>Total</TotalLabel>
            </CompactDataCell>
            <CompactDataCell />
            {tokenType === 'all' ? (
              <>
                <CompactDataCell>
                  <ValueBadge>{TOTAL.inputTokens}</ValueBadge>
                </CompactDataCell>
                <CompactDataCell>
                  <ValueBadge>{TOTAL.cachedTokens}</ValueBadge>
                </CompactDataCell>
                <CompactDataCell>
                  <ValueBadge>{TOTAL.outputTokens}</ValueBadge>
                </CompactDataCell>
                <CompactDataCell>
                  <ValueBadge>{TOTAL.requests}</ValueBadge>
                </CompactDataCell>
                <CompactDataCell>
                  <ValueBadge>{TOTAL.cost}</ValueBadge>
                </CompactDataCell>
                <CompactDataCell>
                  <ValueBadge>{TOTAL.perMillion}</ValueBadge>
                </CompactDataCell>
              </>
            ) : (
              <>
                <CompactDataCell>
                  <ValueBadge>{formatBillions(typeTotals.tokens)}</ValueBadge>
                </CompactDataCell>
                <CompactDataCell>
                  <ValueBadge>{formatRequests(typeTotals.requests)}</ValueBadge>
                </CompactDataCell>
                <CompactDataCell>
                  <ValueBadge>{formatTableMoney(typeTotals.cost)}</ValueBadge>
                </CompactDataCell>
                <CompactDataCell>
                  <ValueBadge>{formatPerMillion(typeTotals.cost, typeTotals.tokens)}</ValueBadge>
                </CompactDataCell>
              </>
            )}
          </TotalDataRow>
        </ReportTable>
      </ReportPanel>
    </>
  );
}
