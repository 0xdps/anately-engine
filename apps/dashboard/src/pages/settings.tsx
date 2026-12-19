/**
 * Settings: install snippets, agent setup, projects and this deployment.
 */

import { Bot, Code, Layers, LogOut, Plus, Zap } from 'lucide-react';
import { type FormEvent, type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useApi } from '@/lib/use-api';
import { api } from '../api.ts';
import { CodeBlock, ErrorState, Loading, PageHeader, Panel } from '../components/blocks.tsx';
import { toast } from '../components/ui.ts';
import { dateTime } from '../format.ts';
import { config, prefs, scope } from '../state.ts';

interface Health {
  version: string;
  latest?: string | null;
  upgradeAvailable?: boolean;
  upgradeCommand?: string;
  store: string;
  replay: boolean;
  freshnessSeconds: number;
}

interface Project {
  id: string;
  name: string;
  createdAt: number;
  allowedOrigins: string[];
}

function AddProject() {
  const [id, setId] = useState('');
  const [error, setError] = useState<unknown>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/api/projects', { id });
      toast(`Project ${id} added`);
      // The shell loads the project list once; reload so the switcher has the new one.
      location.reload();
    } catch (err) {
      setError(err);
    }
  };
  return (
    <form className="mt-3 grid gap-2" onSubmit={submit}>
      <div className="flex gap-2">
        <Input
          required
          placeholder="acme-docs"
          pattern="[a-z0-9][a-z0-9_-]*"
          aria-label="Project id"
          className="max-w-56"
          value={id}
          onChange={(e) => setId(e.target.value)}
        />
        <Button type="submit" variant="outline">
          <Plus />
          Add project
        </Button>
      </div>
      {error ? <ErrorState error={error} /> : null}
    </form>
  );
}

function Projects({ projects }: { projects: Project[] }) {
  return (
    <Panel title="Projects" Icon={Layers}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Project</TableHead>
            <TableHead>Created</TableHead>
            <TableHead>Allowed origins</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {projects.map((p) => (
            <TableRow key={p.id}>
              <TableCell>
                <code>{p.id}</code>
              </TableCell>
              <TableCell>{dateTime(p.createdAt)}</TableCell>
              <TableCell className="whitespace-normal">
                {p.allowedOrigins.join(', ') || <span className="text-muted-foreground">Any</span>}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <AddProject />
    </Panel>
  );
}

function Prop({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="m-0">{children}</dd>
    </>
  );
}

function Deployment({ health }: { health: Health }) {
  const behind = health.latest && health.latest !== health.version;
  return (
    <Panel title="This deployment" Icon={Zap}>
      {health.upgradeAvailable && health.latest ? (
        <p className="m-0 mb-3 rounded-lg bg-secondary px-3 py-2 text-secondary-foreground">
          Anately {health.latest} is available. Run{' '}
          <code>{health.upgradeCommand ?? 'npx anately-cli@latest upgrade'}</code> in your project.
        </p>
      ) : null}
      <dl className="m-0 grid grid-cols-[max-content_1fr] items-center gap-x-6 gap-y-2.5">
        <Prop label="Version">
          {behind ? `${health.version} (latest ${health.latest})` : health.version}
        </Prop>
        <Prop label="Event store">
          {health.store === 'lake'
            ? `Iceberg lake (data appears after about ${Math.round(health.freshnessSeconds / 60)} min)`
            : 'D1 (real time)'}
        </Prop>
        <Prop label="Session replay">{health.replay ? 'Enabled' : 'Disabled (no R2 bucket)'}</Prop>
        <Prop label="Signed in with">
          <Button
            variant="ghost"
            size="sm"
            className="-ml-2.5"
            onClick={() => {
              prefs.key = null;
              location.reload();
            }}
          >
            <LogOut />
            Forget this key
          </Button>
        </Prop>
      </dl>
    </Panel>
  );
}

function Lower() {
  const health = useApi<Health>('/health');
  const projects = useApi<{ projects: Project[] }>('/api/projects');
  const error = health.error ?? projects.error;
  if (error) return <ErrorState error={error} />;
  if (!health.data || !projects.data) return <Loading />;
  return (
    <div className="grid items-start gap-x-4 lg:grid-cols-2">
      <Projects projects={projects.data.projects} />
      <Deployment health={health.data} />
    </div>
  );
}

const text = 'm-0 mb-3 text-muted-foreground';

export function SettingsPage() {
  const project = scope().project ?? 'your-project';
  const host = `${location.origin}${config.base}`;
  return (
    <>
      <PageHeader
        title="Settings"
        description="Install Anately on a site, connect an agent, manage projects."
      />
      <div className="grid items-start gap-x-4 lg:grid-cols-2">
        <Panel title="Install on a site" Icon={Code}>
          <p className={text}>
            Add this to the &lt;head&gt; of every page. Pageviews, clicks, errors and web vitals are
            captured automatically.
          </p>
          <CodeBlock
            code={`<script defer src="${host}/s.js" data-project="${project}"></script>`}
          />
          <p className={`${text} mt-4`}>Then track what matters:</p>
          <CodeBlock
            code={`anately.capture('signup_completed', { plan: 'pro' });\nanately.identify(user.id, { plan: user.plan });`}
          />
        </Panel>
        <Panel title="Connect an agent" Icon={Bot}>
          <p className={text}>
            In a project set up with anately init, agents already have the MCP server. Elsewhere,
            add it by URL with your key:
          </p>
          <CodeBlock
            code={`claude mcp add --transport http anately ${host}/mcp \\\n  --header "Authorization: Bearer $ANATELY_API_KEY"`}
          />
          <p className={`${text} mt-4`}>Agent instructions for this deployment:</p>
          <CodeBlock code={`${host}/llms.txt`} />
        </Panel>
      </div>
      <Lower />
    </>
  );
}
