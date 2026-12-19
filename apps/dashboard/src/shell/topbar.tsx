import { ChevronRight, Eye, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { dateRangeControl } from '../components/date-range.ts';
import { config, href, type Route } from '../state.ts';
import { Legacy } from './legacy.tsx';
import { pageFor } from './pages.ts';

function Crumbs({ route }: { route: Route }) {
  const page = pageFor(route);
  const sub = route.rest[0];
  const subLabel = !sub
    ? null
    : route.page === 'insights' && sub === 'new'
      ? 'New analysis'
      : route.page === 'reports'
        ? sub[0]!.toUpperCase() + sub.slice(1)
        : sub;
  return (
    <div className="flex min-w-0 items-center gap-2 text-[13.5px] font-medium text-muted-foreground">
      <span className="grid size-7 shrink-0 place-items-center rounded-md border border-border bg-card text-primary shadow-xs">
        <page.Icon className="size-4" />
      </span>
      {sub ? (
        <a
          href={href(route.page === 'web' ? 'reports' : route.page)}
          className="text-muted-foreground no-underline hover:text-foreground hover:no-underline"
        >
          {page.label}
        </a>
      ) : (
        <span className="truncate font-semibold text-foreground">{page.label}</span>
      )}
      {subLabel ? (
        <>
          <ChevronRight className="size-3.5 shrink-0" />
          <span className="truncate font-semibold text-foreground" title={subLabel}>
            {subLabel}
          </span>
        </>
      ) : null}
    </div>
  );
}

export function Topbar({
  route,
  hash,
  showSql,
  onShowSql,
  onCompareChange,
}: {
  route: Route;
  hash: string;
  showSql: boolean;
  onShowSql: (on: boolean) => void;
  onCompareChange: () => void;
}) {
  return (
    <div className="sticky top-0 z-20 flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-border bg-background/85 px-4 py-2.5 backdrop-blur-md backdrop-saturate-150 md:px-8">
      <Crumbs route={route} />
      <div className="flex items-center gap-2.5">
        <Legacy key={hash} render={() => dateRangeControl(route, onCompareChange)} />
        {/* biome-ignore lint/a11y/noLabelWithoutControl: the Switch renders the control inside */}
        <label
          className="sql-switch flex cursor-pointer items-center gap-2 text-[13px] font-semibold text-muted-foreground"
          title="Show the SQL behind every panel (press s)"
        >
          <Switch checked={showSql} onCheckedChange={onShowSql} />
          SQL
        </label>
      </div>
    </div>
  );
}

const bannerClass =
  'mx-4 mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-secondary px-4 py-2.5 text-[13.5px] text-secondary-foreground md:mx-8 [&_code]:rounded [&_code]:bg-card [&_code]:px-1.5 [&_code]:py-0.5';

export interface Upgrade {
  version: string;
  latest: string;
  command: string;
}

export function Banner({ upgrade, onDismiss }: { upgrade: Upgrade | null; onDismiss: () => void }) {
  if (config.demo)
    return (
      <div className={bannerClass} role="status">
        <Eye className="size-4 shrink-0" />
        <p className="m-0 flex-1">
          A read-only demo with sample data from a made-up writing app. Your own Anately runs in
          your Cloudflare account: <code>npx anately-cli init</code>
        </p>
        <Button size="sm" render={<a href="/docs/getting-started/" target="_top" />}>
          Get started
        </Button>
      </div>
    );
  if (!upgrade) return null;
  return (
    <div className={bannerClass} role="status">
      <Zap className="size-4 shrink-0" />
      <p className="m-0 flex-1">
        Anately {upgrade.latest} is available (this deployment is {upgrade.version}). Run{' '}
        <code>{upgrade.command}</code> in your project to upgrade.
      </p>
      <Button size="sm" variant="ghost" onClick={onDismiss}>
        Dismiss
      </Button>
    </div>
  );
}
