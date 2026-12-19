/**
 * Charts, drawn as plain SVG at the container's real pixel width (so text and
 * strokes stay crisp at any size). The first series is ink; the
 * rest are cobalt, amber, ruby and teal, defined in styles.css.
 */

import { type Child, h, mount, s } from '../dom.ts';
import { bucketLabel, count } from '../format.ts';

export const SERIES = [
  'var(--accent)',
  'var(--cobalt)',
  'var(--amber)',
  'var(--ruby)',
  'var(--teal)',
  'var(--smoke)',
];

let chartIds = 0;

export interface LineSeries {
  label: string;
  values: number[];
  /** The same series over the previous period, drawn dashed. Aligned by index. */
  previous?: number[];
}

export type ChartType = 'line' | 'area' | 'bar';

export interface ChartOptions {
  height?: number;
  type?: ChartType;
  /** X labels to use instead of formatting `buckets`. */
  labels?: string[];
  /** Format for axis ticks and the tooltip. Default: counts. */
  format?: (n: number) => string;
  /** Fixed top of the y axis (e.g. 1 for rates). */
  yMax?: number;
  /** Hide the legend even with several series. */
  legend?: boolean;
}

/** Round a step up to 1, 2 or 5 × 10^n so axis labels are whole, readable numbers. */
function niceStep(raw: number): number {
  if (raw <= 0) return 1;
  const exp = 10 ** Math.floor(Math.log10(raw));
  const f = raw / exp;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * exp;
}

function ticks(dataMax: number, fixedMax?: number): number[] {
  if (fixedMax) return [0, 0.25, 0.5, 0.75, 1].map((t) => t * fixedMax);
  const step = dataMax <= 4 ? 1 : niceStep(dataMax / 4);
  const out = [0];
  while (out[out.length - 1]! < dataMax) out.push(out[out.length - 1]! + step);
  if (out.length < 2) out.push(step);
  return out;
}

/** Re-render `draw(width)` whenever the element's width changes. */
function responsive(wrap: HTMLElement, draw: (width: number) => void, initial = 760): void {
  let last = 0;
  const run = (w: number) => {
    const width = Math.round(w);
    if (width < 40 || width === last) return;
    last = width;
    draw(width);
  };
  run(initial);
  if (typeof ResizeObserver !== 'undefined') {
    let frame = 0;
    new ResizeObserver((entries) => {
      cancelAnimationFrame(frame);
      const w = entries[0]?.contentRect.width ?? 0;
      frame = requestAnimationFrame(() => run(w));
    }).observe(wrap);
  }
}

function changeText(now: number, before: number): Child {
  if (!before) return null;
  const c = (now - before) / before;
  const cls = Math.abs(c) < 0.005 ? '' : c > 0 ? 'good' : 'bad';
  return h(
    'span',
    { class: `delta ${cls}` },
    `${c >= 0 ? '+' : '−'}${Math.abs(c * 100).toFixed(0)}%`,
  );
}

/** A multi-series time chart (line, area or bars) with a hover readout and optional previous-period overlay. */
export function lineChart(
  buckets: number[],
  series: LineSeries[],
  interval: string,
  options: ChartOptions = {},
): HTMLElement {
  const H = options.height ?? 260;
  const type = options.type ?? 'line';
  const fmt = options.format ?? count;
  const n = Math.max(
    buckets.length,
    options.labels?.length ?? 0,
    ...series.map((x) => x.values.length),
  );
  const label = (i: number) => options.labels?.[i] ?? bucketLabel(buckets[i] ?? 0, interval);
  const id = `c${++chartIds}`;
  const hasPrevious = series.some((x) => x.previous?.length);

  const holder = h('div', { class: 'chart-canvas' });
  const readout = h('div', { class: 'readout', hidden: true });
  const legendItems = series.map((line, i) =>
    h(
      'li',
      {},
      h('span', { class: 'swatch', style: `background:${SERIES[i % SERIES.length]}` }),
      line.label,
    ),
  );
  if (hasPrevious)
    legendItems.push(
      h(
        'li',
        { class: 'legend-previous' },
        h('span', { class: 'swatch dashed' }),
        'Previous period',
      ),
    );
  const legend =
    (options.legend ?? true) && (series.length > 1 || hasPrevious)
      ? h('ul', { class: 'legend' }, legendItems)
      : null;
  const wrap = h('div', { class: `chart-wrap chart-${type}` }, holder, readout, legend);

  const draw = (W: number) => {
    const all = series.flatMap((x) => [...x.values, ...(x.previous ?? [])]);
    const tickValues = ticks(Math.max(0, ...all), options.yMax);
    const max = tickValues[tickValues.length - 1]! || 1;
    const longest = Math.max(...tickValues.map((t) => fmt(t).length));
    const pad = { top: 14, right: 16, bottom: 28, left: Math.max(32, longest * 7 + 14) };
    const innerW = Math.max(10, W - pad.left - pad.right);
    const innerH = H - pad.top - pad.bottom;
    const band = innerW / Math.max(1, n);
    const x = (i: number) =>
      type === 'bar'
        ? pad.left + band * (i + 0.5)
        : pad.left + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW);
    const y = (v: number) => pad.top + innerH - (Math.min(v, max) / max) * innerH;

    const defs = s(
      'defs',
      {},
      series.map((_, si) =>
        s(
          'linearGradient',
          { id: `${id}-g${si}`, x1: 0, x2: 0, y1: 0, y2: 1 },
          s('stop', {
            offset: '0%',
            'stop-color': SERIES[si % SERIES.length],
            'stop-opacity': si === 0 ? 0.22 : 0.12,
          }),
          s('stop', {
            offset: '100%',
            'stop-color': SERIES[si % SERIES.length],
            'stop-opacity': 0,
          }),
        ),
      ),
    );
    const grid = tickValues.map((v, i) =>
      s(
        'g',
        {},
        s('line', {
          x1: pad.left,
          x2: W - pad.right,
          y1: y(v),
          y2: y(v),
          class: i === 0 ? 'grid baseline' : 'grid',
        }),
        s('text', { x: pad.left - 10, y: y(v) + 4, class: 'axis', 'text-anchor': 'end' }, fmt(v)),
      ),
    );
    const maxLabels = Math.max(2, Math.floor(innerW / 72));
    const every = Math.max(1, Math.ceil(n / maxLabels));
    const xLabels = Array.from({ length: n }, (_, i) =>
      i % every === 0 || (type !== 'bar' && i === n - 1 && (n - 1) % every > every / 2)
        ? s(
            'text',
            {
              x: x(i),
              y: H - 8,
              class: 'axis',
              'text-anchor':
                type === 'bar' ? 'middle' : i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle',
            },
            label(i),
          )
        : null,
    );

    const marks: SVGElement[] = [];
    if (type === 'bar') {
      const groups = series.length;
      const bw = Math.max(2, Math.min(32, (band * 0.72) / groups));
      series.forEach((line, si) => {
        const color = SERIES[si % SERIES.length]!;
        line.values.forEach((v, i) => {
          const bx = x(i) - (bw * groups) / 2 + si * bw;
          const top = y(v);
          if (line.previous) {
            const pv = line.previous[i] ?? 0;
            marks.push(
              s('rect', {
                x: bx + 0.5,
                y: y(pv),
                width: Math.max(1, bw - 1),
                height: Math.max(0, y(0) - y(pv)),
                class: 'bar-previous',
                stroke: color,
              }),
            );
          }
          marks.push(
            s('rect', {
              x: bx + 0.5,
              y: top,
              width: Math.max(1, bw - 1),
              height: Math.max(0, y(0) - top),
              rx: Math.min(3, bw / 3),
              fill: color,
              class: 'bar',
            }),
          );
        });
      });
    } else {
      series.forEach((line, si) => {
        const color = SERIES[si % SERIES.length]!;
        const path = (values: number[]) =>
          values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
        if (line.previous?.length)
          marks.push(
            s('path', {
              d: path(line.previous.slice(0, n)),
              stroke: color,
              class: 'line previous',
            }),
          );
        const d = path(line.values);
        const fill = type === 'area' || (si === 0 && series.length === 1);
        if (fill && line.values.length > 1) {
          marks.push(
            s('path', {
              d: `${d} L${x(line.values.length - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`,
              fill: `url(#${id}-g${si})`,
              class: 'area',
            }),
          );
        }
        marks.push(s('path', { d, stroke: color, class: 'line' }));
        if (n <= 1)
          marks.push(s('circle', { cx: x(0), cy: y(line.values[0] ?? 0), r: 4, fill: color }));
      });
    }

    const cursor = s('line', {
      y1: pad.top,
      y2: pad.top + innerH,
      class: 'cursor',
      visibility: 'hidden',
    });
    const dots = series.map((_, si) =>
      s('circle', {
        r: 4,
        class: 'dot',
        fill: 'var(--surface)',
        stroke: SERIES[si % SERIES.length],
        visibility: 'hidden',
      }),
    );
    const hit = s('rect', { x: pad.left, y: pad.top, width: innerW, height: innerH, class: 'hit' });
    const svg = s(
      'svg',
      {
        viewBox: `0 0 ${W} ${H}`,
        width: W,
        height: H,
        class: 'chart',
        role: 'img',
        'aria-label': series.map((x) => x.label).join(', '),
      },
      defs,
      ...grid,
      ...xLabels,
      ...marks,
      cursor,
      ...dots,
      hit,
    );

    const show = (px: number) => {
      const i =
        type === 'bar'
          ? Math.max(0, Math.min(n - 1, Math.floor((px - pad.left) / band)))
          : Math.max(0, Math.min(n - 1, Math.round(((px - pad.left) / innerW) * (n - 1))));
      const cx = x(i);
      cursor.setAttribute('x1', String(cx));
      cursor.setAttribute('x2', String(cx));
      cursor.setAttribute('visibility', 'visible');
      if (type !== 'bar') {
        dots.forEach((dot, si) => {
          dot.setAttribute('cx', String(cx));
          dot.setAttribute('cy', String(y(series[si]!.values[i] ?? 0)));
          dot.setAttribute('visibility', 'visible');
        });
      }
      readout.hidden = false;
      mount(
        readout,
        h('strong', {}, label(i)),
        ...series.map((line, si) =>
          h(
            'span',
            { class: 'readout-row' },
            h('span', { class: 'swatch', style: `background:${SERIES[si % SERIES.length]}` }),
            h('span', { class: 'readout-label' }, line.label),
            h('span', { class: 'readout-value' }, fmt(line.values[i] ?? 0)),
            line.previous ? changeText(line.values[i] ?? 0, line.previous[i] ?? 0) : null,
          ),
        ),
        hasPrevious
          ? h(
              'span',
              { class: 'readout-prev muted' },
              `Previous: ${series.map((l) => (l.previous ? fmt(l.previous[i] ?? 0) : '–')).join(' · ')}`,
            )
          : null,
      );
      const flip = cx > W * 0.62;
      readout.style.left = `${cx}px`;
      readout.style.transform = flip ? 'translateX(calc(-100% - 14px))' : 'translateX(14px)';
    };
    const hide = () => {
      cursor.setAttribute('visibility', 'hidden');
      for (const d of dots) d.setAttribute('visibility', 'hidden');
      readout.hidden = true;
    };
    svg.addEventListener('mousemove', (event: Event) => {
      const e = event as MouseEvent;
      const rect = svg.getBoundingClientRect();
      show(((e.clientX - rect.left) / rect.width) * W);
    });
    svg.addEventListener('mouseleave', hide);
    holder.replaceChildren(svg);
  };

  responsive(wrap, draw);
  return wrap;
}

/** A tiny trend line with a soft fill, for KPI tiles and cards. */
export function sparkline(
  values: number[],
  options: { color?: string; height?: number; previous?: number[] } = {},
): SVGElement {
  const H = options.height ?? 36;
  const W = 120;
  const color = options.color ?? SERIES[0]!;
  const max = Math.max(1, ...values, ...(options.previous ?? []));
  const n = values.length;
  const x = (i: number) => (n <= 1 ? W / 2 : (i / (n - 1)) * W);
  const y = (v: number) => 2 + (H - 4) - (v / max) * (H - 4);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const id = `s${++chartIds}`;
  return s(
    'svg',
    {
      class: 'sparkline',
      viewBox: `0 0 ${W} ${H}`,
      preserveAspectRatio: 'none',
      'aria-hidden': 'true',
    },
    s(
      'defs',
      {},
      s(
        'linearGradient',
        { id, x1: 0, x2: 0, y1: 0, y2: 1 },
        s('stop', { offset: '0%', 'stop-color': color, 'stop-opacity': 0.25 }),
        s('stop', { offset: '100%', 'stop-color': color, 'stop-opacity': 0 }),
      ),
    ),
    options.previous?.length
      ? s('path', {
          d: options.previous
            .slice(0, n)
            .map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
            .join(' '),
          class: 'spark-previous',
          stroke: color,
        })
      : null,
    n > 1 ? s('path', { d: `${d} L${W},${H} L0,${H} Z`, fill: `url(#${id})` }) : null,
    s('path', { d, stroke: color, class: 'spark-line' }),
  );
}
