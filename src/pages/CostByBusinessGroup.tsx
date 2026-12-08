import { useMemo, useState } from 'react';
import {
  Button,
  Card,
  DataRow,
  DateInput,
  HeaderCell,
  HeaderRow,
  IconButton,
  ProgressBar,
  type DateRangeValue,
} from '@cake-admin/cakeand';
import { ChevronDown, ChevronRight, TriangleAlert } from 'lucide-react';
import styled from 'styled-components';
import { StackedBarChart, type StackedBarSeries } from '../charts/StackedBarChart';
import {
  BUSINESS_TEAMS,
  BUSINESS_UNIT_ORDER,
  BUSINESS_UNIT_QUOTA,
  CHART_GROUPS,
  DAILY_CATEGORIES,
  DAILY_COST_THOUSANDS,
  FLEET_MEASURE,
  GROUP_BY_OPTIONS,
  SPIKE_DAY_INDEXES,
  businessUnitSwatch,
  chartSliceSwatch,
  measureOf,
  type BusinessTeam,
  type GroupBy,
  type GroupMeasure,
} from '../data/businessGroups';
import {
  formatBarLabel,
  formatBillions1,
  formatKpiMoney,
  formatPerMillion,
  formatQuotaMoney,
  formatRequests,
  formatSignedPercent,
  formatTableMoney,
  niceChartAxis,
  periodDelta,
  TOKEN_TYPE_OPTIONS,
  tokenTypeLabel,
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
  ReportFilterDropdown,
  ReportHeader,
  ReportPanel,
  ReportTable,
  TotalDataRow,
  ValueBadge,
  WideDataCell,
  reportCol,
} from './ReportPage';

const ALL = 'all';

const GRAIN_OPTIONS = [
  { value: ALL, label: 'All' },
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
];

const STATIC_ALL = [{ value: ALL, label: 'All' }];

const NAMED_TEAMS = new Set(
  CHART_GROUPS.team.names.filter((name) => name !== 'Other teams' && name !== 'Unattributed'),
);
const NAMED_CENTERS = new Set(
  CHART_GROUPS.cc.names.filter((name) => name !== 'Other cost centers' && name !== 'Unassigned'),
);

const FIRST_LABEL: Record<GroupBy, string> = {
  bu: 'Business unit',
  team: 'Team',
  cc: 'Cost center',
};

const TABLE_TITLE: Record<GroupBy, string> = {
  bu: 'By business unit',
  team: 'By team',
  cc: 'By cost center',
};

const GROUP_NOUN: Record<GroupBy, string> = {
  bu: 'business unit',
  team: 'team',
  cc: 'cost center',
};

const CaptionStack = styled.span`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-100);
`;

const DeltaText = styled.span<{ $up: boolean }>`
  color: ${({ $up }) =>
    $up ? 'var(--color-error-error)' : 'var(--color-success-success)'};
  font-weight: var(--font-weight-medium);
  white-space: nowrap;
`;

const Identity = styled.div<{ $indent?: boolean }>`
  display: flex;
  align-items: flex-start;
  gap: var(--space-150);
  min-width: 0;
  padding-inline-start: ${({ $indent }) => ($indent ? 'var(--space-500)' : '0')};
`;

const Slot = styled.span`
  display: inline-flex;
  flex: 0 0 var(--space-500);
  width: var(--space-500);
  height: var(--space-500);
`;

const Dot = styled.span<{ $color: string }>`
  flex: 0 0 var(--space-150);
  width: var(--space-150);
  height: var(--space-150);
  margin-top: var(--space-100);
  border-radius: var(--radius-1000);
  background: ${({ $color }) => $color};
`;

const IdentityText = styled.span`
  display: flex;
  flex-direction: column;
  gap: var(--space-050);
  min-width: 0;
`;

const IdentityName = styled.span<{ $bold?: boolean }>`
  color: var(--color-text-icon-primary);
  font-size: var(--type-size-body);
  font-weight: ${({ $bold }) =>
    $bold ? 'var(--font-weight-bold)' : 'var(--font-weight-medium)'};
  line-height: 1.35;
`;

const IdentitySub = styled.span`
  color: var(--color-text-icon-secondary);
  font-size: var(--type-size-caption);
  font-weight: var(--font-weight-regular);
  line-height: 1.35;
`;

const Money = styled.span<{ $bold?: boolean }>`
  font-weight: ${({ $bold }) =>
    $bold ? 'var(--font-weight-bold)' : 'var(--font-weight-medium)'};
`;

const ShareMeter = styled.div`
  flex: 1 1 auto;
  min-width: var(--space-800);
  max-width: calc(var(--space-1000) * 2);
`;

const QuotaStack = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-100);
  width: max-content;
  max-width: 100%;
`;

/** Keeps the bar wide enough for the amount to sit on one line under it. */
const QuotaMeter = styled.div`
  width: calc(var(--space-1000) * 2 + var(--space-800));
  max-width: 100%;

  & > * {
    width: 100%;
  }
`;

const QuotaAmount = styled.span`
  color: var(--color-text-icon-secondary);
  font-size: var(--type-size-caption);
  font-weight: var(--font-weight-medium);
  line-height: 1.35;
  white-space: nowrap;
`;

/** Thin callout. The daily chart owns the row above it. */
const HighlightCard = styled(Card)`
  display: flex;
  flex-direction: row;
  width: 100%;
  min-width: 0;
  background-color: var(--color-surfaces-container);
  background-image: linear-gradient(
    var(--color-warning-warn-overlay),
    var(--color-warning-warn-overlay)
  );
  container-type: inline-size;
  container-name: attribution-highlight;
`;

const HighlightAccent = styled.span`
  flex: 0 0 var(--stroke-400);
  background: var(--color-warning-warn);
`;

const HighlightIcon = styled.span`
  display: inline-flex;
  flex: 0 0 auto;
  align-self: center;
  color: var(--color-warning-warn);

  svg {
    width: var(--space-300);
    height: var(--space-300);
  }
`;

const HighlightLabel = styled.h2`
  margin: 0;
  color: var(--color-text-icon-primary);
  font-size: var(--type-size-caption);
  font-weight: var(--font-weight-bold);
  line-height: 1.35;
  white-space: nowrap;
`;

const HighlightFigure = styled.div`
  display: flex;
  align-items: baseline;
  gap: var(--space-150);
  min-width: 0;
`;

const HighlightValue = styled.p`
  margin: 0;
  color: var(--color-text-icon-primary);
  font-size: var(--type-size-subtitle);
  font-weight: var(--font-weight-bold);
  line-height: 1.2;
  white-space: nowrap;
`;

const HighlightNote = styled.p`
  margin: 0;
  color: var(--color-text-icon-secondary);
  font-size: var(--type-size-caption);
  font-weight: var(--font-weight-regular);
  line-height: 1.35;
  white-space: nowrap;
`;

const FactValue = styled.dd`
  margin: 0;
  color: var(--color-text-icon-primary);
  font-size: var(--type-size-body);
  font-weight: var(--font-weight-bold);
  line-height: 1.35;
  white-space: nowrap;
`;

const FactLabel = styled.dt`
  margin: 0;
  color: var(--color-text-icon-secondary);
  font-size: var(--type-size-caption);
  font-weight: var(--font-weight-regular);
  line-height: 1.35;
  white-space: nowrap;
`;

const Fact = styled.div`
  display: flex;
  flex-direction: column-reverse;
  align-items: flex-start;
  gap: var(--space-025);
  min-width: 0;
`;

const FactList = styled.dl`
  grid-column: 1 / -1;
  grid-row: 2;
  display: grid;
  grid-template-columns: repeat(3, max-content);
  justify-content: start;
  align-items: start;
  /* Line the figures up with "Attribution health", past the icon. */
  padding-inline-start: calc(var(--space-300) + var(--space-200));
  margin: 0;
  min-width: 0;
  column-gap: var(--space-800);
`;

const HighlightAction = styled.div`
  grid-column: 2;
  grid-row: 1;
  align-self: center;
`;

const HighlightLead = styled.div`
  grid-column: 1;
  grid-row: 1;
  display: flex;
  align-items: baseline;
  gap: var(--space-200);
  min-width: 0;
`;

const HighlightBody = styled.div`
  display: grid;
  flex: 1 1 auto;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-rows: auto auto;
  align-items: center;
  column-gap: var(--space-400);
  row-gap: var(--space-250);
  min-width: 0;
  padding: var(--space-300) var(--space-400);

  @container attribution-highlight (max-width: 640px) {
    grid-template-columns: minmax(0, 1fr);

    ${HighlightLead} {
      flex-wrap: wrap;
      row-gap: var(--space-050);
    }

    ${FactList} {
      grid-row: 2;
      grid-template-columns: minmax(0, 1fr);
      justify-content: start;
      row-gap: var(--space-200);
    }

    ${HighlightAction} {
      grid-column: 1;
      grid-row: 3;
      justify-self: start;
    }
  }
`;

const UnattributedRow = styled(DataRow)`
  && {
    background: var(--color-warning-warn-overlay);
  }
`;

function withAll(values: string[]) {
  return [{ value: ALL, label: 'All' }, ...values.map((value) => ({ value, label: value }))];
}

function DeltaLabel({ delta }: { delta: number }) {
  const up = delta >= 0;
  return (
    <DeltaText $up={up}>
      {up ? '▲' : '▼'} {formatSignedPercent(delta)}
    </DeltaText>
  );
}

function quotaStatus(used: number, quota: number): 'Over quota' | 'Near limit' | 'On track' {
  const ratio = quota <= 0 ? 0 : used / quota;
  if (ratio > 1) return 'Over quota';
  if (ratio >= 0.85) return 'Near limit';
  return 'On track';
}

function QuotaCell({ used, quota }: { used: number; quota: number }) {
  const status = quotaStatus(used, quota);
  const progress = status === 'Over quota' ? 'error' : status === 'Near limit' ? 'warn' : 'success';
  const badge = status === 'Over quota' ? 'destructive' : status === 'Near limit' ? 'orange' : 'green';
  return (
    <WideDataCell>
      <QuotaStack>
        <QuotaMeter data-track-width="">
          <ProgressBar
            value={(used / quota) * 100}
            max={100}
            width="thin"
            color={progress}
            label={null}
            showHelper={false}
            showValue={false}
            aria-label={`${status}, ${formatQuotaMoney(used)} of ${formatQuotaMoney(quota)} monthly quota`}
          />
        </QuotaMeter>
        <QuotaAmount>
          {formatQuotaMoney(used)} / {formatQuotaMoney(quota)}
        </QuotaAmount>
        <CellBadge color={badge} tone="subtle" dot={false}>
          {status}
        </CellBadge>
      </QuotaStack>
    </WideDataCell>
  );
}

interface CostRow {
  key: string;
  name: string;
  sub: string;
  color: string;
  measure: GroupMeasure;
  boldCost: boolean;
  indent: boolean;
  unattributed: boolean;
  expandable: boolean;
  expanded: boolean;
  businessUnit?: string;
  /** `blank` keeps the quota column with an empty cell. `dash` is unattributed. */
  quota: 'blank' | 'dash' | number;
  anchor?: boolean;
}

function sliceVisible(name: string, groupBy: GroupBy, teams: readonly BusinessTeam[]): boolean {
  if (name === 'Other teams') {
    return teams.some((team) => !team.unattributed && !NAMED_TEAMS.has(team.name));
  }
  if (name === 'Other cost centers') {
    return teams.some((team) => !team.unattributed && !NAMED_CENTERS.has(team.costCenter));
  }
  if (name === 'Unattributed' || name === 'Unassigned') {
    return teams.some((team) => team.unattributed);
  }
  if (groupBy === 'bu') return teams.some((team) => team.businessUnit === name);
  if (groupBy === 'team') return teams.some((team) => team.name === name);
  return teams.some((team) => team.costCenter === name);
}

function buildRows(
  groupBy: GroupBy,
  teams: readonly BusinessTeam[],
  open: Record<string, boolean>,
  tokenType: TokenTypeId,
): CostRow[] {
  const byCost = (left: BusinessTeam, right: BusinessTeam) =>
    right.split.cost[tokenType] - left.split.cost[tokenType];
  if (groupBy === 'bu') {
    const rows: CostRow[] = [];
    for (const unit of BUSINESS_UNIT_ORDER) {
      const list = teams.filter((team) => team.businessUnit === unit);
      if (list.length === 0) continue;
      const unattributed = unit === 'Unattributed';
      const expandable = !unattributed && list.length > 1;
      const expanded = Boolean(open[unit]);
      const quota = BUSINESS_UNIT_QUOTA[unit];
      rows.push({
        key: unit,
        name: unit,
        sub: unattributed
          ? 'No valid owner'
          : `${list.length} ${list.length === 1 ? 'team' : 'teams'}`,
        color: businessUnitSwatch(unit).color,
        measure: measureOf(list),
        boldCost: true,
        indent: false,
        unattributed,
        expandable,
        expanded,
        businessUnit: unit,
        quota: quota ?? 'dash',
        anchor: unattributed,
      });
      if (expandable && expanded) {
        const children = [...list].sort(byCost);
        for (const team of children) {
          rows.push({
            key: `${unit}-${team.id}`,
            name: team.name,
            sub: `${team.costCenter} · ${team.costCenterName}`,
            color: businessUnitSwatch(unit).color,
            measure: measureOf([team]),
            boldCost: false,
            indent: true,
            unattributed: false,
            expandable: false,
            expanded: false,
            quota: 'blank',
          });
        }
      }
    }
    return rows;
  }

  const ordered = [
    ...teams.filter((team) => !team.unattributed).sort(byCost),
    ...teams.filter((team) => team.unattributed),
  ];
  return ordered.map((team) => ({
    key: team.id,
    name: groupBy === 'team' ? team.name : team.costCenter,
    sub: team.unattributed
      ? groupBy === 'team'
        ? 'No valid owner'
        : 'No cost center'
      : groupBy === 'team'
        ? `${team.businessUnit} · ${team.costCenter}`
        : `${team.costCenterName} · ${team.businessUnit}`,
    color: team.color,
    measure: measureOf([team]),
    boldCost: true,
    indent: false,
    unattributed: team.unattributed,
    expandable: false,
    expanded: false,
    quota: 'blank',
    anchor: team.unattributed,
  }));
}

export function CostByBusinessGroup() {
  const [groupBy, setGroupBy] = useState<GroupBy>('bu');
  const [tokenType, setTokenType] = useState<TokenTypeId>('all');
  const [range, setRange] = useState<DateRangeValue>({ start: '', end: '' });
  const [grain, setGrain] = useState(ALL);
  const [businessUnit, setBusinessUnit] = useState(ALL);
  const [team, setTeam] = useState(ALL);
  const [costCenter, setCostCenter] = useState(ALL);
  const [open, setOpen] = useState<Record<string, boolean>>({
    'Customer Service': true,
    Engineering: true,
  });

  const unitOptions = useMemo(
    () => withAll(BUSINESS_UNIT_ORDER.filter((unit) => BUSINESS_TEAMS.some((team) => team.businessUnit === unit))),
    [],
  );
  const teamOptions = useMemo(() => withAll(BUSINESS_TEAMS.map((team) => team.name)), []);
  const centerOptions = useMemo(
    () => withAll([...new Set(BUSINESS_TEAMS.map((team) => team.costCenter))]),
    [],
  );

  const filtered = useMemo(
    () =>
      BUSINESS_TEAMS.filter(
        (entry) =>
          (businessUnit === ALL || entry.businessUnit === businessUnit) &&
          (team === ALL || entry.name === team) &&
          (costCenter === ALL || entry.costCenter === costCenter),
      ),
    [businessUnit, costCenter, team],
  );

  const total = useMemo(() => measureOf(filtered), [filtered]);
  const unattributed = useMemo(
    () => measureOf(filtered.filter((entry) => entry.unattributed)),
    [filtered],
  );
  const rows = useMemo(
    () => buildRows(groupBy, filtered, open, tokenType),
    [filtered, groupBy, open, tokenType],
  );

  const typeLabel = tokenTypeLabel(tokenType);
  const typeMeasure = total.byType[tokenType];
  const costShare = total.costAll === 0 ? 0 : typeMeasure.cost / total.costAll;
  const tokenShare =
    total.byType.all.tokens === 0 ? 0 : typeMeasure.tokens / total.byType.all.tokens;
  const unattributedCost = unattributed.byType[tokenType].cost;
  const unattributedShare = typeMeasure.cost === 0 ? 0 : unattributedCost / typeMeasure.cost;
  const coverage = typeMeasure.cost === 0 ? 0 : 1 - unattributedShare;
  const costDelta = periodDelta(typeMeasure.cost, typeMeasure.prior);
  const costNoun = tokenType === 'all' ? 'total cost' : `${typeLabel.toLowerCase()} cost`;

  const chartScale = FLEET_MEASURE.costAll === 0 ? 0 : typeMeasure.cost / FLEET_MEASURE.costAll;
  const chart = useMemo(() => {
    const mix = CHART_GROUPS[groupBy];
    const kept = mix.names
      .map((name, index) => ({
        name,
        share: 0,
        normal: mix.normal[index] ?? 0,
        spike: mix.spike[index] ?? 0,
      }))
      .filter((slice) => sliceVisible(slice.name, groupBy, filtered));
    const normalSum = kept.reduce((sum, slice) => sum + slice.normal, 0) || 1;
    const spikeSum = kept.reduce((sum, slice) => sum + slice.spike, 0) || 1;
    const series: StackedBarSeries[] =
      kept.length === 0
        ? [
            {
              name: 'No matching groups',
              ...chartSliceSwatch('Unattributed'),
              data: DAILY_COST_THOUSANDS.map(() => 0),
            },
          ]
        : kept.map((slice) => {
            const swatch = chartSliceSwatch(slice.name);
            return {
              name: slice.name,
              color: swatch.color,
              emphasisColor: swatch.emphasisColor,
              data: DAILY_COST_THOUSANDS.map((day, index) => {
                const share = SPIKE_DAY_INDEXES.has(index)
                  ? slice.spike / spikeSum
                  : slice.normal / normalSum;
                return day * chartScale * share;
              }),
            };
          });
    const peak = Math.max(
      0,
      ...DAILY_COST_THOUSANDS.map((day) => day * chartScale),
    );
    return { series, ...niceChartAxis(peak) };
  }, [chartScale, filtered, groupBy]);

  const showQuota = groupBy === 'bu';
  const metricHeaders =
    tokenType === 'all'
      ? ['Input tokens', 'Cached tokens', 'Output tokens', 'Requests', 'Cost']
      : [`${typeLabel} tokens`, 'Requests', `${typeLabel} cost`];
  const summaryHeaders = ['Cost per 1M tokens', 'vs previous period', 'Share of cost'];
  const headers = [FIRST_LABEL[groupBy], ...summaryHeaders];
  if (showQuota) headers.push('Monthly quota used');
  headers.push(...metricHeaders);

  const cols = [
    reportCol.widePlus,
    reportCol.metric,
    reportCol.metric,
    reportCol.metric,
    ...(showQuota ? [reportCol.widePlus] : []),
    ...metricHeaders.map(() => reportCol.metric),
  ].join(' ');

  function toggleUnit(unit: string) {
    setOpen((current) => ({ ...current, [unit]: !current[unit] }));
  }

  function reviewUnattributed() {
    document.getElementById('unattributed-cost-row')?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
  }

  const chartTitle = `Daily ${
    tokenType === 'all' ? 'cost' : `${typeLabel.toLowerCase()} cost`
  } by ${GROUP_NOUN[groupBy]} ($ thousands)`;

  return (
    <>
      <ReportHeader
        title="Cost by business group"
        description="Tokens and cost for each team, business unit or cost center."
        filtersPlacement="below"
        appliedFilters={filterSettings(
          choiceSetting(
            'group-by',
            'Group by',
            groupBy,
            () => setGroupBy('bu'),
            GROUP_BY_OPTIONS,
            'bu',
          ),
          choiceSetting(
            'token-type',
            'Token type',
            tokenType,
            () => setTokenType('all'),
            TOKEN_TYPE_OPTIONS,
          ),
          dateRangeSetting(range, () => setRange({ start: '', end: '' })),
          choiceSetting('grain', 'Grain', grain, () => setGrain(ALL), GRAIN_OPTIONS),
          choiceSetting('business-unit', 'Business unit', businessUnit, () => setBusinessUnit(ALL), unitOptions),
          choiceSetting('team', 'Team', team, () => setTeam(ALL), teamOptions),
          choiceSetting('cost-center', 'Cost center', costCenter, () => setCostCenter(ALL), centerOptions),
        )}
        filters={
          <>
            <ReportFilterDropdown
              label="Group by"
              options={GROUP_BY_OPTIONS}
              value={groupBy}
              onValueChange={(value) => setGroupBy(value as GroupBy)}
            />
            <ReportFilterDropdown
              label="Token type"
              options={TOKEN_TYPE_OPTIONS}
              value={tokenType}
              onValueChange={(value) => setTokenType(value as TokenTypeId)}
            />
            <DateInput
              mode="range"
              label="Date range"
              showHelper={false}
              rangeValue={range}
              onRangeValueChange={setRange}
            />
            <ReportFilterDropdown
              label="Grain"
              options={GRAIN_OPTIONS}
              value={grain}
              onValueChange={setGrain}
            />
            <ReportFilterDropdown
              label="Business unit"
              options={unitOptions}
              value={businessUnit}
              onValueChange={setBusinessUnit}
            />
            <ReportFilterDropdown
              label="Team"
              options={teamOptions}
              value={team}
              onValueChange={setTeam}
            />
            <ReportFilterDropdown
              label="Cost center"
              options={centerOptions}
              value={costCenter}
              onValueChange={setCostCenter}
            />
            <ReportFilterDropdown label="Provider" options={STATIC_ALL} value={ALL} onValueChange={() => undefined} />
            <ReportFilterDropdown label="Model" options={STATIC_ALL} value={ALL} onValueChange={() => undefined} />
          </>
        }
      />
      <MetricGrid>
        <MetricCard
          label={tokenType === 'all' ? 'Total cost' : `${typeLabel} cost`}
          value={formatKpiMoney(typeMeasure.cost)}
          caption={
            <CaptionStack>
              <span>
                <DeltaLabel delta={costDelta} /> vs previous period
              </span>
              {tokenType === 'all' ? null : (
                <span>{(costShare * 100).toFixed(0)}% of total cost</span>
              )}
            </CaptionStack>
          }
        />
        <MetricCard
          label="Attribution coverage"
          value={`${(coverage * 100).toFixed(1)}%`}
          caption={
            <CaptionStack>
              <span>{formatTableMoney(unattributed.byType[tokenType].cost)} unattributed</span>
              <ShareMeter>
                <ProgressBar
                  value={coverage * 100}
                  max={100}
                  width="thin"
                  color="primary"
                  label={null}
                  showHelper={false}
                  showValue={false}
                  aria-label="Attribution coverage"
                />
              </ShareMeter>
            </CaptionStack>
          }
        />
        <MetricCard
          label={tokenType === 'all' ? 'Total tokens' : `${typeLabel} tokens`}
          value={formatBillions1(typeMeasure.tokens)}
          caption={
            tokenType === 'all'
              ? '3:1 input/output mix'
              : `${(tokenShare * 100).toFixed(1)}% of all tokens`
          }
        />
        <MetricCard
          label="Requests"
          value={formatRequests(total.requests)}
          caption="all models"
        />
      </MetricGrid>
      <ReportPanel
        title={chartTitle}
        note="Aug 9-10 spike: Engineering (coding agent batch) - illustrative"
      >
        <StackedBarChart
          categories={DAILY_CATEGORIES}
          series={chart.series}
          yMin={0}
          yMax={chart.yMax}
          yInterval={chart.yInterval}
          height={290}
          formatLabel={formatBarLabel}
          ariaLabel={`${chartTitle}, August 1 through August 11`}
        />
      </ReportPanel>
      <HighlightCard role="region" aria-labelledby="attribution-health-title">
        <HighlightAccent aria-hidden />
        <HighlightBody>
          <HighlightLead>
            <HighlightIcon aria-hidden>
              <TriangleAlert />
            </HighlightIcon>
            <HighlightLabel id="attribution-health-title">Attribution health</HighlightLabel>
            <HighlightFigure>
              <HighlightValue>{formatTableMoney(unattributedCost)}</HighlightValue>
              <HighlightNote>
                {(unattributedShare * 100).toFixed(1)}% of {costNoun} has no valid owner
              </HighlightNote>
            </HighlightFigure>
          </HighlightLead>
          <FactList>
            <Fact>
              <FactLabel>No owner tag on the record</FactLabel>
              <FactValue>62%</FactValue>
            </Fact>
            <Fact>
              <FactLabel>Tag not in platform tag set</FactLabel>
              <FactValue>38%</FactValue>
            </Fact>
            <Fact>
              <FactLabel>Largest unattributed source</FactLabel>
              <FactValue>AWS Bedrock</FactValue>
            </Fact>
          </FactList>
          <HighlightAction>
            <Button type="button" size="sm" variant="outline" intent="secondary" onClick={reviewUnattributed}>
              Review unattributed records
            </Button>
          </HighlightAction>
        </HighlightBody>
      </HighlightCard>
      <ReportPanel
        title={
          tokenType === 'all' ? TABLE_TITLE[groupBy] : `${TABLE_TITLE[groupBy]} · ${typeLabel}`
        }
      >
        <ReportTable
          aria-label="Cost by business group"
          scroll
          $cols={cols}
          header={
            <HeaderRow>
              {headers.map((label) => (
                <HeaderCell key={label}>{label}</HeaderCell>
              ))}
            </HeaderRow>
          }
        >
          {rows.map((row, index) => {
            const stripe = index % 2 === 0 ? 'default' : 'inverse';
            const Row = row.unattributed && !row.indent ? UnattributedRow : DataRow;
            const slice = row.measure.byType[tokenType];
            const share =
              typeMeasure.cost === 0 ? 0 : (slice.cost / typeMeasure.cost) * 100;
            return (
              <Row
                key={row.key}
                selectable={false}
                stripe={row.unattributed ? 'default' : stripe}
                interactive={row.expandable}
                onClick={
                  row.expandable && row.businessUnit
                    ? () => toggleUnit(row.businessUnit as string)
                    : undefined
                }
              >
                <WideDataCell>
                  <Identity $indent={row.indent}>
                    {row.expandable ? (
                      <IconButton
                        size="xs"
                        variant="tonal"
                        label={
                          row.expanded ? `Collapse ${row.name}` : `Expand ${row.name}`
                        }
                        icon={row.expanded ? <ChevronDown /> : <ChevronRight />}
                        onClick={(event) => {
                          event.stopPropagation();
                          if (row.businessUnit) toggleUnit(row.businessUnit);
                        }}
                      />
                    ) : (
                      <Slot aria-hidden />
                    )}
                    <Dot $color={row.color} aria-hidden />
                    <IdentityText id={row.anchor ? 'unattributed-cost-row' : undefined}>
                      <IdentityName $bold={row.boldCost || row.key === 'total'}>{row.name}</IdentityName>
                      <IdentitySub>{row.sub}</IdentitySub>
                    </IdentityText>
                  </Identity>
                </WideDataCell>
                <CompactDataCell>
                  <ValueBadge>{formatPerMillion(slice.cost, slice.tokens)}</ValueBadge>
                </CompactDataCell>
                <CompactDataCell>
                  <DeltaLabel delta={periodDelta(slice.cost, slice.prior)} />
                </CompactDataCell>
                <CompactDataCell>
                  <ValueBadge>{share.toFixed(1)}%</ValueBadge>
                </CompactDataCell>
                {showQuota ? (
                  row.quota === 'blank' ? (
                    <WideDataCell />
                  ) : row.quota === 'dash' ? (
                    <WideDataCell>—</WideDataCell>
                  ) : (
                    <QuotaCell used={row.measure.costAll} quota={row.quota} />
                  )
                ) : null}
                {tokenType === 'all' ? (
                  <>
                    <CompactDataCell>
                      <ValueBadge>{formatBillions1(row.measure.byType.inp.tokens)}</ValueBadge>
                    </CompactDataCell>
                    <CompactDataCell>
                      <ValueBadge>{formatBillions1(row.measure.byType.cach.tokens)}</ValueBadge>
                    </CompactDataCell>
                    <CompactDataCell>
                      <ValueBadge>{formatBillions1(row.measure.byType.out.tokens)}</ValueBadge>
                    </CompactDataCell>
                    <CompactDataCell>
                      <ValueBadge>{formatRequests(row.measure.requests)}</ValueBadge>
                    </CompactDataCell>
                    <CompactDataCell>
                      <Money $bold={row.boldCost}>
                        <ValueBadge>{formatTableMoney(slice.cost)}</ValueBadge>
                      </Money>
                    </CompactDataCell>
                  </>
                ) : (
                  <>
                    <CompactDataCell>
                      <ValueBadge>{formatBillions1(slice.tokens)}</ValueBadge>
                    </CompactDataCell>
                    <CompactDataCell>
                      <ValueBadge>{formatRequests(row.measure.requests)}</ValueBadge>
                    </CompactDataCell>
                    <CompactDataCell>
                      <Money $bold={row.boldCost}>
                        <ValueBadge>{formatTableMoney(slice.cost)}</ValueBadge>
                      </Money>
                    </CompactDataCell>
                  </>
                )}
              </Row>
            );
          })}
          <TotalDataRow>
            <WideDataCell>
              <IdentityName $bold>Total</IdentityName>
            </WideDataCell>
            <CompactDataCell>
              <ValueBadge>{formatPerMillion(typeMeasure.cost, typeMeasure.tokens)}</ValueBadge>
            </CompactDataCell>
            <CompactDataCell>
              <DeltaLabel delta={costDelta} />
            </CompactDataCell>
            <CompactDataCell>
              <ValueBadge>100.0%</ValueBadge>
            </CompactDataCell>
            {showQuota ? <WideDataCell /> : null}
            {tokenType === 'all' ? (
              <>
                <CompactDataCell>
                  <ValueBadge>{formatBillions1(total.byType.inp.tokens)}</ValueBadge>
                </CompactDataCell>
                <CompactDataCell>
                  <ValueBadge>{formatBillions1(total.byType.cach.tokens)}</ValueBadge>
                </CompactDataCell>
                <CompactDataCell>
                  <ValueBadge>{formatBillions1(total.byType.out.tokens)}</ValueBadge>
                </CompactDataCell>
                <CompactDataCell>
                  <ValueBadge>{formatRequests(total.requests)}</ValueBadge>
                </CompactDataCell>
                <CompactDataCell>
                  <ValueBadge>{formatTableMoney(typeMeasure.cost)}</ValueBadge>
                </CompactDataCell>
              </>
            ) : (
              <>
                <CompactDataCell>
                  <ValueBadge>{formatBillions1(typeMeasure.tokens)}</ValueBadge>
                </CompactDataCell>
                <CompactDataCell>
                  <ValueBadge>{formatRequests(total.requests)}</ValueBadge>
                </CompactDataCell>
                <CompactDataCell>
                  <ValueBadge>{formatTableMoney(typeMeasure.cost)}</ValueBadge>
                </CompactDataCell>
              </>
            )}
          </TotalDataRow>
        </ReportTable>
      </ReportPanel>
    </>
  );
}
