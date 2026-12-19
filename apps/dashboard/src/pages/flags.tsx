/**
 * Feature flags: list, create and edit.
 */

import type { FlagDefinition } from '@anately/core/flags';
import { Flag, Plus } from 'lucide-react';
import { type FormEvent, type ReactNode, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useApi } from '@/lib/use-api';
import { api } from '../api.ts';
import {
  CopyButton,
  Empty,
  ErrorState,
  Field,
  Loading,
  Meter,
  PageHeader,
  Panel,
} from '../components/blocks.tsx';
import { toast } from '../components/ui.ts';
import { go, href, type Route, scope } from '../state.ts';

/** The PUT body for a flag: every field, so a save never drops one. */
function flagBody(project: string | undefined, f: Omit<FlagDefinition, 'key'>) {
  return {
    project,
    description: f.description || undefined,
    enabled: f.enabled,
    rollout: f.rollout,
    variants: f.variants?.length ? f.variants : undefined,
    rules: f.rules ?? [],
  };
}

/** "control:50, test:50" → variants; empty → none (a plain on/off flag). */
function parseVariants(text: string): { key: string; weight: number }[] {
  if (!text.trim()) return [];
  return text.split(',').map((part) => {
    const [k, w] = part.trim().split(':');
    return { key: k!.trim(), weight: Number(w ?? 1) };
  });
}

function FlagEditor({ flag }: { flag: FlagDefinition | null }) {
  const [key, setKey] = useState(flag?.key ?? '');
  const [description, setDescription] = useState(flag?.description ?? '');
  const [enabled, setEnabled] = useState(flag?.enabled ?? true);
  const [rollout, setRollout] = useState(flag?.rollout ?? 100);
  const [variants, setVariants] = useState(
    (flag?.variants ?? []).map((v) => `${v.key}:${v.weight}`).join(', '),
  );
  const [rules, setRules] = useState(
    flag?.rules?.length ? JSON.stringify(flag.rules, null, 2) : '',
  );
  const [error, setError] = useState<unknown>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const body = flagBody(scope().project, {
        description,
        enabled,
        rollout,
        variants: parseVariants(variants),
        rules: rules.trim() ? JSON.parse(rules) : [],
      });
      await api.put(`/api/flags/${encodeURIComponent(key)}`, body);
      toast(flag ? 'Flag saved' : 'Flag created');
      go('flags');
    } catch (err) {
      setError(err);
    }
  };

  return (
    <form className="grid max-w-2xl gap-4" onSubmit={submit}>
      <Field label="Key">
        <Input
          required
          pattern="[A-Za-z0-9][A-Za-z0-9_.-]*"
          disabled={Boolean(flag)}
          placeholder="new-checkout"
          value={key}
          onChange={(e) => setKey(e.target.value)}
        />
      </Field>
      <Field label="Description">
        <Input
          placeholder="What this flag controls"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </Field>
      {/* biome-ignore lint/a11y/noLabelWithoutControl: the Switch renders the control inside */}
      <label className="flex w-fit cursor-pointer items-center gap-2.5 text-[13px] font-semibold">
        <Switch checked={enabled} onCheckedChange={setEnabled} />
        Enabled
      </label>
      <Field label="Rollout">
        <div className="flex items-center gap-3">
          <input
            type="range"
            data-slot="range"
            min={0}
            max={100}
            step={1}
            value={rollout}
            onChange={(e) => setRollout(Number(e.target.value))}
            aria-label="Rollout"
            className="w-full accent-primary"
          />
          <output className="w-11 text-right font-mono text-[13px] tabular-nums">{rollout}%</output>
        </div>
      </Field>
      <Field label="Variants">
        <Input
          placeholder="control:50, test:50 (leave empty for on/off)"
          value={variants}
          onChange={(e) => setVariants(e.target.value)}
        />
      </Field>
      <Field label="Targeting rules (JSON, first match wins)">
        <Textarea
          rows={5}
          spellCheck={false}
          className="font-mono text-xs"
          placeholder='[{"conditions":[{"property":"person.plan","value":"pro"}],"rollout":100}]'
          value={rules}
          onChange={(e) => setRules(e.target.value)}
        />
      </Field>
      {error ? <ErrorState error={error} /> : null}
      <div>
        <Button type="submit">{flag ? 'Save changes' : 'Create flag'}</Button>
      </div>
    </form>
  );
}

function FlagDetail({ flagKey }: { flagKey: string }) {
  const { data, error } = useApi<{ flag: FlagDefinition }>(
    `/api/flags/${encodeURIComponent(flagKey)}`,
    { project: scope().project },
  );
  return (
    <>
      <PageHeader
        title={flagKey}
        description='Read it in code with anately.flag(key): "on", a variant key, or null.'
        actions={<CopyButton text={`anately.flag('${flagKey}')`} label="Copy code" />}
      />
      {error ? (
        <ErrorState error={error} />
      ) : data ? (
        <Panel title="Definition" Icon={Flag}>
          <FlagEditor flag={data.flag} />
        </Panel>
      ) : (
        <Loading label="Loading flag" />
      )}
    </>
  );
}

const newFlagButton = (
  <Button render={<a href={href('flags/new')} />} nativeButton={false}>
    <Plus />
    New flag
  </Button>
);

function FlagRow({ flag, onChanged }: { flag: FlagDefinition; onChanged: () => void }) {
  const [enabled, setEnabled] = useState(flag.enabled);
  const toggle = async (on: boolean) => {
    setEnabled(on);
    try {
      await api.put(
        `/api/flags/${encodeURIComponent(flag.key)}`,
        flagBody(scope().project, { ...flag, enabled: on }),
      );
      toast(`${flag.key} turned ${on ? 'on' : 'off'}`);
    } catch (err) {
      setEnabled(!on);
      toast(err instanceof Error ? err.message : String(err), 'error');
    }
    onChanged();
  };
  const variants = flag.variants?.length ? flag.variants.map((v) => v.key) : ['on', 'off'];
  return (
    <TableRow>
      <TableCell>
        <a
          href={href(`flags/${encodeURIComponent(flag.key)}`)}
          className="grid text-foreground no-underline hover:no-underline"
        >
          <span className="font-mono text-[13px] font-semibold text-primary">{flag.key}</span>
          {flag.description ? (
            <span className="text-xs text-muted-foreground">{flag.description}</span>
          ) : null}
        </a>
      </TableCell>
      <TableCell>
        <Switch
          checked={enabled}
          onCheckedChange={toggle}
          aria-label={`${flag.key} enabled`}
          title={enabled ? 'On: click to turn off' : 'Off: click to turn on'}
        />
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-2.5">
          <Meter value={enabled ? flag.rollout / 100 : 0} className="w-24" />
          <span className="font-mono text-xs tabular-nums">{flag.rollout}%</span>
        </div>
      </TableCell>
      <TableCell>
        <span className="flex flex-wrap gap-1">
          {variants.map((v) => (
            <Badge key={v} variant="secondary" className="font-mono">
              {v}
            </Badge>
          ))}
        </span>
      </TableCell>
      <TableCell>
        {flag.rules?.length ? (
          <Badge variant="outline">
            {flag.rules.length} {flag.rules.length === 1 ? 'rule' : 'rules'}
          </Badge>
        ) : (
          <span className="text-muted-foreground">Everyone</span>
        )}
      </TableCell>
    </TableRow>
  );
}

function FlagList() {
  const { data, error, reload } = useApi<{ flags: FlagDefinition[] }>('/api/flags', {
    project: scope().project,
  });
  let body: ReactNode;
  if (error) body = <ErrorState error={error} />;
  else if (!data) body = <Loading label="Loading flags" />;
  else if (!data.flags.length)
    body = (
      <Empty
        Icon={Flag}
        title="No flags yet"
        message="Create one here, or ask your agent to use the save_flag tool."
        action={newFlagButton}
      />
    );
  else {
    const on = data.flags.filter((f) => f.enabled).length;
    body = (
      <Panel
        title={`${data.flags.length} ${data.flags.length === 1 ? 'flag' : 'flags'}`}
        subtitle={`${on} on, ${data.flags.length - on} off`}
        Icon={Flag}
      >
        <Table>
          <TableHeader>
            <TableRow>
              {['Flag', 'Enabled', 'Rollout', 'Variants', 'Targeting'].map((h) => (
                <TableHead key={h}>{h}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.flags.map((f) => (
              <FlagRow key={f.key} flag={f} onChanged={reload} />
            ))}
          </TableBody>
        </Table>
      </Panel>
    );
  }
  return (
    <>
      <PageHeader
        title="Flags"
        description="Feature flags, evaluated in your Worker. Assignment is stable per device."
        actions={newFlagButton}
      />
      {body}
    </>
  );
}

export function FlagsPage({ route }: { route: Route }) {
  const target = route.rest[0];
  if (target === 'new')
    return (
      <>
        <PageHeader
          title="New flag"
          description="Ship code dark, then roll it out by percentage or to people who match a rule."
        />
        <Panel title="Definition" Icon={Flag}>
          <FlagEditor flag={null} />
        </Panel>
      </>
    );
  if (target) return <FlagDetail key={target} flagKey={target} />;
  return <FlagList />;
}
