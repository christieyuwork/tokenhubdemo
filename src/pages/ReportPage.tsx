import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import {
  Badge,
  Button,
  Card,
  Chip,
  ContentSwitcher,
  DataCell,
  DataRow,
  Dropdown,
  HeaderCell,
  IconButton,
  Scrollbar,
  Table,
} from '@cake-admin/cakeand';
import { ChevronDown, Maximize2, Minimize2 } from 'lucide-react';
import styled, { createGlobalStyle, css } from 'styled-components';

export interface ReportSectionOption {
  value: string;
  label: string;
}

interface ReportPageProps {
  sections: ReportSectionOption[];
  section: string;
  onSectionChange: (value: string) => void;
  /** Accessible name for the section ContentSwitcher. */
  switcherLabel?: string;
  children?: ReactNode;
}

const PageScroll = styled(Scrollbar)`
  box-sizing: border-box;
  flex: 1 1 auto;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  min-height: 0;
  height: 100%;
  /* Keep vertical scroll; never let a wide table expand the page chrome. */
  overflow-x: hidden;
`;

/*
  Page chrome from the report template (Figma Alerts / Cost-by-* frames):
  side gutters 48 left / 36 right live on Page; switcher and content keep
  vertical pad only (24); section gap 16. Subpages must not add competing
  horizontal padding.
*/
const Page = styled.div`
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  /*
    cake& Scrollbar sizes a display:table wrapper to content.
    width:0 + min-width:100% fills the scrollport without letting
    wide filters/tables inflate the page past the frame.
  */
  width: 0;
  min-width: 100%;
  max-width: 100%;
  /* 48 — nav → content; 36 — content → scrollbar */
  padding-left: var(--space-800);
  padding-right: var(--space-650);
`;

const SwitcherRow = styled.div`
  box-sizing: border-box;
  display: flex;
  justify-content: center;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  padding: var(--space-500) 0 0;
`;

const Content = styled.div`
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: var(--space-200);
  width: 100%;
  max-width: 100%;
  min-width: 0;
  padding: var(--space-400) 0;
  /* Split-screen / sidebar: MetricGrid queries this, not the viewport. */
  container-type: inline-size;
  container-name: report-content;

  /*
    Flex items default to min-width:auto and will blow the column open when a
    table/chart has a large intrinsic min. Force every direct child to respect
    the shared content box so headers align across routes.
  */
  & > * {
    box-sizing: border-box;
    width: 100%;
    max-width: 100%;
    min-width: 0;
  }
`;

const HeaderCard = styled(Card)`
  /*
    The frame paints this card with an indigo-to-violet gradient.
    cake& Card has no gradient variant, and these stops are not tokens.
  */
  box-sizing: border-box;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  background-image: linear-gradient(8deg, rgb(21, 47, 197) 14%, rgb(160, 120, 255) 87%);
  /* Split-screen: filter stack queries the hero card width, not the viewport. */
  container-type: inline-size;
  container-name: report-header;

  label {
    color: var(--color-text-icon-on-primary);
  }
`;

const HeaderInner = styled.div`
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: var(--space-400);
  width: 100%;
  min-width: 0;
  padding: var(--space-500);
`;

/** Title and description on the left, primary action on the right. */
const TitleRow = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-400);
  width: 100%;
  min-width: 0;

  @container report-header (max-width: 720px) {
    flex-direction: column;
    align-items: stretch;
  }
`;

/**
 * Primary page action on the gradient. Light surface so the label stays
 * readable; sits on the title row instead of an empty band under the banner.
 */
const BannerActions = styled.div`
  display: flex;
  flex: 0 0 auto;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-200);
  margin-left: auto;

  && button {
    background: var(--color-surfaces-container);
    color: var(--color-text-icon-primary);
    border-color: transparent;
  }

  && button:hover {
    background: var(--color-surfaces-on-container);
    color: var(--color-text-icon-primary);
  }

  @container report-header (max-width: 720px) {
    margin-left: 0;
    justify-content: flex-start;
  }
`;

const Title = styled.h1`
  margin: 0;
  flex: 1 1 auto;
  color: var(--color-text-icon-on-primary);
  font-size: var(--type-size-page);
  font-weight: var(--font-weight-bold);
  line-height: 1.35;
  /* Full title always wins over filter width — wrap rather than ellipsize. */
  min-width: 0;
  max-width: 100%;
  overflow-wrap: anywhere;
  white-space: normal;
`;

/** Wraps the gradient banner + optional CTA row so Content gap stays outside. */
const HeaderStack = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-200);
  width: 100%;
  min-width: 0;
`;

/**
 * Row just below the gradient banner: optional leading meta on the left,
 * CTAs right-justified via HeaderActionGroup.
 */
export const HeaderActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-200);
  width: 100%;
  min-width: 0;
`;

/** Leading status / summary strip that shares the below-banner row with CTAs. */
export const HeaderMeta = styled.div`
  display: flex;
  flex: 1 1 auto;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-200);
  min-width: 0;
  color: var(--color-text-icon-secondary);
  font-size: var(--type-size-caption);
  font-weight: var(--font-weight-medium);
  line-height: 1.35;
`;

export const HeaderMetaStrong = styled.span`
  color: var(--color-text-icon-primary);
  font-weight: var(--font-weight-bold);
`;

/** Keeps below-banner CTAs clustered and pinned to the trailing edge. */
export const HeaderActionGroup = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-200);
  margin-left: auto;
  flex: 0 0 auto;
  min-width: 0;
`;

/**
 * Secondary outline CTA for the row below the gradient banner (canvas surface).
 */
export const HeaderActionButton = styled(Button).attrs({
  size: 'sm',
  intent: 'secondary',
  variant: 'outline',
})``;

/** @deprecated Prefer HeaderActionButton — same secondary outline below the banner. */
export const HeaderOutlineButton = HeaderActionButton;

const Description = styled.p`
  margin: 0;
  flex: 1 1 auto;
  min-width: 0;
  color: var(--color-text-icon-on-secondary);
  font-size: var(--type-size-body);
  font-weight: var(--font-weight-regular);
  line-height: 1.35;
  overflow-wrap: break-word;
`;

/** Title row, then the description with Filter locked to its last line. */
const Intro = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-100);
  width: 100%;
  min-width: 0;
`;

const DescriptionRow = styled.div`
  display: flex;
  align-items: last baseline;
  justify-content: space-between;
  gap: var(--space-400);
  width: 100%;
  min-width: 0;
`;

/**
 * Cap closed filter width so the hero title keeps room. Each dropdown locks to
 * its longest option (stable across selection); long selected labels ellipsize
 * inside that fixed width instead of resizing the field.
 */
const FILTER_MAX_WIDTH = `calc(var(--space-1000) * 2 + var(--space-500))`;

/**
 * Shared DateInput range width on every report header — one size app-wide.
 * Tightest token fit for two MM/DD/YY fields + em dash + calendar chrome
 * (label-field left pad + borders included).
 */
const FILTER_DATE_WIDTH = `calc(var(--space-1000) * 2 + var(--space-900))`;

/** Floor for each MM/DD/YY input so the placeholder never collapses. */
const FILTER_DATE_FIELD_MIN = `calc(var(--space-900) + var(--space-200))`;

/** 12px gutters between every adjacent filter control. */
const FILTER_GUTTER = `var(--space-200)`;

/**
 * cake& Dropdown portals the listbox to document.body — style open menus here
 * so long options wrap with tight spacing and clear dividers between items.
 */
const ReportDropdownMenuStyles = createGlobalStyle`
  /*
    Closed triggers hug the selected value (often “All”), but the open menu
    must stay readable — don’t inherit a tiny trigger width.
  */
  [role='listbox'] {
    box-sizing: border-box;
    /* Above the filter popover (z-index 20) so a choice stays clickable. */
    z-index: 40;
    width: max-content;
    min-width: max(
      var(--radix-select-trigger-width, 0px),
      calc(var(--space-1000) * 2 + var(--space-500))
    );
    max-width: min(90vw, calc(var(--space-1000) * 4));
  }

  [role='listbox'] [role='option'] {
    box-sizing: border-box;
    align-items: flex-start;
    height: auto;
    min-height: var(--space-700);
    white-space: normal;
    overflow-wrap: anywhere;
    /* Tight rhythm — dividers carry separation, not large gaps. */
    padding-block: var(--space-100);
    padding-inline: var(--space-100);
    gap: var(--space-025);
    border-radius: 0;
  }

  [role='listbox'] [role='option'] + [role='option'] {
    border-top: var(--stroke-100) solid var(--color-stroke-border);
  }

  [role='listbox'] [role='option']:first-child {
    border-top-left-radius: var(--radius-200);
    border-top-right-radius: var(--radius-200);
  }

  [role='listbox'] [role='option']:last-child {
    border-bottom-left-radius: var(--radius-200);
    border-bottom-right-radius: var(--radius-200);
  }
`;

/**
 * Full-width filter strip under the title/description inside the gradient
 * banner (Routing decisions and other dense filter sets).
 */
const FiltersBelow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  /* Row gap needs more room than the inline gutter when Date range wraps under Search. */
  column-gap: ${FILTER_GUTTER};
  row-gap: var(--space-300);
  width: 100%;
  min-width: 0;
  max-width: 100%;

  /* Search / free-text grows; dropdowns keep locked widths. */
  & > *:has(input:not([placeholder='MM/DD/YY'])) {
    flex: 1 1 calc(var(--space-1000) * 3);
    min-width: min(100%, calc(var(--space-1000) * 2));
    max-width: 100%;
  }

  & > *:has(input[placeholder='MM/DD/YY']) {
    flex: 0 1 auto;
    box-sizing: border-box;
    width: ${FILTER_DATE_WIDTH};
    min-width: min(100%, ${FILTER_DATE_WIDTH});
    max-width: 100%;
  }

  & > *:has(input[placeholder='MM/DD/YY']) > * {
    box-sizing: border-box;
    width: 100%;
    max-width: none;
    align-items: stretch;
  }

  & > *:has(input[placeholder='MM/DD/YY']) *:has(> input[placeholder='MM/DD/YY']) {
    box-sizing: border-box;
    width: 100%;
    max-width: none;
    flex: 1 1 auto;
  }

  & > *:has(input[placeholder='MM/DD/YY']) input[placeholder='MM/DD/YY'] {
    box-sizing: border-box;
    flex: 1 1 0;
    width: auto;
    min-width: ${FILTER_DATE_FIELD_MIN};
  }

  & > :not(:has(input)) {
    flex: 0 1 auto;
    min-width: 0;
    max-width: min(100%, ${FILTER_MAX_WIDTH});
  }

  & [role='combobox'] {
    box-sizing: border-box;
    align-items: center;
    justify-content: flex-start;
    width: 100%;
    height: auto;
    min-height: var(--space-700);
    min-width: 0;
    max-width: 100%;
    overflow: visible;
    text-align: left;
    white-space: normal;
  }

  & [role='combobox'] > span:first-child {
    flex: 1 1 auto;
    min-width: 0;
    max-width: 100%;
    height: auto;
    overflow: visible;
    text-overflow: unset;
    white-space: normal;
    overflow-wrap: break-word;
    text-align: left;
  }

  & [role='combobox'] > span:last-child {
    flex: 0 0 auto;
    align-self: center;
  }

  @container report-header (max-width: 720px) {
    & > *:has(input[placeholder='MM/DD/YY']) {
      flex: 1 1 100%;
      width: 100%;
      min-width: 0;
    }

    & > :not(:has(input)) {
      flex: 1 1 calc((100% - ${FILTER_GUTTER}) / 2);
      max-width: 100%;
    }
  }

  @container report-header (max-width: 480px) {
    & > * {
      flex: 1 1 100%;
      width: auto;
      min-width: 0;
      max-width: 100%;
    }
  }
`;

/**
 * Locks the closed Dropdown width to the longest option label (capped). Width
 * stays constant as the selection changes; a longer value wraps inside it.
 */
const FilterDropdownField = styled.div`
  display: inline-grid;
  grid-template-columns: minmax(0, max-content);
  justify-items: stretch;
  box-sizing: border-box;
  width: min(max-content, ${FILTER_MAX_WIDTH});
  max-width: min(100%, ${FILTER_MAX_WIDTH});
  min-width: 0;
  overflow: hidden;

  > [data-filter-sizer='true'] {
    grid-area: 1 / 1;
    box-sizing: border-box;
    visibility: hidden;
    pointer-events: none;
    white-space: nowrap;
    max-width: ${FILTER_MAX_WIDTH};
    overflow: hidden;
    /*
      Mirror cake& trigger + Select.Value chrome:
      trigger pad (space-200) + Value pad (space-100) on the start;
      Value pad + gap (space-100) + 24px chevron (space-500) + trigger pad on the end.
    */
    border: var(--stroke-100) solid transparent;
    padding-inline-start: calc(var(--space-200) + var(--space-100));
    padding-inline-end: calc(
      var(--space-100) + var(--space-100) + var(--space-500) + var(--space-200)
    );
    font-family: var(--font-family);
    font-size: var(--type-size-body);
    font-weight: var(--font-weight-regular);
    line-height: 1.35;
  }

  > :not([data-filter-sizer='true']) {
    grid-area: 1 / 1;
    width: 0;
    min-width: 100%;
    max-width: 100%;
    min-height: 0;
    overflow: hidden;
  }
`;

type ReportFilterDropdownProps = ComponentProps<typeof Dropdown>;

/**
 * Report-header Dropdown with a stable width: sized once to the longest option
 * (capped), so changing the selection never resizes the trigger.
 */
export function ReportFilterDropdown({
  options = [],
  placeholder,
  value,
  ...props
}: ReportFilterDropdownProps) {
  const sizerLabel = useMemo(() => {
    const labels = options.map((option) => option.label);
    if (placeholder) labels.push(placeholder);
    return labels.reduce(
      (longest, label) => (label.length > longest.length ? label : longest),
      'All',
    );
  }, [options, placeholder]);

  const title =
    options.find((option) => option.value === value)?.label ?? placeholder ?? undefined;

  return (
    <FilterDropdownField title={title}>
      <span data-filter-sizer="true" aria-hidden="true">
        {sizerLabel}
      </span>
      <Dropdown options={options} placeholder={placeholder} value={value} {...props} />
    </FilterDropdownField>
  );
}

export const MetricGrid = styled.div`
  box-sizing: border-box;
  display: grid;
  /*
    As many columns as fit, collapsing empty tracks so three cards fill the
    row the same way four do. No blank column at the end.
  */
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
  gap: var(--space-200);
  width: 100%;
  max-width: 100%;
  min-width: 0;

  & > * {
    min-width: 0;
    max-width: 100%;
  }
`;

const MetricInner = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-050);
  padding: var(--space-300) var(--space-400);
`;

const MetricLabel = styled.p`
  margin: 0;
  color: var(--color-text-icon-secondary);
  font-size: var(--type-size-body);
  font-weight: var(--font-weight-medium);
  line-height: 1.35;
`;

const MetricValue = styled.p`
  margin: 0;
  color: var(--color-text-icon-primary);
  font-size: var(--type-size-subtitle);
  font-weight: var(--font-weight-bold);
  line-height: 1.35;
`;

const MetricCaption = styled.p`
  margin: var(--space-100) 0 0;
  color: var(--color-text-icon-secondary);
  font-size: var(--type-size-caption);
  font-weight: var(--font-weight-medium);
  line-height: 1.35;
`;

const PanelCard = styled(Card)<{ $fullscreen?: boolean }>`
  box-sizing: border-box;
  width: 100%;
  max-width: 100%;
  min-width: 0;

  ${({ $fullscreen }) =>
    $fullscreen
      ? css`
          /* WindowFrame uses backdrop-filter, so fixed covers that frame, sidebar included. */
          position: fixed;
          inset: 0;
          z-index: 30;
          display: flex;
          flex-direction: column;
          width: auto;
          max-width: none;
          height: auto;
          margin: 0;
          border-radius: 0;
          overflow: auto;
          background: var(--color-surfaces-canvas);
        `
      : null}
`;

const SectionInner = styled.div`
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: var(--space-200);
  width: 100%;
  max-width: 100%;
  min-width: 0;
  padding: var(--space-400);

  /* Charts/tables scroll inside the panel if they still exceed the content box. */
  & > *:last-child {
    min-width: 0;
    max-width: 100%;
  }
`;

const SectionTitle = styled.h2`
  margin: 0;
  min-width: 0;
  color: var(--color-text-icon-primary);
  font-size: var(--type-size-subtitle);
  font-weight: var(--font-weight-bold);
  line-height: 1.35;
  overflow-wrap: break-word;
`;

export function ReportPage({
  sections,
  section,
  onSectionChange,
  switcherLabel = 'Report views',
  children,
}: ReportPageProps) {
  return (
    <PageScroll>
      <Page>
        <SwitcherRow>
          <ContentSwitcher
            aria-label={switcherLabel}
            size="md"
            intent="primary"
            options={sections}
            value={section}
            onValueChange={onSectionChange}
          />
        </SwitcherRow>
        {children ? <Content>{children}</Content> : null}
      </Page>
    </PageScroll>
  );
}

/** A filter the user has changed from its default. Shown as a chip under the banner. */
export interface FilterSetting {
  id: string;
  /** Chip text, including the filter name and the chosen value. */
  label: string;
  onRemove: () => void;
}

type FilterOption = { value: string; label: string };

/**
 * Chip for a dropdown whose value differs from its default (usually "all").
 * Pass `options` when the stored value is an id rather than the visible label.
 */
export function choiceSetting(
  id: string,
  name: string,
  value: string,
  onClear: () => void,
  options?: readonly FilterOption[],
  defaultValue = 'all',
): FilterSetting | null {
  if (value === defaultValue) return null;
  const picked = options?.find((option) => option.value === value)?.label ?? value;
  return { id, label: `${name}: ${picked}`, onRemove: onClear };
}

/** Chip for a non-empty search or free-text filter. */
export function textSetting(
  id: string,
  name: string,
  value: string,
  onClear: () => void,
): FilterSetting | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  return { id, label: `${name}: ${trimmed}`, onRemove: onClear };
}

/** Chip for a date range once either end is filled in. */
export function dateRangeSetting(
  range: { start: string; end: string },
  onClear: () => void,
): FilterSetting | null {
  const start = range.start.trim();
  const end = range.end.trim();
  if (!start && !end) return null;
  const shown = start && end ? `${start} – ${end}` : start || end;
  return { id: 'date-range', label: `Date range: ${shown}`, onRemove: onClear };
}

export function filterSettings(
  ...items: Array<FilterSetting | null | undefined | false>
): FilterSetting[] {
  return items.filter((item): item is FilterSetting => Boolean(item));
}

/** Plain text control on the description's last line, bottom right. */
const FilterButton = styled(Button).attrs({
  size: 'sm',
  intent: 'secondary',
  variant: 'ghost',
  underline: false,
})<{ $open: boolean }>`
  && {
    background: transparent;
    color: var(--color-text-icon-on-primary);
    border-color: transparent;
  }

  &&:hover {
    background: transparent;
    color: var(--color-text-icon-on-primary);
  }

  && svg {
    transform: ${({ $open }) => ($open ? 'rotate(180deg)' : 'none')};
  }
`;

const AppliedFilters = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-150);
  width: 100%;
  min-width: 0;
`;

/**
 * Solid primary fill. The default chip wash is a light tint and sits too close
 * to the page background.
 */
const FilterChip = styled(Chip)`
  && {
    background: var(--color-primary-primary);
    color: var(--color-text-icon-on-primary);
  }

  &&:hover {
    background: var(--color-primary-primary-hover);
    color: var(--color-text-icon-on-primary);
  }
`;

interface ReportHeaderProps {
  title: string;
  description: string;
  filters?: ReactNode;
  /**
   * Kept so existing call sites still typecheck. Filter controls expand inside
   * the gradient header.
   */
  filtersPlacement?: 'end' | 'below';
  /** Settings the user has changed. Rendered as chips under the banner. */
  appliedFilters?: FilterSetting[];
  /** Optional summary under the banner (for example a selected policy). */
  meta?: ReactNode;
  /** Primary action on the title row (e.g. Add rate). */
  actions?: ReactNode;
}

export function ReportHeader({
  title,
  description,
  filters,
  appliedFilters = [],
  meta,
  actions,
}: ReportHeaderProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);

  return (
    <HeaderStack>
      <HeaderCard>
        <ReportDropdownMenuStyles />
        <HeaderInner>
          <Intro>
            <TitleRow>
              <Title>{title}</Title>
              {actions ? <BannerActions>{actions}</BannerActions> : null}
            </TitleRow>
            <DescriptionRow>
              <Description>{description}</Description>
              {filters ? (
                <FilterButton
                  type="button"
                  $open={filtersOpen}
                  aria-expanded={filtersOpen}
                  aria-controls="report-header-filters"
                  endIcon={<ChevronDown size={16} aria-hidden />}
                  onClick={() => setFiltersOpen((open) => !open)}
                >
                  Filter
                </FilterButton>
              ) : null}
            </DescriptionRow>
          </Intro>
          {filters && filtersOpen ? (
            <FiltersBelow id="report-header-filters" role="search" aria-label={`${title} filters`}>
              {filters}
            </FiltersBelow>
          ) : null}
        </HeaderInner>
      </HeaderCard>
      {appliedFilters.length > 0 ? (
        <AppliedFilters aria-label="Applied filters">
          {appliedFilters.map((filter) => (
            <FilterChip
              key={filter.id}
              type="primary"
              size="sm"
              onRemove={filter.onRemove}
              removeLabel={`Remove ${filter.label}`}
            >
              {filter.label}
            </FilterChip>
          ))}
        </AppliedFilters>
      ) : null}
      {meta ? (
        <HeaderActions>
          <HeaderMeta>{meta}</HeaderMeta>
        </HeaderActions>
      ) : null}
    </HeaderStack>
  );
}

/** Banner-only shell for subpages that share ReportPage chrome but have no body yet. */
export function ReportPlaceholder({ title, description }: { title: string; description: string }) {
  return <ReportHeader title={title} description={description} />;
}

interface MetricCardProps {
  label: string;
  value: ReactNode;
  caption: ReactNode;
}

export function MetricCard({ label, value, caption }: MetricCardProps) {
  return (
    <Card>
      <MetricInner>
        <MetricLabel>{label}</MetricLabel>
        {typeof value === 'string' ? <MetricValue>{value}</MetricValue> : value}
        {typeof caption === 'string' ? (
          <MetricCaption>{caption}</MetricCaption>
        ) : (
          <MetricCaption as="div">{caption}</MetricCaption>
        )}
      </MetricInner>
    </Card>
  );
}

interface ReportPanelProps {
  title: string;
  note?: string;
  /** Optional trailing control in the title row (e.g. search). */
  actions?: ReactNode;
  children: ReactNode;
}

const SectionHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-300);
  min-width: 0;
  max-width: 100%;

  /* Title wraps; the tool cluster (search + full screen) keeps its place on the right. */
  & > :last-child:not(:only-child) {
    flex: 0 0 auto;
    min-width: 0;
  }
`;

const SectionIntro = styled.div`
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: var(--space-100);
  min-width: 0;
`;

const SectionNote = styled.p`
  margin: 0;
  color: var(--color-text-icon-secondary);
  font-size: var(--type-size-caption);
  font-weight: var(--font-weight-regular);
  line-height: 1.35;
`;

const SectionTools = styled.div`
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-200);
  max-width: 100%;
  min-width: 0;
`;

/** True while a data panel is expanded to the window frame. Tables read this to fit columns. */
const DataSurfaceFitContext = createContext(false);

export function ReportPanel({ title, note, actions, children }: ReportPanelProps) {
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    if (!fullscreen) return undefined;
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (document.querySelector('[role="menu"], [role="dialog"][data-state="open"]')) return;
      setFullscreen(false);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  return (
    <DataSurfaceFitContext.Provider value={fullscreen}>
      <PanelCard
        $fullscreen={fullscreen}
        data-surface={fullscreen ? 'fit' : undefined}
      >
        <SectionInner>
          <SectionHeader>
            <SectionIntro>
              <SectionTitle>{title}</SectionTitle>
              {note ? <SectionNote>{note}</SectionNote> : null}
            </SectionIntro>
            <SectionTools>
              {actions}
              <IconButton
                label={fullscreen ? `Exit full screen, ${title}` : `Full screen, ${title}`}
                icon={fullscreen ? <Minimize2 /> : <Maximize2 />}
                size="sm"
                variant="ghost"
                intent="secondary"
                aria-pressed={fullscreen}
                onClick={() => setFullscreen((open) => !open)}
              />
            </SectionTools>
          </SectionHeader>
          {children}
        </SectionInner>
      </PanelCard>
    </DataSurfaceFitContext.Provider>
  );
}

/**
 * Track hints for `$cols` on ReportTable. ReportTable measures the real
 * content and replaces these with one shared pixel width per column, so a
 * short value stays narrow and a long one grows. The hints only cover the
 * first layout, before that measurement lands.
 *
 * Same template on every row — each cake& row is its own grid, so per-row
 * `max-content` tracks would drift out of alignment.
 */
export const reportCol = {
  /** Model, Environment, Runtime, Status — short labels. */
  compact: 'max-content',
  /** Requests per minute, Price per 1M tokens, counts. */
  metric: 'max-content',
  /** Infrastructure, Provider, policy, workspace. */
  wide: 'max-content',
  /** Deployment name, endpoint, long prompt text. */
  widePlus: 'max-content',
  /** Row actions. */
  icon: 'max-content',
} as const;

function isVisuallyHidden(el: HTMLElement): boolean {
  const style = getComputedStyle(el);
  if (style.clip === 'rect(0px, 0px, 0px, 0px)' || style.clipPath === 'inset(50%)') return true;
  return style.position === 'absolute' && style.width === '1px' && style.height === '1px';
}

/** Off-screen copy of a cell with visually hidden accessible names removed. */
function cloneCell(cell: HTMLElement): { host: HTMLElement; clone: HTMLElement } {
  const host = document.createElement('div');
  host.style.cssText =
    'position:fixed;left:-10000px;top:0;visibility:hidden;width:max-content;pointer-events:none;';
  const clone = cell.cloneNode(true) as HTMLElement;
  const liveNodes = [...cell.querySelectorAll<HTMLElement>('*')];
  host.appendChild(clone);
  document.body.appendChild(host);
  const cloneNodes = [...clone.querySelectorAll<HTMLElement>('*')];
  liveNodes.forEach((node, index) => {
    if (isVisuallyHidden(node)) cloneNodes[index]?.remove();
  });
  return { host, clone };
}

/**
 * Border-box width of a cell's content on one line, including its padding.
 * Measured off-screen so the current column width cannot clamp it.
 * Visually hidden accessible names are dropped so an icon button stays icon-sized.
 */
function naturalCellWidth(cell: HTMLElement, singleLine = false): number {
  const { host, clone } = cloneCell(cell);
  const style = getComputedStyle(cell);
  clone.style.boxSizing = 'border-box';
  clone.style.display = style.display;
  clone.style.gap = style.gap;
  clone.style.paddingLeft = style.paddingLeft;
  clone.style.paddingRight = style.paddingRight;
  clone.style.font = style.font;
  clone.style.letterSpacing = style.letterSpacing;
  clone.style.width = 'max-content';
  clone.style.minWidth = '0';
  clone.style.maxWidth = 'none';
  clone.style.whiteSpace = 'nowrap';
  if (singleLine) {
    clone.querySelectorAll<HTMLElement>('*').forEach((node) => {
      if (node.hasAttribute('data-track-width')) return;
      node.style.whiteSpace = 'nowrap';
      node.style.maxWidth = 'none';
      node.style.overflow = 'visible';
      node.style.textOverflow = 'clip';
    });
  }
  const width = Math.ceil(clone.getBoundingClientRect().width);
  host.remove();
  return width;
}

/**
 * Narrowest border-box that still keeps every word and badge on one line.
 * Hyphenated tokens (Open-70B, Provider-hosted) stay intact. Spaces may wrap.
 */
function tokenFloorWidth(cell: HTMLElement): number {
  const { host, clone } = cloneCell(cell);
  const texts: Text[] = [];
  const walker = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  texts.forEach((node) => {
    node.textContent = (node.textContent ?? '').replace(/-/g, '\u2011');
  });
  const style = getComputedStyle(cell);
  clone.style.boxSizing = 'border-box';
  clone.style.display = 'flex';
  clone.style.flexWrap = 'wrap';
  clone.style.alignItems = 'flex-start';
  clone.style.gap = style.gap;
  clone.style.paddingLeft = style.paddingLeft;
  clone.style.paddingRight = style.paddingRight;
  clone.style.font = style.font;
  clone.style.letterSpacing = style.letterSpacing;
  clone.style.width = 'min-content';
  clone.style.minWidth = '0';
  clone.style.maxWidth = 'none';
  clone.style.height = 'auto';
  clone.style.overflow = 'visible';
  clone.style.whiteSpace = 'normal';
  clone.style.wordBreak = 'normal';
  clone.style.overflowWrap = 'normal';
  clone.querySelectorAll<HTMLElement>('*').forEach((node) => {
    /* A marked track keeps its own width so a quota bar is not crushed to one word. */
    if (node.hasAttribute('data-track-width')) return;
    node.style.whiteSpace = 'normal';
    node.style.wordBreak = 'normal';
    node.style.overflowWrap = 'normal';
    node.style.width = 'auto';
    node.style.maxWidth = 'none';
    node.style.minWidth = 'min-content';
    node.style.height = 'auto';
    node.style.overflow = 'visible';
    node.style.flex = '0 1 auto';
  });
  let width = Math.ceil(clone.getBoundingClientRect().width);
  if (cell.getAttribute('role') === 'columnheader') {
    const label = clone.querySelector('span');
    const buttons = [...clone.querySelectorAll('button')];
    if (label && buttons.length > 0) {
      const labelWidth = label.getBoundingClientRect().width;
      const buttonWidth = buttons.reduce(
        (sum, button) => sum + button.getBoundingClientRect().width,
        0,
      );
      const innerGap = parseFloat(getComputedStyle(clone).gap) || 0;
      const pad = parseFloat(clone.style.paddingLeft) + parseFloat(clone.style.paddingRight);
      width = Math.max(width, Math.ceil(labelWidth + buttonWidth + innerGap + pad + 4));
    }
  }
  host.remove();
  return width;
}

/**
 * Pull `widths` down toward `floors` until they sum to `budget`.
 * Columns with more spare width give up more, so short columns stay put.
 * Returns `floors` when even those still overflow.
 */
function shrinkToward(widths: number[], floors: number[], budget: number): number[] {
  const sum = widths.reduce((total, width) => total + width, 0);
  if (sum <= budget) return widths;
  const slack = widths.map((width, index) => Math.max(0, width - floors[index]));
  const totalSlack = slack.reduce((total, width) => total + width, 0);
  if (totalSlack <= 0) return widths;
  const need = Math.min(sum - budget, totalSlack);
  const next = widths.map((width, index) => width - (slack[index] * need) / totalSlack);
  const rounded = next.map((width, index) =>
    Math.min(widths[index], Math.max(floors[index], Math.floor(width))),
  );
  let leftover = budget - rounded.reduce((total, width) => total + width, 0);
  const order = rounded
    .map((_, index) => index)
    .sort((left, right) => slack[right] - slack[left] || widths[right] - widths[left]);
  let cursor = 0;
  while (leftover > 0 && cursor < order.length * Math.max(1, widths.length)) {
    const index = order[cursor % order.length];
    if (rounded[index] < widths[index]) {
      rounded[index] += 1;
      leftover -= 1;
    }
    cursor += 1;
  }
  return rounded;
}

/**
 * Grow content-sized columns so they fill `available`.
 * Wider columns receive more of the extra space, so short values stay narrow.
 */
function expandToFill(widths: number[], available: number, gap: number): number[] {
  const gaps = gap * Math.max(0, widths.length - 1);
  const budget = Math.floor(available - gaps);
  const sum = widths.reduce((total, width) => total + width, 0);
  if (budget <= sum || sum <= 0) return widths;
  const scale = budget / sum;
  const next = widths.map((width) => Math.max(1, Math.floor(width * scale)));
  let leftover = budget - next.reduce((total, width) => total + width, 0);
  const order = next
    .map((_, index) => index)
    .sort((left, right) => widths[right] - widths[left]);
  let cursor = 0;
  while (leftover > 0 && order.length > 0 && cursor < order.length * next.length) {
    next[order[cursor % order.length]] += 1;
    leftover -= 1;
    cursor += 1;
  }
  return next;
}

/**
 * Fit content-sized columns into `available` without equalizing them.
 * Spare width (past the longest word) comes off the widest columns first,
 * so labels wrap at spaces. Words and badges stay whole unless the frame
 * is narrower than those words.
 */
function condenseToFit(
  naturals: number[],
  softFloors: number[],
  hardFloors: number[],
  available: number,
  gap: number,
  locked: boolean[] = [],
): number[] {
  const gaps = gap * Math.max(0, naturals.length - 1);
  const budget = Math.floor(available - gaps);
  if (budget <= 0 || naturals.reduce((total, width) => total + width, 0) <= budget) {
    return naturals;
  }
  const clamp = (floor: number, natural: number) => Math.min(natural, Math.max(1, floor));
  const soft = softFloors.map((floor, index) => clamp(floor, naturals[index]));
  const hard = hardFloors.map((floor, index) => Math.min(soft[index], clamp(floor, naturals[index])));
  let fitted = shrinkToward(naturals, soft, budget);
  fitted = shrinkToward(fitted, hard, budget);
  const fittedSum = fitted.reduce((total, width) => total + width, 0);
  if (fittedSum <= budget) return fitted;
  /* Keep sorted header columns wide enough for their sort arrow; scale the rest. */
  const lockedSum = fitted.reduce((total, width, index) => total + (locked[index] ? width : 0), 0);
  const freeSum = fittedSum - lockedSum;
  const freeBudget = budget - lockedSum;
  const canKeepLocked = lockedSum > 0 && freeSum > 0 && freeBudget > 0;
  const scale = canKeepLocked ? freeBudget / freeSum : budget / fittedSum;
  const scaled = fitted.map((width, index) =>
    canKeepLocked && locked[index] ? width : Math.max(1, Math.floor(width * scale)),
  );
  let leftover = budget - scaled.reduce((total, width) => total + width, 0);
  const order = scaled
    .map((_, index) => index)
    .filter((index) => !canKeepLocked || !locked[index])
    .sort((left, right) => fitted[right] - fitted[left]);
  let cursor = 0;
  while (leftover > 0 && order.length > 0 && cursor < order.length * scaled.length) {
    scaled[order[cursor % order.length]] += 1;
    leftover -= 1;
    cursor += 1;
  }
  return scaled;
}

/**
 * One pixel width per column: the widest cell in that column, capped so a paragraph can wrap.
 * When `availableWidth` is wider than that content, columns grow to fill it.
 * Full screen (`fit`) shrinks and wraps when the content is wider than the frame.
 * `scroll` keeps each label on one line and lets the table run wider than the panel.
 */
function measureColumnTracks(
  root: HTMLElement,
  availableWidth?: number,
  fit?: boolean,
  scroll?: boolean,
): string | null {
  const table = root.querySelector<HTMLElement>('[role="table"]');
  if (!table) return null;
  const rows = [...table.querySelectorAll<HTMLElement>('[role="row"]')].filter(
    (row) => row.closest('[role="table"]') === table,
  );
  const matrix = rows.map((row) => [
    ...row.querySelectorAll<HTMLElement>(
      ':scope > div:nth-child(2) > [role="gridcell"], :scope > div:nth-child(2) > [role="columnheader"]',
    ),
  ]);
  const count = matrix.reduce((max, cells) => Math.max(max, cells.length), 0);
  if (count === 0) return null;
  const space = parseFloat(getComputedStyle(root).getPropertyValue('--space-1000')) || 80;
  const min = space / 2;
  const cap = space * 4;
  const widths = Array.from({ length: count }, () => min);
  const softFloors = Array.from({ length: count }, () => min);
  const hardFloors = Array.from({ length: count }, () => 0);
  const locked = Array.from({ length: count }, () => false);
  for (const cells of matrix) {
    if (cells.length !== count) continue;
    cells.forEach((cell, index) => {
      const isHeader = cell.getAttribute('role') === 'columnheader';
      const measured =
        scroll && isHeader ? tokenFloorWidth(cell) + 2 : naturalCellWidth(cell, scroll) + 2;
      const natural = scroll ? measured : Math.min(cap, measured);
      const token = Math.min(natural, tokenFloorWidth(cell));
      widths[index] = Math.max(widths[index], natural);
      softFloors[index] = Math.max(softFloors[index], token);
      const hasSortButton =
        cell.getAttribute('role') === 'columnheader' && cell.querySelector('button') !== null;
      if (hasSortButton) locked[index] = true;
      if (cell.getAttribute('role') !== 'columnheader' || hasSortButton) {
        hardFloors[index] = Math.max(hardFloors[index], token);
      }
    });
  }
  const gap = fit
    ? 0
    : parseFloat(getComputedStyle(root).getPropertyValue('--space-150')) || 10;
  const contentWidth = widths.reduce((total, width) => total + width, 0) + gap * Math.max(0, count - 1);
  let fitted = widths;
  if (availableWidth && availableWidth > 0) {
    fitted =
      scroll && contentWidth > availableWidth
        ? widths
        : contentWidth <= availableWidth
        ? expandToFill(widths, availableWidth, gap)
        : condenseToFit(
            widths,
            softFloors,
            hardFloors.map((floor, index) => (floor > 0 ? floor : softFloors[index])),
            availableWidth,
            gap,
            locked,
          );
  }
  return fitted.map((width) => `${Math.ceil(width)}px`).join(' ');
}

/** Text-heavy columns grow into leftover width (fallback when $cols is omitted). */
const wideColumnCss = css`
  && {
    flex: 1 1 auto;
    width: auto;
    min-width: 0;
  }
`;

/** Short columns hug their content and do not soak up empty space. */
const compactColumnCss = css`
  && {
    flex: 0 1 auto;
    width: auto;
    min-width: 0;
    max-width: 100%;
  }
`;

/**
 * cake& Badge is single-line (nowrap, zero block padding, radius-1000 capsule).
 * In dense tables a long label must wrap inside the column — a full pill radius
 * then reads as a stretched oval, so CellBadge uses a rounded-rect radius
 * instead. Shared by CellBadge / ValueBadge so every wrapping label matches.
 */
const wrappingBadgeCss = css`
  box-sizing: border-box;
  width: fit-content;
  max-width: 100%;
  /* Do not inherit the table's min-width:0 — that shrinks short labels and splits words. */
  min-width: min-content;
  height: auto;
  /* cake& uses padding: 0 inline-only; block pad keeps wrapped glyphs inside the wash. */
  padding-block: var(--space-050);
  padding-inline: var(--space-100);
  /* Rounded rect — keeps multi-line labels from becoming stadium ovals. */
  border-radius: var(--radius-150);
  overflow: hidden;
  white-space: normal;
  /* Prefer wrapping at spaces; only break long tokens when the column is tighter. */
  overflow-wrap: break-word;
  word-break: normal;
  text-overflow: unset;
  text-align: left;
  justify-content: flex-start;
  align-items: center;
  line-height: 1.35;
`;

/**
 * Table / dense-layout Badge. Prefer this over raw cake& Badge anywhere a
 * label can wrap or sit in a constrained column.
 * Secondary (gray) washes carry no meaning — drop the fill and read as text.
 */
export const CellBadge = styled(Badge)`
  && {
    ${wrappingBadgeCss}

    ${({ color = 'primary', tone = 'solid' }) =>
      color === 'secondary' && tone === 'subtle'
        ? css`
            background: transparent;
            padding-block: 0;
            padding-inline: 0;
            border-radius: 0;
            font-weight: var(--font-weight-medium);
            color: var(--color-text-icon-primary);

            :root[data-theme='win hct'] &,
            [data-theme='win hct'] & {
              background: transparent;
              color: var(--color-text-icon-primary);
            }
          `
        : null}
  }
`;

/** Plain table value — secondary CellBadge with no gray fill. */
export function ValueBadge({ children }: { children: ReactNode }) {
  return (
    <CellBadge color="secondary" tone="subtle" dot={false}>
      {children}
    </CellBadge>
  );
}

/**
 * Horizontal cluster for 2+ badges / pills / secondary labels.
 * One row with gap space-200; wraps to another line instead of ellipsis.
 */
export const BadgeGroup = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  align-content: center;
  gap: var(--space-200);
  min-width: 0;
  max-width: 100%;

  & > * {
    box-sizing: border-box;
    flex: 0 1 auto;
    min-width: 0;
    max-width: 100%;
  }

`;

/** Secondary text beside a badge inside BadgeGroup (e.g. deployment name). */
export const CellSecondary = styled.span`
  min-width: 0;
  max-width: 100%;
  color: var(--color-text-icon-primary);
  font-size: var(--type-size-caption);
  font-weight: var(--font-weight-medium);
  line-height: 1.35;
  white-space: normal;
`;

type ReportTableStyledProps = {
  /**
   * Shared grid-template-columns for the data cells (not rails).
   * Pixel tracks from content measurement, so every row lines up and each
   * column stays as wide as its own content.
   */
  $cols?: string;
  /** Full screen: tracks already fit the frame, and text wraps inside them. */
  $fit?: boolean;
  /** Labels stay on one line; the table may be wider than the panel. */
  $scroll?: boolean;
};

/**
 * Scrollport for ReportTable. PageScroll keeps overflow-x:hidden on the page;
 * columns that outgrow the panel scroll here instead.
 * Full screen condenses columns so this port does not scroll sideways.
 */
const TableScroll = styled.div<{ $scroll?: boolean }>`
  box-sizing: border-box;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  overflow-x: ${({ $scroll }) => ($scroll ? 'auto' : 'hidden')};
`;

/** Shared cell rules so a label stays inside its track. */
const containedCellCss = css`
  flex: none !important;
  box-sizing: border-box;
  width: auto;
  min-width: 0;
  max-width: 100%;
  /* Small gutter so neighboring labels do not touch. */
  padding-inline: var(--space-150) !important;
  overflow: hidden;
  white-space: normal;
  align-items: flex-start !important;
  justify-content: flex-start !important;
  text-align: left;
`;

/**
 * Inner cake& Table. `$cols` is one shared track list (content-sized pixels).
 * Columns hug their content; the row still fills the panel, and TableScroll
 * scrolls sideways only when the content is wider than the panel.
 * WideDataCell / CompactDataCell (and `$wide`) only matter when `$cols` is omitted.
 */
const StyledReportTable = styled(Table)<ReportTableStyledProps>`
  box-sizing: border-box;
  && {
    width: 100%;
    min-width: 0;
    max-width: 100%;
    overflow: hidden;
  }

  /*
    cake& DataRow/HeaderRow reserve 48px rails for checkbox + row action.
    Collapse unused rails so data columns fill the panel.
  */
  &:not(:has([role='checkbox'])) [role='row'] {
    grid-template-columns: 0 minmax(0, 1fr) 0 !important;
  }

  &:has([role='checkbox']) [role='row'] {
    grid-template-columns: var(--space-800) minmax(0, 1fr) 0 !important;
  }

  [role='row'] {
    width: 100% !important;
    min-width: 0 !important;
    max-width: 100% !important;
  }

  &:not(:has([role='checkbox'])) [role='row'] > [role='gridcell']:first-child,
  &:not(:has([role='checkbox'])) [role='row'] > [role='columnheader']:first-child,
  [role='row'] > [role='gridcell']:last-child,
  [role='row'] > [role='columnheader']:last-child {
    min-width: 0;
    padding: 0 !important;
    border: none;
    overflow: hidden;
  }

  /*
    Middle run — stretch so every cell shares the row height. cake& DataCells
    paint both border-top and border-bottom; with align-items:center, short
    cells keep their own underline mid-row while tall (wrapping) cells paint
    another at the bottom → thick / double dividers. Stretch + drop top borders
    leaves one even line per row boundary.
  */
  [role='row'] > div:nth-child(2) {
    align-items: stretch;
    justify-content: start;
    width: 100% !important;
    min-width: 0 !important;
    max-width: 100% !important;
    overflow: hidden !important;
  }

  [role='row'] > div:nth-child(2) > [role='gridcell'] {
    border-top: none;
  }

  ${({ $cols, $fit }) =>
    $cols
      ? css`
          [role='row'] > div:nth-child(2) {
            display: grid !important;
            grid-template-columns: ${$cols};
            align-items: stretch;
            /*
              Full screen drops the extra track gap. Cell padding already
              separates labels, which keeps each word — and a sort control —
              on one line.
            */
            column-gap: ${$fit ? '0' : 'var(--space-150)'};
            justify-content: start;
          }

          [role='row'] > div:nth-child(2) > [role='columnheader'],
          [role='row'] > div:nth-child(2) > [role='gridcell'] {
            ${containedCellCss}
          }
        `
      : css`
          :where([role='row'] > div:nth-child(2) > [role='columnheader']),
          :where([role='row'] > div:nth-child(2) > [role='gridcell']) {
            ${containedCellCss}
          }
        `}

  /* Non-span content (groups, stacks) can shrink; pills set their own min-width. */
  [role='row'] > div:nth-child(2) > [role='gridcell'] > *:not(button):not(span) {
    max-width: 100%;
    min-width: 0;
  }

  /*
    Plain DataCell / HeaderCell text stays inside the track.
    cake& labels are nowrap + ellipsis; that spills into the next column when
    the word is wider than an 80px floor. Wrap inside the cell instead.
    Pills use CellBadge (own wrapping rules).
  */
  [role='row'] > div:nth-child(2) > [role='gridcell'] > span,
  [role='row'] > div:nth-child(2) > [role='columnheader'] > span {
    flex: 1 1 auto;
    width: auto;
    min-width: min-content;
    max-width: 100%;
    height: auto;
    white-space: normal !important;
    overflow-wrap: break-word;
    word-break: normal;
    text-overflow: unset !important;
    overflow: hidden !important;
  }

  [role='row'] > div:nth-child(2) > [role='gridcell'] {
    flex-wrap: wrap !important;
    align-content: flex-start;
  }

  [role='row'] > div:nth-child(2) > [role='columnheader'] {
    flex-wrap: nowrap !important;
    align-content: flex-start;
  }

  ${({ $fit }) =>
    $fit
      ? css`
          [role='row'] > div:nth-child(2) > [role='gridcell'] {
            flex-wrap: wrap !important;
            align-content: flex-start;
          }

          [role='row'] > div:nth-child(2) > [role='columnheader'] {
            flex-wrap: nowrap !important;
            align-content: flex-start;
          }

          [role='row'] > div:nth-child(2) > [role='columnheader'] > span {
            flex: 1 1 auto;
            min-width: min-content;
          }

          /*
            Wrap at spaces inside the track. Do not zero min-width — badges
            keep min-content so a status label is not clipped mid-word.
          */
          [role='row'] > div:nth-child(2) > [role='gridcell'] > *:not(button),
          [role='row'] > div:nth-child(2) > [role='columnheader'] > *:not(button) {
            width: auto !important;
            max-width: 100% !important;
            white-space: normal !important;
            overflow-wrap: break-word;
            word-break: normal;
          }
        `
      : null}

  ${({ $scroll }) =>
    $scroll
      ? css`
          && {
            width: max-content;
            min-width: 100%;
            max-width: none;
            overflow: visible;
          }

          &:not(:has([role='checkbox'])) [role='row'] {
            grid-template-columns: 0 max-content 0 !important;
          }

          [role='row'] {
            width: max-content !important;
            min-width: 100% !important;
            max-width: none !important;
          }

          [role='row'] > div:nth-child(2) {
            width: max-content !important;
            min-width: max-content !important;
            max-width: none !important;
            overflow: visible !important;
          }

          [role='row'] > div:nth-child(2) > [role='gridcell'] {
            overflow: visible;
            white-space: nowrap;
          }

          [role='row'] > div:nth-child(2) > [role='gridcell'] > *,
          [role='row'] > div:nth-child(2) > [role='gridcell'] span {
            flex: none;
            max-width: none !important;
            min-width: max-content;
            overflow: visible !important;
            white-space: nowrap !important;
            text-overflow: unset !important;
          }
        `
      : null}
`;

type ReportTableProps = ComponentProps<typeof StyledReportTable> & {
  /** Keep labels on one line and scroll sideways instead of clipping them. */
  scroll?: boolean;
};

/**
 * Summary row. A light blue band so totals sit apart from the data.
 * Primary text on azure-light stays about 13:1.
 */
export const TotalDataRow = styled(DataRow).attrs({ selectable: false })`
  &&,
  &&:hover {
    background: var(--color-badge-azure-light);
    box-shadow: none;
  }
`;

/**
 * Report table with an internal horizontal scrollport. Same `$cols` / children
 * API as before — pages do not need to wrap it themselves.
 * Columns hug their content, then grow or wrap so the row matches the width it is given.
 */
export function ReportTable({ $cols, children, header, scroll, ...props }: ReportTableProps) {
  const fit = useContext(DataSurfaceFitContext);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [tracks, setTracks] = useState<string | null>(null);

  useLayoutEffect(() => {
    const root = scrollRef.current;
    if (!root) return;
    const measure = () => {
      const row = root.querySelector<HTMLElement>('[role="row"]');
      const rails = row
        ? (row.firstElementChild?.getBoundingClientRect().width ?? 0) +
          (row.lastElementChild?.getBoundingClientRect().width ?? 0)
        : 0;
      const available = Math.max(0, root.clientWidth - rails);
      const next = measureColumnTracks(root, available, fit && !scroll, scroll);
      setTracks((current) => (current === next ? current : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  });

  return (
    <TableScroll ref={scrollRef} $scroll={scroll}>
      <StyledReportTable
        {...props}
        header={header}
        $cols={tracks ?? $cols}
        $fit={fit && !scroll}
        $scroll={scroll}
      >
        {children}
      </StyledReportTable>
    </TableScroll>
  );
}

/** Short columns — small $cols track. Does not grow when $cols is omitted. */
export const CompactDataCell = styled(DataCell)`
  ${compactColumnCss}

  && {
    justify-content: flex-start;
    align-items: flex-start;
    text-align: left;
  }
`;

/**
 * Tighter row padding for information-dense operational tables (routing
 * candidates, policy catalogs). Wraps ReportTable; does not invent a new table.
 */
export const CompactTableShell = styled.div`
  width: 100%;
  max-width: 100%;
  min-width: 0;

  [role='row'] > div:nth-child(2) > [role='gridcell'],
  [role='row'] > div:nth-child(2) > [role='columnheader'] {
    padding-block: var(--space-100) !important;
    min-height: var(--space-700);
    justify-content: flex-start;
    align-items: flex-start;
    text-align: left;
  }
`;

/**
 * Expandable table row group (Cost by Trace, Routing decisions).
 * Collapsed: display:contents so zebra rows stay in table flow.
 * Expanded: frames the summary row + detail panel as one focused unit.
 */
export const ExpandableRowGroup = styled.div<{ $expanded?: boolean }>`
  ${({ $expanded }) =>
    $expanded
      ? css`
          display: flex;
          flex-direction: column;
          box-sizing: border-box;
          width: 100%;
          min-width: 0;
          margin-block: var(--space-150);
          overflow: hidden;
          border: var(--stroke-100) solid var(--color-stroke-border);
          border-left: var(--stroke-300) solid var(--color-primary-primary);
          border-radius: var(--radius-150);
          background: var(--color-surfaces-container);
          box-shadow: var(--elevation-1);
        `
      : css`
          display: contents;
        `}
`;

/** Detail block under an expanded summary row. Pair with ExpandableRowGroup. */
export const ExpandDetailPanel = styled.div<{ $compact?: boolean }>`
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: ${({ $compact }) => ($compact ? 'var(--space-100)' : 'var(--space-300)')};
  width: 100%;
  max-width: 100%;
  min-width: 0;
  padding: ${({ $compact }) =>
    $compact
      ? 'var(--space-150) var(--space-300) var(--space-150) var(--space-700)'
      : 'var(--space-300) var(--space-300) var(--space-300) var(--space-800)'};
  border-top: var(--stroke-100) solid var(--color-stroke-border-low);
  background: var(--color-surfaces-on-container);
`;

/** Text-heavy columns — wide $cols track, or leftover width when $cols is omitted. */
export const WideDataCell = styled(DataCell)`
  ${wideColumnCss}

  && {
    justify-content: flex-start;
    align-items: flex-start;
    text-align: left;
  }
`;

/**
 * Pill + trailing note in one cell (e.g. routing status · reason).
 * Left + top aligned; wraps as a unit instead of centering the pill.
 */
export const CellBadgeCluster = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: flex-start;
  gap: var(--space-100);
  min-width: 0;
  max-width: 100%;
`;

/**
 * Sortable header with optional grow. Pair `$wide` with `WideDataCell` on the
 * same column so header and body stay aligned. Default (no `$wide`) stays compact.
 */
export const SortableHeaderCell = styled(HeaderCell)<{ $wide?: boolean }>`
  cursor: pointer;
  ${({ $wide }) => ($wide ? wideColumnCss : compactColumnCss)}

  && {
    justify-content: flex-start;
    align-items: flex-start;
    text-align: left;
  }

  /* Unsorted headers pick up primary on hover — sorted already uses active. */
  &:hover > span {
    color: var(--color-primary-primary);
  }
`;
