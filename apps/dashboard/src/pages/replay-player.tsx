/**
 * The session replay player: rrweb playback with a scrubber marked by what
 * happened, and the activity timeline beside it, kept in step with playback.
 */

import {
  Bot,
  Calendar,
  CircleAlert,
  Clock,
  Code,
  ExternalLink,
  Globe,
  Hash,
  Link,
  type LucideIcon,
  Maximize,
  Monitor,
  MousePointer,
  Pause,
  Play,
  Search,
  Smartphone,
  Trash2,
  User,
  Zap,
} from 'lucide-react';
import { memo, type RefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type eventWithTime, Replayer } from 'rrweb';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { api } from '../api.ts';
import {
  CopyButton,
  Empty,
  ErrorState,
  Loading,
  PageHeader,
  Segmented,
} from '../components/blocks.tsx';
import { SelectMenu } from '../components/select-menu.tsx';
import { toast } from '../components/ui.ts';
import { dateTime, duration } from '../format.ts';
import { href, type Route, scope } from '../state.ts';

type Kind =
  | 'page'
  | 'click'
  | 'input'
  | 'event'
  | 'error'
  | 'console'
  | 'network'
  | 'idle'
  | 'note';

interface TimelineItem {
  ts: number;
  t: number;
  kind: Kind;
  text: string;
  label?: string;
  selector?: string;
  url?: string;
  count?: number;
  detail?: string;
  level?: 'error' | 'warn' | 'info';
  signals?: ('rage' | 'dead' | 'error')[];
  author?: string;
  id?: string;
  verbose?: boolean;
}

interface Stats {
  durationSeconds: number;
  activeSeconds: number;
  pages: number;
  clicks: number;
  rageClicks: number;
  deadClicks: number;
  errorClicks: number;
  inputs: number;
  errors: number;
  consoleErrors: number;
  failedRequests: number;
  customEvents: number;
}

interface Summary {
  session: string;
  person: string;
  device: string;
  started: string;
  transcript: string;
  stats: Stats;
  startedAt: number;
  endedAt: number;
  timeline: TimelineItem[];
}

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(s / 60);
  return m >= 60
    ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

const LIST_KEY = 'anately:replay-list';

/** Remember the list the user came from, for previous/next on the player. */
export function rememberList(sessions: string[], query: string): void {
  try {
    sessionStorage.setItem(LIST_KEY, JSON.stringify({ sessions, query }));
  } catch {
    // Storage blocked: previous/next just won't show.
  }
}

function recallList(): { sessions: string[]; query: string } | null {
  try {
    return JSON.parse(sessionStorage.getItem(LIST_KEY) ?? 'null');
  } catch {
    return null;
  }
}

// ── Data ────────────────────────────────────────────────

function usePlayerData(session: string) {
  const project = scope().project;
  const [events, setEvents] = useState<eventWithTime[]>();
  const [summary, setSummary] = useState<Summary>();
  const [error, setError] = useState<unknown>();
  const base = `/api/replays/${encodeURIComponent(session)}`;
  const loadSummary = useCallback(
    () =>
      api
        .get<Summary>(`${base}/summary`, { project, format: 'json', detail: 'full' })
        .then(setSummary),
    [base, project],
  );
  useEffect(() => {
    Promise.all([
      api
        .get<{ events: eventWithTime[] }>(`${base}/events`, { project })
        .then((r) => setEvents(r.events)),
      loadSummary(),
    ]).catch(setError);
  }, [base, project, loadSummary]);
  return { events, summary, error, loadSummary };
}

// ── Playback ────────────────────────────────────────────

interface Viewport {
  width: number;
  height: number;
}

/** Page URLs from the recording itself: full loads (meta events) and client-side navigation. */
function urlMarks(events: eventWithTime[]): { ts: number; href: string }[] {
  const marks: { ts: number; href: string }[] = [];
  for (const e of events as { type: number; timestamp: number; data?: Record<string, unknown> }[]) {
    const data = e.data as { href?: string; tag?: string; payload?: { href?: string } } | undefined;
    const url =
      e.type === 4
        ? data?.href
        : e.type === 5 && data?.tag === 'anately:url'
          ? data.payload?.href
          : undefined;
    if (url) marks.push({ ts: e.timestamp, href: url });
  }
  return marks.sort((a, b) => a.ts - b.ts);
}

function firstViewport(events: eventWithTime[]): Viewport {
  const meta = events.find((e) => e.type === 4) as
    | { data?: { width?: number; height?: number } }
    | undefined;
  return meta?.data?.width
    ? { width: meta.data.width, height: meta.data.height ?? 800 }
    : { width: 1280, height: 800 };
}

/** Owns the rrweb Replayer: playing, seeking and the playback position, which updates every frame while playing. */
function usePlayback(
  events: eventWithTime[],
  frame: RefObject<HTMLDivElement | null>,
  startAt: (start: number) => number,
) {
  const replayer = useRef<Replayer | null>(null);
  const [meta, setMeta] = useState({ start: 0, total: 0 });
  const [offset, setOffset] = useState(0);
  const [playing, setPlayingState] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const [viewport, setViewport] = useState(() => firstViewport(events));
  const playingRef = useRef(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the player is built once per recording
  useEffect(() => {
    const r = new Replayer(events, {
      root: frame.current!,
      skipInactive: true,
      showWarning: false,
      mouseTail: { strokeStyle: 'rgba(10,10,10,0.5)', lineWidth: 2, duration: 500 },
    });
    replayer.current = r;
    const m = r.getMetaData();
    setMeta({ start: m.startTime, total: m.totalTime });
    r.on('resize', (d) => setViewport(d as Viewport));
    r.on('finish', () => {
      playingRef.current = false;
      setPlayingState(false);
      setOffset(m.totalTime);
    });
    r.on('skip-start', () => setSkipping(true));
    r.on('skip-end', () => setSkipping(false));
    const start = startAt(m.startTime);
    r.pause(start);
    setOffset(start);
    return () => {
      try {
        r.pause();
        r.destroy();
      } catch {
        // already torn down
      }
      replayer.current = null;
    };
  }, [events]);

  // Follow playback position while playing.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const step = () => {
      const r = replayer.current;
      if (r) setOffset(Math.min(meta.total, Math.max(0, r.getCurrentTime())));
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, meta.total]);

  const current = () => {
    const r = replayer.current;
    return r ? Math.min(meta.total, Math.max(0, r.getCurrentTime())) : 0;
  };
  const setPlaying = (next: boolean, from?: number) => {
    const r = replayer.current;
    if (!r) return;
    const at = from ?? current();
    if (next) r.play(at >= meta.total - 50 ? 0 : at);
    else r.pause(at);
    playingRef.current = next;
    setPlayingState(next);
    setOffset(at);
  };
  const seek = (to: number) =>
    setPlaying(playingRef.current, Math.min(meta.total, Math.max(0, to)));
  const configure = (config: { speed?: number; skipInactive?: boolean }) =>
    replayer.current?.setConfig(config);
  return { ...meta, offset, playing, skipping, viewport, setPlaying, seek, current, configure };
}

type Playback = ReturnType<typeof usePlayback>;

// ── Header and stats ────────────────────────────────────

function PlayerHeader({
  summary,
  session,
  linkAtNow,
  agentPrompt,
}: {
  summary: Summary;
  session: string;
  linkAtNow: () => string;
  agentPrompt: () => string;
}) {
  const nav = recallList();
  const i = nav?.sessions.indexOf(session) ?? -1;
  const prev = i > 0 ? nav!.sessions[i - 1] : null;
  const next = i >= 0 && i < nav!.sessions.length - 1 ? nav!.sessions[i + 1] : null;
  const DeviceIcon = summary.device.startsWith('mobile') ? Smartphone : Monitor;
  const meta = 'inline-flex items-center gap-1';
  return (
    <>
      <a
        href={`#/replays${nav?.query ? `?${nav.query}` : ''}`}
        className="mb-2 inline-flex text-[13px] text-muted-foreground no-underline hover:text-foreground"
      >
        ← Replays
      </a>
      <PageHeader
        title="Session replay"
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <a href={href(`users/${encodeURIComponent(summary.person)}`)} className={meta}>
              <User className="size-[13px]" />
              {summary.person}
            </a>
            <span className={meta}>
              <Calendar className="size-[13px]" />
              {dateTime(summary.started)}
            </span>
            {summary.device ? (
              <span className={meta}>
                <DeviceIcon className="size-[13px]" />
                {summary.device}
              </span>
            ) : null}
            <span className="font-mono text-xs" title="Session id">
              {session.slice(0, 13)}
            </span>
          </span>
        }
        actions={
          <>
            {prev ? (
              <Button
                variant="ghost"
                size="sm"
                render={<a href={href(`replays/${prev}`)} />}
                nativeButton={false}
              >
                ‹ Prev
              </Button>
            ) : null}
            {next ? (
              <Button
                variant="ghost"
                size="sm"
                render={<a href={href(`replays/${next}`)} />}
                nativeButton={false}
              >
                Next ›
              </Button>
            ) : null}
            <CopyButton text={linkAtNow} label="Link at this time" Icon={Link} />
            <CopyButton text={agentPrompt} label="Ask an agent" Icon={Bot} />
          </>
        }
      />
    </>
  );
}

function StatsRow({ st }: { st: Stats }) {
  const stats: [string, string | number, 'warn' | 'bad' | null][] = [
    ['Length', duration(st.durationSeconds), null],
    ['Active', duration(st.activeSeconds), null],
    ['Pages', st.pages, null],
    ['Clicks', st.clicks, null],
    ['Rage clicks', st.rageClicks, st.rageClicks ? 'warn' : null],
    ['Dead clicks', st.deadClicks, st.deadClicks ? 'warn' : null],
    ['Errors', st.errors, st.errors ? 'bad' : null],
    ['Console errors', st.consoleErrors, st.consoleErrors ? 'bad' : null],
    ['Failed requests', st.failedRequests, st.failedRequests ? 'bad' : null],
  ];
  return (
    <div className="mb-4 flex flex-wrap gap-2">
      {stats.map(([label, value, tone]) => (
        <div
          key={label}
          className={cn(
            'grid rounded-lg border border-border bg-card px-3 py-1.5 text-xs shadow-xs',
            tone === 'warn' && 'border-warn/40 bg-warn/8',
            tone === 'bad' && 'border-bad/40 bg-bad/8',
          )}
        >
          <span className="text-muted-foreground">{label}</span>
          <strong className="text-sm tabular-nums">{value}</strong>
        </div>
      ))}
    </div>
  );
}

// ── Player ──────────────────────────────────────────────

const MARKER: Record<string, string> = {
  note: 'h-4 w-1.5 rounded-[3px] bg-primary',
  error: 'h-4 w-1 bg-bad',
  warn: 'h-3.5 w-1 bg-warn',
  page: 'h-3.5 w-1 bg-foreground/70',
  click: 'h-2 w-[3px] bg-foreground/35',
  event: 'h-2 w-[3px] bg-foreground/50',
};

function markerKind(i: TimelineItem): string | null {
  if (i.kind === 'note') return 'note';
  if (i.kind === 'error' || (i.level === 'error' && i.kind !== 'click')) return 'error';
  if (i.kind === 'click' && i.signals?.length)
    return i.signals.includes('error') ? 'error' : 'warn';
  if (i.kind === 'page' || i.kind === 'click' || i.kind === 'event') return i.kind;
  return null;
}

const Markers = memo(function Markers({
  timeline,
  total,
  toOffset,
  seek,
}: {
  timeline: TimelineItem[];
  total: number;
  toOffset: (ts: number) => number;
  seek: (offset: number) => void;
}) {
  return (
    <div className="pointer-events-none absolute inset-0">
      {timeline.map((item) => {
        const kind = markerKind(item);
        if (!kind) return null;
        const at = toOffset(item.ts);
        const label = `${clock(item.t)} ${item.text}`;
        return (
          <button
            key={`${item.ts}${item.kind}${item.text}`}
            type="button"
            data-slot="marker"
            data-kind={kind}
            title={label}
            aria-label={label}
            className={cn(
              'pointer-events-auto absolute top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-[2px] border-0 p-0 hover:scale-125',
              MARKER[kind],
            )}
            style={{ left: `${(at / Math.max(total, 1)) * 100}%` }}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => seek(at - 300)}
          />
        );
      })}
    </div>
  );
});

function Scrubber({ p, summary }: { p: Playback; summary: Summary }) {
  const track = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const [tip, setTip] = useState<number | null>(null);
  const shift = p.start - summary.startedAt;
  const offsetAt = (clientX: number) => {
    const r = track.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * p.total;
  };
  const toOffset = useCallback(
    (ts: number) => Math.min(p.total, Math.max(0, ts - p.start)),
    [p.total, p.start],
  );
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Seek"
      aria-valuemin={0}
      aria-valuemax={Math.round(p.total / 1000)}
      aria-valuenow={Math.round(p.offset / 1000)}
      className="relative cursor-pointer px-3.5 py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        p.seek(offsetAt(e.clientX));
      }}
      onPointerMove={(e) => {
        const at = offsetAt(e.clientX);
        setTip(at);
        if (dragging.current) p.seek(at);
      }}
      onPointerUp={() => (dragging.current = false)}
      onPointerLeave={() => setTip(null)}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        e.stopPropagation();
        p.seek(p.current() + (e.key === 'ArrowRight' ? 5000 : -5000));
      }}
    >
      <div ref={track} className="relative h-1.5 rounded-full bg-foreground/10">
        <div
          className="pointer-events-none absolute inset-y-0 left-0 rounded-full bg-primary"
          style={{ width: `${(p.offset / Math.max(p.total, 1)) * 100}%` }}
        />
        <Markers timeline={summary.timeline} total={p.total} toOffset={toOffset} seek={p.seek} />
      </div>
      {tip !== null ? (
        <div
          className="pointer-events-none absolute -top-6 -translate-x-1/2 rounded-md bg-foreground px-1.5 py-0.5 text-[11px] text-background tabular-nums"
          style={{ left: `calc(14px + (100% - 28px) * ${tip / Math.max(p.total, 1)})` }}
        >
          {clock(tip + shift)}
        </div>
      ) : null}
    </div>
  );
}

const SPEEDS = ['0.5', '1', '2', '4', '8'].map((v) => ({ value: v, label: `${v}×` }));

function Controls({
  p,
  summary,
  onSnapshot,
  onFullscreen,
}: {
  p: Playback;
  summary: Summary;
  onSnapshot: () => void;
  onFullscreen: () => void;
}) {
  const [speed, setSpeed] = useState('1');
  const [skip, setSkip] = useState(true);
  const shift = p.start - summary.startedAt;
  return (
    <div className="border-t border-border">
      <Scrubber p={p} summary={summary} />
      <div className="flex flex-wrap items-center gap-2 px-3.5 pb-3">
        <Button
          size="icon"
          aria-label={p.playing ? 'Pause (space)' : 'Play (space)'}
          onClick={() => p.setPlaying(!p.playing)}
        >
          {p.playing ? <Pause className="fill-current" /> : <Play className="fill-current" />}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          title="Back 5 seconds (←)"
          onClick={() => p.seek(p.current() - 5000)}
        >
          −5s
        </Button>
        <span className="text-[13px] text-muted-foreground tabular-nums">
          {clock(p.offset + shift)} / {clock(p.total + shift)}
        </span>
        <span className="flex-1" />
        <Button variant="ghost" size="sm" title="What an agent sees (a)" onClick={onSnapshot}>
          <Bot />
          Agent view
        </Button>
        {/* biome-ignore lint/a11y/noLabelWithoutControl: the Switch inside is the control */}
        <label className="flex items-center gap-2 text-[13px]">
          <Switch
            checked={skip}
            onCheckedChange={(on: boolean) => {
              setSkip(on);
              p.configure({ skipInactive: on });
            }}
          />
          Skip inactivity
        </label>
        <SelectMenu
          value={speed}
          options={SPEEDS}
          label="Playback speed"
          onChange={(v) => {
            setSpeed(v);
            p.configure({ speed: Number(v) });
          }}
        />
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Fullscreen (f)"
          title="Fullscreen (f)"
          onClick={onFullscreen}
        >
          <Maximize />
        </Button>
      </div>
    </div>
  );
}

/** Scales the recorded viewport to fit the stage, like a video. */
function useFit(
  stage: RefObject<HTMLDivElement | null>,
  frame: RefObject<HTMLDivElement | null>,
  panel: RefObject<HTMLElement | null>,
  viewport: Viewport,
) {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const fit = () => {
      const el = stage.current;
      if (!el) return;
      const full = document.fullscreenElement === panel.current;
      const maxHeight = full ? window.innerHeight - 140 : Math.min(window.innerHeight * 0.62, 640);
      const next = Math.min(el.clientWidth / viewport.width, maxHeight / viewport.height, 1);
      const wrapper = frame.current?.querySelector<HTMLElement>('.replayer-wrapper');
      if (wrapper) {
        wrapper.style.transform = `scale(${next})`;
        wrapper.style.transformOrigin = 'top left';
      }
      setScale(next);
    };
    const observer = new ResizeObserver(fit);
    if (stage.current) observer.observe(stage.current);
    document.addEventListener('fullscreenchange', fit);
    fit();
    return () => {
      observer.disconnect();
      document.removeEventListener('fullscreenchange', fit);
    };
  }, [stage, frame, panel, viewport]);
  return scale;
}

function currentUrl(p: Playback, marks: { ts: number; href: string }[], summary: Summary): string {
  const now = p.start + p.offset + 50;
  return (
    marks.filter((m) => m.ts <= now).at(-1)?.href ??
    summary.timeline.filter((i) => i.kind === 'page' && i.ts <= now).at(-1)?.url ??
    '—'
  );
}

function PlayerPanel({
  events,
  summary,
  playback,
  panel,
  onSnapshot,
}: {
  events: eventWithTime[];
  summary: Summary;
  playback: { frame: RefObject<HTMLDivElement | null>; p: Playback };
  panel: RefObject<HTMLElement | null>;
  onSnapshot: () => void;
}) {
  const { frame, p } = playback;
  const stage = useRef<HTMLDivElement>(null);
  const scale = useFit(stage, frame, panel, p.viewport);
  const marks = useMemo(() => urlMarks(events), [events]);
  const fullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void panel.current?.requestFullscreen?.();
  };
  return (
    <section
      ref={panel}
      aria-label="Player"
      className="mb-4 min-w-0 overflow-hidden rounded-xl border border-border bg-card shadow-xs [&:fullscreen]:flex [&:fullscreen]:flex-col [&:fullscreen]:justify-center [&:fullscreen]:rounded-none"
    >
      <div className="flex min-w-0 items-center gap-2 border-b border-border bg-[var(--surface-2)] px-3.5 py-2 text-[12.5px] text-muted-foreground">
        <Globe className="size-[13px]" />
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-foreground">
          {currentUrl(p, marks, summary)}
        </span>
        <span className="whitespace-nowrap tabular-nums">
          {p.viewport.width}×{p.viewport.height}
          {scale < 1 ? ` · ${Math.round(scale * 100)}%` : ''}
        </span>
      </div>
      <div
        ref={stage}
        className="relative grid min-h-60 place-items-center overflow-hidden bg-[repeating-linear-gradient(45deg,transparent_0_10px,color-mix(in_srgb,var(--ink)_3%,transparent)_10px_11px),var(--field)]"
      >
        <div
          ref={frame}
          className="relative overflow-hidden bg-white shadow-md [&_.replayer-wrapper]:absolute [&_.replayer-wrapper]:top-0 [&_.replayer-wrapper]:left-0 [&_iframe]:block [&_iframe]:border-0"
          style={{ width: p.viewport.width * scale, height: p.viewport.height * scale }}
        />
        {p.skipping ? (
          <div className="pointer-events-none absolute top-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-rail/85 px-3 py-1 text-[12.5px] font-medium text-rail-foreground">
            <Clock className="size-4" />
            Skipping inactivity
          </div>
        ) : null}
      </div>
      <Controls p={p} summary={summary} onSnapshot={onSnapshot} onFullscreen={fullscreen} />
    </section>
  );
}

// ── Activity ────────────────────────────────────────────

const KIND_ICON: Record<Kind, LucideIcon> = {
  page: ExternalLink,
  click: MousePointer,
  input: Hash,
  event: Zap,
  error: CircleAlert,
  console: Code,
  network: Globe,
  idle: Clock,
  note: Bot,
};

const FILTERS: { value: string; label: string; match: (i: TimelineItem) => boolean }[] = [
  { value: 'all', label: 'All', match: (i) => !i.verbose },
  {
    value: 'problems',
    label: 'Problems',
    match: (i) => i.level === 'error' || i.level === 'warn' || Boolean(i.signals?.length),
  },
  { value: 'page', label: 'Pages', match: (i) => i.kind === 'page' },
  { value: 'click', label: 'Clicks', match: (i) => i.kind === 'click' || i.kind === 'input' },
  { value: 'event', label: 'Events', match: (i) => i.kind === 'event' },
  { value: 'console', label: 'Console', match: (i) => i.kind === 'console' || i.kind === 'error' },
  { value: 'network', label: 'Network', match: (i) => i.kind === 'network' },
  { value: 'note', label: 'Notes', match: (i) => i.kind === 'note' },
];

function rowLevel(item: TimelineItem): 'note' | 'error' | 'warn' | null {
  if (item.kind === 'note') return 'note';
  if (item.level === 'error' || item.signals?.includes('error')) return 'error';
  if (item.level === 'warn' || item.signals?.length) return 'warn';
  return null;
}

const ROW_TONE = {
  note: 'bg-primary/6',
  error: '[&_[data-icon]]:text-bad',
  warn: '[&_[data-icon]]:text-warn',
};

const SIGNAL_TEXT = { rage: 'rage', dead: 'dead', error: 'error after' };

interface RowActions {
  seekTo: (ts: number) => void;
  deleteNote: (id: string) => void;
}

/** What happened, its signals and selector, and (when opened) the error or request detail. */
function ActivityBody({ item, open }: { item: TimelineItem; open: boolean }) {
  const expandable = Boolean(item.detail && ['error', 'console', 'network'].includes(item.kind));
  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5 [overflow-wrap:anywhere]">
        {item.text.replace(/^(ERROR |Console (error|warn|log|info|debug): |Note \([^)]*\): )/, '')}
        {(item.signals ?? []).map((sig) => (
          <Badge
            key={sig}
            className={sig === 'error' ? 'bg-bad/10 text-bad' : 'bg-warn/12 text-warn'}
          >
            {SIGNAL_TEXT[sig]}
          </Badge>
        ))}
      </div>
      {item.selector ? (
        <code
          className="block truncate font-mono text-[11.5px] text-muted-foreground"
          title="Selector: search your code for it"
        >
          {item.selector}
        </code>
      ) : null}
      {item.kind === 'note' && item.author ? (
        <span className="text-xs text-muted-foreground">— {item.author}</span>
      ) : null}
      {expandable && open ? (
        <pre className="mt-1 max-h-60 overflow-auto rounded-md bg-muted p-2 font-mono text-[11.5px] whitespace-pre-wrap">
          {item.detail}
        </pre>
      ) : null}
    </>
  );
}

const ActivityRow = memo(function ActivityRow({
  item,
  current,
  actions,
}: {
  item: TimelineItem;
  current: boolean;
  actions: RowActions;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLLIElement>(null);
  const level = rowLevel(item);
  const Icon = KIND_ICON[item.kind];
  useEffect(() => {
    if (current) ref.current?.dispatchEvent(new CustomEvent('anately:current', { bubbles: true }));
  }, [current]);
  return (
    <li
      ref={ref}
      data-current={current || undefined}
      data-kind={item.kind}
      className={cn(
        'grid grid-cols-[46px_18px_minmax(0,1fr)_auto] items-start gap-1.5 border-l-[3px] border-transparent py-1.5 pr-3 pl-2 text-[13px]',
        level && ROW_TONE[level],
        item.kind === 'idle' && 'text-muted-foreground',
        current && 'border-primary bg-primary/10',
      )}
    >
      <button
        type="button"
        data-slot="time"
        title="Play from here"
        className="cursor-pointer border-0 bg-transparent p-0 text-left font-mono text-xs text-muted-foreground hover:text-primary"
        onClick={() => actions.seekTo(item.ts)}
      >
        {clock(item.t)}
      </button>
      <Icon data-icon className="mt-0.5 size-[13px] text-muted-foreground" />
      {/* biome-ignore lint/a11y/useKeyWithClickEvents lint/a11y/noStaticElementInteractions: the time button is the keyboard path */}
      <div
        className="min-w-0 cursor-pointer"
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('code, pre')) return;
          setOpen(!open);
          actions.seekTo(item.ts);
        }}
      >
        <ActivityBody item={item} open={open} />
      </div>
      {item.kind === 'note' && item.id ? (
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Delete note"
          onClick={() => actions.deleteNote(item.id!)}
        >
          <Trash2 />
        </Button>
      ) : (
        <span />
      )}
    </li>
  );
});

/** Index of the latest timeline item at or before the playback position. */
function currentIndex(timeline: TimelineItem[], now: number): number {
  let index = -1;
  for (let i = 0; i < timeline.length; i++) {
    if (timeline[i]!.ts <= now + 50) index = i;
    else break;
  }
  return index;
}

function ActivityList({
  summary,
  filter,
  needle,
  current,
  actions,
  follow,
}: {
  summary: Summary;
  filter: string;
  needle: string;
  current: number;
  actions: RowActions;
  follow: { on: boolean; set: (on: boolean) => void };
}) {
  const list = useRef<HTMLOListElement>(null);
  const match = FILTERS.find((f) => f.value === filter)!.match;
  const items = summary.timeline
    .map((item, index) => ({ item, index }))
    .filter(
      ({ item }) =>
        match(item) &&
        (!needle ||
          `${item.text} ${item.selector ?? ''} ${item.detail ?? ''}`
            .toLowerCase()
            .includes(needle)),
    );
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const onCurrent = (e: Event) => {
      if (!follow.on) return;
      // Scroll the list only: scrollIntoView would scroll the page too.
      const row = (e.target as HTMLElement).getBoundingClientRect();
      const box = el.getBoundingClientRect();
      if (row.top < box.top) el.scrollTop -= box.top - row.top;
      else if (row.bottom > box.bottom) el.scrollTop += row.bottom - box.bottom;
    };
    el.addEventListener('anately:current', onCurrent);
    return () => el.removeEventListener('anately:current', onCurrent);
  }, [follow.on]);
  return (
    <ol
      ref={list}
      aria-label="Activity"
      className="m-0 min-h-0 flex-1 list-none overflow-auto px-0 py-1"
      onWheel={() => follow.set(false)}
    >
      {items.length ? (
        items.map(({ item, index }) => (
          <ActivityRow
            key={`${item.ts}${index}`}
            item={item}
            current={index === current}
            actions={actions}
          />
        ))
      ) : (
        <li className="p-4 text-muted-foreground">
          {needle ? 'Nothing matches.' : 'Nothing of this kind in the session.'}
        </li>
      )}
    </ol>
  );
}

function FilterChips({
  summary,
  filter,
  setFilter,
}: {
  summary: Summary;
  filter: string;
  setFilter: (f: string) => void;
}) {
  const counts = new Map(FILTERS.map((f) => [f.value, summary.timeline.filter(f.match).length]));
  return (
    <div className="flex flex-wrap gap-1 px-3 pb-2">
      {FILTERS.filter((f) => f.value === 'all' || counts.get(f.value)).map((f) => (
        <Button
          key={f.value}
          variant="outline"
          size="xs"
          aria-pressed={filter === f.value}
          className={cn(
            'rounded-full',
            filter === f.value && 'border-primary bg-primary/10 text-primary',
          )}
          onClick={() => setFilter(f.value)}
        >
          {f.label}
          <span className="text-muted-foreground tabular-nums">{counts.get(f.value)}</span>
        </Button>
      ))}
    </div>
  );
}

function NoteForm({ onAdd }: { onAdd: (text: string) => Promise<boolean> }) {
  const [text, setText] = useState('');
  const add = async () => {
    if (text.trim() && (await onAdd(text.trim()))) setText('');
  };
  return (
    <div className="flex items-center gap-2 border-t border-border p-2.5">
      <Bot className="size-3.5 flex-none text-primary" />
      <Input
        placeholder="Add a note at the current time…"
        aria-label="Note"
        maxLength={2000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && void add()}
      />
      <Button variant="ghost" size="sm" onClick={() => void add()}>
        Add
      </Button>
    </div>
  );
}

function ActivityPanel({
  summary,
  current,
  playing,
  actions,
  onAddNote,
}: {
  summary: Summary;
  current: number;
  playing: boolean;
  actions: RowActions;
  onAddNote: (text: string) => Promise<boolean>;
}) {
  const [view, setView] = useState<'activity' | 'transcript'>('activity');
  const [filter, setFilter] = useState('all');
  const [needle, setNeedle] = useState('');
  const [follow, setFollow] = useState(true);
  return (
    <section
      aria-label="Session activity"
      className="flex max-h-[calc(100vh-120px)] min-h-[420px] min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs lg:sticky lg:top-4"
    >
      <div className="flex items-center gap-2 border-b border-border p-2.5">
        <Segmented
          options={[
            { value: 'activity', label: 'Activity' },
            { value: 'transcript', label: 'Agent transcript' },
          ]}
          value={view}
          onChange={setView}
        />
        <span className="flex-1" />
        <CopyButton text={() => summary.transcript} label="Copy transcript" />
      </div>
      {view === 'transcript' ? (
        <pre className="m-0 min-h-0 flex-1 overflow-auto p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
          {summary.transcript}
        </pre>
      ) : (
        <>
          <div className="relative p-3 pb-2">
            <Search className="absolute top-1/2 left-5.5 size-3.5 -translate-y-1/4 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Filter activity"
              aria-label="Filter activity"
              className="pl-8"
              value={needle}
              onChange={(e) => setNeedle(e.target.value.toLowerCase())}
            />
          </div>
          <FilterChips summary={summary} filter={filter} setFilter={setFilter} />
          <ActivityList
            summary={summary}
            filter={filter}
            needle={needle}
            current={current}
            actions={actions}
            follow={{ on: follow && playing, set: setFollow }}
          />
          {!follow && playing ? (
            <Button variant="ghost" size="sm" className="m-1" onClick={() => setFollow(true)}>
              Follow playback
            </Button>
          ) : null}
        </>
      )}
      <NoteForm onAdd={onAddNote} />
    </section>
  );
}

// ── Snapshot ────────────────────────────────────────────

function SnapshotDialog({
  session,
  at,
  onClose,
}: {
  session: string;
  at: number;
  onClose: () => void;
}) {
  const [state, setState] = useState<{ summary?: string; screen?: string; error?: unknown }>({});
  useEffect(() => {
    api
      .get<{ screen: string; summary: string }>(
        `/api/replays/${encodeURIComponent(session)}/snapshot`,
        {
          project: scope().project,
          at: String(at / 1000),
        },
      )
      .then(
        (r) => setState(r),
        (error: unknown) => setState({ error }),
      );
  }, [session, at]);
  return (
    <Dialog open onOpenChange={(open: boolean) => !open && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>What an agent sees at {clock(at)}</DialogTitle>
        </DialogHeader>
        {state.error ? <ErrorState error={state.error} /> : null}
        {!state.error && state.screen === undefined ? (
          <Loading label="Reading the screen" rows={4} />
        ) : null}
        {state.screen !== undefined ? (
          <>
            <p className="m-0 text-[13px] text-muted-foreground">{state.summary}</p>
            <pre className="m-0 max-h-[60vh] overflow-auto rounded-lg bg-muted p-3 font-mono text-xs whitespace-pre-wrap">
              {state.screen}
            </pre>
            <div className="flex justify-end">
              <CopyButton text={state.screen} label="Copy" />
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

// ── Page ────────────────────────────────────────────────

interface ShortcutTarget {
  p: Playback;
  onFullscreen: () => void;
  onSnapshot: () => void;
}

const SHORTCUTS: Record<string, (t: ShortcutTarget) => void> = {
  ' ': (t) => t.p.setPlaying(!t.p.playing),
  k: (t) => t.p.setPlaying(!t.p.playing),
  ArrowRight: (t) => t.p.seek(t.p.current() + 5000),
  l: (t) => t.p.seek(t.p.current() + 5000),
  ArrowLeft: (t) => t.p.seek(t.p.current() - 5000),
  j: (t) => t.p.seek(t.p.current() - 5000),
  f: (t) => t.onFullscreen(),
  a: (t) => t.onSnapshot(),
};

/** Space/k play, ←/→ (j/l) five seconds, f fullscreen, a agent view. Typing in a field is left alone. */
function useShortcuts(p: Playback, onFullscreen: () => void, onSnapshot: () => void) {
  const latest = useRef({ p, onFullscreen, onSnapshot });
  latest.current = { p, onFullscreen, onSnapshot };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing =
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable;
      const action = SHORTCUTS[e.key];
      if (typing || e.metaKey || e.ctrlKey || e.altKey || !action) return;
      e.preventDefault();
      action(latest.current);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
}

function Player({
  session,
  route,
  events,
  summary,
  loadSummary,
}: {
  session: string;
  route: Route;
  events: eventWithTime[];
  summary: Summary;
  loadSummary: () => Promise<void>;
}) {
  const project = scope().project;
  const frame = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const deepLink = Number(route.params.get('t'));
  const p = usePlayback(events, frame, (start) => {
    if (!(Number.isFinite(deepLink) && deepLink > 0)) return 0;
    toast(`Opened at ${clock(deepLink)}`);
    return Math.max(0, summary.startedAt + deepLink - start);
  });
  const [snapshotAt, setSnapshotAt] = useState<number | null>(null);
  /** Transcript time (what agents and links use) for the current playback position. */
  const transcriptTime = () => p.start + p.current() - summary.startedAt;
  const openSnapshot = () => setSnapshotAt(Math.round(transcriptTime()));
  const fullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void panel.current?.requestFullscreen?.();
  };
  useShortcuts(p, fullscreen, openSnapshot);

  const seekRef = useRef(p.seek);
  seekRef.current = p.seek;
  const startRef = useRef(p.start);
  startRef.current = p.start;
  const notes = `/api/replays/${encodeURIComponent(session)}/notes`;
  const actions = useMemo<RowActions>(
    () => ({
      seekTo: (ts) => seekRef.current(ts - startRef.current - 300),
      deleteNote: (id) =>
        void api
          .delete(`${notes}/${encodeURIComponent(id)}`, { project })
          .then(loadSummary)
          .catch((err: unknown) =>
            toast(err instanceof Error ? err.message : 'Could not delete the note', 'error'),
          ),
    }),
    [notes, project, loadSummary],
  );
  const addNote = async (text: string) => {
    try {
      await api.post(
        notes,
        { at: Math.round(transcriptTime()), text, author: 'dashboard' },
        { project },
      );
      await loadSummary();
      toast('Note added');
      return true;
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not add the note', 'error');
      return false;
    }
  };
  const linkAtNow = () =>
    `${location.origin}${location.pathname}${href(`replays/${session}`, { t: String(Math.round(transcriptTime())) })}`;
  const agentPrompt = () =>
    `Using the Anately MCP tools, read session ${session} with summarise_replay, then use replay_snapshot at ${clock(transcriptTime())} to see what was on screen. Tell me what went wrong and where in the code to fix it.`;

  return (
    <>
      <PlayerHeader
        summary={summary}
        session={session}
        linkAtNow={linkAtNow}
        agentPrompt={agentPrompt}
      />
      <StatsRow st={summary.stats} />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]">
        <PlayerPanel
          events={events}
          summary={summary}
          playback={{ frame, p }}
          panel={panel}
          onSnapshot={openSnapshot}
        />
        <ActivityPanel
          summary={summary}
          current={currentIndex(summary.timeline, p.start + p.offset)}
          playing={p.playing}
          actions={actions}
          onAddNote={addNote}
        />
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Shortcuts: space play/pause · ←/→ 5 seconds · f fullscreen · a what an agent sees
      </p>
      {snapshotAt !== null ? (
        <SnapshotDialog session={session} at={snapshotAt} onClose={() => setSnapshotAt(null)} />
      ) : null}
    </>
  );
}

export function ReplayPlayer({ session, route }: { session: string; route: Route }) {
  const { events, summary, error, loadSummary } = usePlayerData(session);
  if (error) return <ErrorState error={error} />;
  if (!events || !summary) return <Loading label="Loading recording" />;
  if (events.length < 2)
    return (
      <>
        <PageHeader title="Session replay" description={session} />
        <Empty message="This recording has no playable events yet." />
      </>
    );
  return (
    <Player
      session={session}
      route={route}
      events={events}
      summary={summary}
      loadSummary={loadSummary}
    />
  );
}
