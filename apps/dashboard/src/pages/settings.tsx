/**
 * Settings: install snippets, agent setup, projects and this deployment.
 */

import { LogOut, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useApi } from "@/lib/use-api";
import { CodeBlock, CopyButton, ErrorState, Loading, PageHeader } from "../components/blocks.tsx";
import { Section } from "../components/report.tsx";
import { config, href, prefs, scope } from "../state.ts";
import type { Site } from "./add-site.tsx";

interface Health {
	version: string;
	latest?: string | null;
	upgradeAvailable?: boolean;
	upgradeCommand?: string;
	store: string;
	replay: boolean;
	freshnessSeconds: number;
}

function Projects({ projects }: { projects: Site[] }) {
	return (
		<Section
			title="Sites"
			className="mt-0"
			actions={
				<Button render={<a href={href("add-site")} />} nativeButton={false} variant="outline" size="sm">
					<Plus />
					Add a site
				</Button>
			}
		>
			<Table>
				<TableHeader>
					<TableRow>
						<TableHead>Site</TableHead>
						<TableHead>Site ID</TableHead>
						<TableHead>Allowed origins</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{projects.map((p) => (
						<TableRow key={p.id}>
							<TableCell className="whitespace-normal">
								<div className="font-medium">{p.name}</div>
								<code className="text-xs text-muted-foreground">{p.id}</code>
							</TableCell>
							<TableCell>
								<div className="flex items-center gap-1">
									<code className="text-xs">{p.uuid}</code>
									<CopyButton text={p.uuid} label="" />
								</div>
							</TableCell>
							<TableCell className="whitespace-normal">
								{p.allowedOrigins.join(", ") || <span className="text-muted-foreground">Any</span>}
							</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
		</Section>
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
		<Section title="This deployment" className="mt-0">
			{health.upgradeAvailable && health.latest ? (
				<p className="m-0 mb-3 rounded-lg bg-secondary px-3 py-2 text-secondary-foreground">
					Anately {health.latest} is available. Run{" "}
					<code>{health.upgradeCommand ?? "npx anately-cli@latest upgrade"}</code> in your project.
				</p>
			) : null}
			<dl className="m-0 grid grid-cols-[max-content_1fr] items-center gap-x-6 gap-y-2.5">
				<Prop label="Version">{behind ? `${health.version} (latest ${health.latest})` : health.version}</Prop>
				<Prop label="Event store">
					{health.store === "lake"
						? `Iceberg lake (data appears after about ${Math.round(health.freshnessSeconds / 60)} min)`
						: "D1 (real time)"}
				</Prop>
				<Prop label="Session replay">{health.replay ? "Enabled" : "Disabled (no R2 bucket)"}</Prop>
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
		</Section>
	);
}

const text = "m-0 mb-3 text-muted-foreground";

function Install() {
	const site = scope().project ?? "your-site";
	const host = `${location.origin}${config.base}`;
	return (
		<Section title="Install on a site" className="mt-0">
			<p className={text}>
				Add this to the &lt;head&gt; of every page. Pageviews, clicks, errors and web vitals are captured
				automatically.
			</p>
			<CodeBlock code={`<script defer src="${config.eventUrl || host}/s.js" data-site="${site}"></script>`} />
			<p className={`${text} mt-4`}>Then track what matters:</p>
			<CodeBlock
				code={`anately.capture('signup_completed', { plan: 'pro' });\nanately.identify(user.id, { plan: user.plan });`}
			/>
		</Section>
	);
}

function ConnectAgent() {
	const host = `${location.origin}${config.base}`;
	return (
		<Section title="Connect an agent" className="mt-0">
			<p className={text}>
				In a project set up with anately init, agents already have the MCP server. Elsewhere, add it by URL with
				your key:
			</p>
			<CodeBlock
				code={`claude mcp add --transport http anately ${host}/mcp \\\n  --header "Authorization: Bearer $ANATELY_API_KEY"`}
			/>
			<p className={`${text} mt-4`}>Agent instructions for this deployment:</p>
			<CodeBlock code={`${host}/llms.txt`} />
		</Section>
	);
}

export function SettingsPage() {
	const health = useApi<Health>("/health");
	const projects = useApi<{ projects: Site[] }>("/api/projects");
	const error = health.error ?? projects.error;
	return (
		<>
			<PageHeader
				title="Settings"
				description="Your sites, how to install Anately on them, and this deployment."
			/>
			{error ? (
				<ErrorState error={error} />
			) : !health.data || !projects.data ? (
				<Loading />
			) : (
				<div className="mt-11 grid items-start gap-x-12 gap-y-11 lg:grid-cols-2">
					<Projects projects={projects.data.projects} />
					<div className="grid gap-11">
						<Install />
						<ConnectAgent />
						<Deployment health={health.data} />
					</div>
				</div>
			)}
		</>
	);
}
