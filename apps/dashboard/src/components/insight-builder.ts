/**
 * The Insights query builder: a rail of event pickers, measures, breakdowns and
 * filters that edits a spec in place and calls `update` after each change.
 * Still DOM widgets; Insights mounts it through the Legacy bridge.
 */

import { type Child, h } from '../dom.ts';
import { SERIES } from './charts.ts';
import { cleanFilters, type FilterRow, filterEditor } from './filter-editor.ts';
import { icon } from './icons.ts';
import { selectMenu } from './menu.ts';
import { eventPicker, propertyPicker } from './picker.ts';
import { iconButton, tabs } from './ui.ts';

export type Kind = 'trends' | 'funnel' | 'retention';
export type Spec = Record<string, unknown>;

const letter = (i: number) => String.fromCharCode(65 + (i % 26));

function seriesTag(i: number): HTMLElement {
  return h('span', { class: 'series-tag', style: `--tag:${SERIES[i % SERIES.length]}` }, letter(i));
}

function section(title: string, ...children: Child[]): HTMLElement {
  return h('div', { class: 'rail-section' }, h('div', { class: 'rail-label' }, title), ...children);
}

function addButton(label: string, onClick: () => void): HTMLElement {
  return h(
    'button',
    { type: 'button', class: 'link-button add-button', onclick: onClick },
    icon('plus', 14),
    label,
  );
}

export type SeriesSpec = {
  event: string;
  math?: string;
  property?: string;
  filters?: FilterRow[];
  label?: string;
};
export type StepSpec = { event: string; filters?: FilterRow[]; label?: string };

function readBreakdowns(spec: Spec): string[] {
  const b = spec.breakdown;
  if (Array.isArray(b)) return b.filter((x): x is string => typeof x === 'string');
  if (typeof b === 'string' && b) return [b];
  return [];
}

function writeBreakdowns(spec: Spec, values: string[]): void {
  if (values.length === 0) delete spec.breakdown;
  else spec.breakdown = values;
}

function ensureFilters(target: { filters?: FilterRow[] }): FilterRow[] {
  target.filters ??= [];
  return target.filters;
}

function breakdownEditor(
  spec: Spec,
  event: string | undefined,
  project: string | undefined,
  update: () => void,
): HTMLElement {
  const values = readBreakdowns(spec);
  return h(
    'div',
    { class: 'breakdown-editor' },
    values.map((value, i) =>
      h(
        'div',
        { class: 'breakdown-row' },
        propertyPicker({
          value,
          event,
          project,
          placeholder: i === 0 ? 'browser, utm_source, plan…' : 'Add another property',
          onChange: (v) => {
            const next = readBreakdowns(spec);
            if (v) next[i] = v;
            else next.splice(i, 1);
            writeBreakdowns(spec, next);
            update();
          },
        }),
        iconButton('x', 'Remove breakdown', () => {
          const next = readBreakdowns(spec);
          next.splice(i, 1);
          writeBreakdowns(spec, next);
          update();
        }),
      ),
    ),
    values.length < 4
      ? addButton(values.length ? 'Add another' : 'Add breakdown', () => {
          writeBreakdowns(spec, [...readBreakdowns(spec), '']);
          update();
        })
      : null,
    values.length > 1
      ? h('p', { class: 'muted small' }, 'Values are combined with “ · ”, e.g. Chrome · google.')
      : null,
  );
}

export function sanitizeSpec(kind: Kind, spec: Spec): Spec {
  const out = structuredClone(spec) as Spec;
  const global = cleanFilters(out.filters as FilterRow[] | undefined);
  if (global) out.filters = global;
  else delete out.filters;

  const clean = <T extends { filters?: FilterRow[] }>(s: T): T => {
    const filters = cleanFilters(s.filters);
    const next = { ...s };
    if (filters) next.filters = filters;
    else delete next.filters;
    return next;
  };
  if (kind === 'trends') out.series = (out.series as SeriesSpec[]).map(clean);
  if (kind === 'funnel') out.steps = (out.steps as StepSpec[]).map(clean);
  if (kind === 'retention') {
    for (const key of ['cohortEvent', 'returnEvent'] as const) {
      const step = out[key] as StepSpec | undefined;
      if (step) out[key] = clean(step);
    }
  }
  const breakdowns = readBreakdowns(out)
    .map((v) => v.trim())
    .filter(Boolean);
  if (breakdowns.length) out.breakdown = breakdowns;
  else delete out.breakdown;
  return out;
}

const MEASURES: { value: string; label: string }[] = [
  { value: 'total', label: 'Total count' },
  { value: 'unique_persons', label: 'Unique people' },
  { value: 'unique_sessions', label: 'Unique sessions' },
  { value: 'sum', label: 'Sum of property' },
  { value: 'avg', label: 'Average of property' },
];

const WINDOWS = ['1h', '1d', '3d', '7d', '14d', '30d', '90d'].map((w) => ({
  value: w,
  label: w
    .replace(/^(\d+)h$/, '$1 hour')
    .replace(/^1d$/, '1 day')
    .replace(/^(\d+)d$/, '$1 days'),
}));

type Builder = (spec: Spec, update: () => void, project?: string) => HTMLElement;

/** The query rail for one kind of analysis; edits `spec` in place and calls `update` after each change. */
export function builder(kind: Kind, spec: Spec, update: () => void, project?: string): HTMLElement {
  if (!Array.isArray(spec.filters)) spec.filters = [];
  const builders: Record<Kind, Builder> = {
    trends: trendsBuilder,
    funnel: funnelBuilder,
    retention: retentionBuilder,
  };
  return builders[kind](spec, update, project);
}

function trendsBuilder(spec: Spec, update: () => void, project?: string): HTMLElement {
  const series = spec.series as SeriesSpec[];
  return h(
    'div',
    { class: 'builder-stack' },
    section(
      'Measure',
      series.map((s, i) => {
        ensureFilters(s);
        return h(
          'div',
          { class: 'query-card' },
          h(
            'div',
            { class: 'query-card-head' },
            seriesTag(i),
            eventPicker({
              value: s.event,
              project,
              label: `Event ${letter(i)}`,
              onChange: (v) => {
                s.event = v;
                update();
              },
            }),
            series.length > 1
              ? iconButton('x', 'Remove series', () => {
                  series.splice(i, 1);
                  update();
                })
              : null,
          ),
          h(
            'div',
            { class: 'query-card-row' },
            selectMenu({
              value: s.math ?? 'total',
              label: 'Measure',
              options: MEASURES,
              width: 220,
              onChange: (v) => {
                s.math = v;
                update();
              },
            }),
            s.math === 'sum' || s.math === 'avg'
              ? propertyPicker({
                  value: s.property ?? '',
                  event: s.event,
                  project,
                  columns: false,
                  placeholder: 'Property to aggregate',
                  onChange: (v) => {
                    s.property = v;
                    update();
                  },
                })
              : null,
          ),
          filterEditor(s.filters!, update, { event: s.event, project, cohorts: true }),
        );
      }),
      addButton('Add series', () => {
        series.push({ event: '', math: 'total', filters: [] });
        update();
      }),
    ),
    section('Break down by', breakdownEditor(spec, series[0]?.event, project, update)),
    section(
      'Filters on all series',
      filterEditor(spec.filters as FilterRow[], update, {
        event: series[0]?.event,
        project,
        cohorts: true,
      }),
    ),
  );
}

function funnelBuilder(spec: Spec, update: () => void, project?: string): HTMLElement {
  const steps = spec.steps as StepSpec[];
  const windowValue = String(spec.window ?? '7d');
  const windows = WINDOWS.some((w) => w.value === windowValue)
    ? WINDOWS
    : [...WINDOWS, { value: windowValue, label: windowValue }];
  return h(
    'div',
    { class: 'builder-stack' },
    section(
      'Steps',
      h(
        'ol',
        { class: 'steps-editor' },
        steps.map((step, i) => {
          ensureFilters(step);
          return h(
            'li',
            { class: 'query-card step-card' },
            h(
              'div',
              { class: 'query-card-head' },
              h('span', { class: 'funnel-step-index' }, String(i + 1)),
              eventPicker({
                value: step.event,
                project,
                label: `Step ${i + 1}`,
                placeholder: `Step ${i + 1} event`,
                onChange: (v) => {
                  step.event = v;
                  update();
                },
              }),
              steps.length > 2
                ? iconButton('x', 'Remove step', () => {
                    steps.splice(i, 1);
                    update();
                  })
                : null,
            ),
            filterEditor(step.filters!, update, { event: step.event, project, cohorts: true }),
          );
        }),
      ),
      addButton('Add step', () => {
        steps.push({ event: '', filters: [] });
        update();
      }),
    ),
    section(
      'Completed within',
      selectMenu({
        value: windowValue,
        label: 'Conversion window',
        options: windows,
        width: 200,
        onChange: (v) => {
          spec.window = v;
          update();
        },
      }),
    ),
    section('Break down by', breakdownEditor(spec, steps[0]?.event, project, update)),
    section(
      'Filters on every step',
      filterEditor(spec.filters as FilterRow[], update, {
        event: steps[0]?.event,
        project,
        cohorts: true,
      }),
    ),
  );
}

function retentionBuilder(spec: Spec, update: () => void, project?: string): HTMLElement {
  const cohort = spec.cohortEvent as StepSpec;
  const ret = spec.returnEvent as StepSpec;
  ensureFilters(cohort);
  ensureFilters(ret);
  const periods = Number(spec.periods ?? 8);
  return h(
    'div',
    { class: 'builder-stack' },
    section(
      'First did',
      h(
        'div',
        { class: 'query-card' },
        h(
          'div',
          { class: 'query-card-head' },
          seriesTag(0),
          eventPicker({
            value: cohort.event,
            project,
            label: 'Cohort event',
            onChange: (v) => {
              cohort.event = v;
              update();
            },
          }),
        ),
        filterEditor(cohort.filters!, update, { event: cohort.event, project, cohorts: true }),
      ),
    ),
    section(
      'Came back and did',
      h(
        'div',
        { class: 'query-card' },
        h(
          'div',
          { class: 'query-card-head' },
          seriesTag(1),
          eventPicker({
            value: ret.event,
            project,
            label: 'Return event',
            onChange: (v) => {
              ret.event = v;
              update();
            },
          }),
        ),
        filterEditor(ret.filters!, update, { event: ret.event, project, cohorts: true }),
      ),
    ),
    section(
      'Measured in',
      h(
        'div',
        { class: 'query-card-row' },
        tabs(
          [
            { value: 'day', label: 'Days' },
            { value: 'week', label: 'Weeks' },
            { value: 'month', label: 'Months' },
          ],
          String(spec.period ?? 'week'),
          (v) => {
            spec.period = v;
            update();
          },
          'tabs-small',
        ),
        selectMenu({
          value: String(periods),
          label: 'Number of periods',
          options: [4, 6, 8, 10, 12, 16, 24].map((n) => ({
            value: String(n),
            label: `${n} periods`,
          })),
          fallback: `${periods} periods`,
          width: 160,
          onChange: (v) => {
            spec.periods = Number(v);
            update();
          },
        }),
      ),
    ),
    section(
      'Filters on both events',
      filterEditor(spec.filters as FilterRow[], update, {
        event: cohort.event,
        project,
        cohorts: true,
      }),
    ),
  );
}
