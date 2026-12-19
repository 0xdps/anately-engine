/**
 * Add a site, in three steps: its website, its name, slug and icon, then the snippet to install.
 * The server makes the UUID. Shown full page as the first thing on a new install, and from the
 * site switcher after that. Data: `POST /api/sites`.
 */

import { ArrowRight, Bot } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { api } from "../api.ts";
import { CodeBlock, CopyButton, ErrorState, Field, Segmented } from "../components/blocks.tsx";
import { prefs, type Route } from "../state.ts";

export interface Site {
	id: string;
	uuid: string;
	name: string;
	website: string | null;
	icon: string | null;
	allowedOrigins: string[];
	createdAt: number;
}

interface Created {
	site: Site;
	snippet: string;
}

type IconKind = "favicon" | "upload" | "letter";

const ICON_TYPES = ["image/png", "image/jpeg", "image/webp", "image/x-icon", "image/vnd.microsoft.icon"];
const ICON_MAX_BYTES = 64 * 1024;

/** The URL a person typed, or null if it isn't a web address. */
function parseWebsite(text: string): URL | null {
	try {
		const url = new URL(/:\/\//.test(text) ? text : `https://${text}`);
		return url.protocol === "http:" || url.protocol === "https:" ? url : null;
	} catch {
		return null;
	}
}

/** Same rule the server uses to name a site from its host. */
const slugOf = (host: string) =>
	host
		.replace(/^www\./, "")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");

function readDataUrl(file: File): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result));
		reader.onerror = () => reject(reader.error);
		reader.readAsDataURL(file);
	});
}

function Card({ step, title, lead, children }: { step: number; title: string; lead: ReactNode; children: ReactNode }) {
	return (
		<div className="mx-auto w-full max-w-[560px] rounded-2xl border border-border bg-card p-8 shadow-sm">
			<div className="mb-6 flex gap-1.5" aria-hidden="true">
				{[1, 2, 3].map((n) => (
					<i key={n} className={cn("h-[3px] flex-1 rounded-full bg-border", n <= step && "bg-foreground")} />
				))}
			</div>
			<h1 className="m-0 mb-1 text-2xl font-semibold tracking-tight">{title}</h1>
			<p className="m-0 mb-6 text-muted-foreground">{lead}</p>
			{children}
		</div>
	);
}

function WebsiteStep({
	website,
	onChange,
	onNext,
}: {
	website: string;
	onChange: (v: string) => void;
	onNext: () => void;
}) {
	const ok = !!parseWebsite(website);
	return (
		<Card step={1} title="Add a site" lead="Paste the address of the website you want to track.">
			<form
				onSubmit={(e) => {
					e.preventDefault();
					if (ok) onNext();
				}}
			>
				<Field label="Website">
					<Input
						autoFocus
						placeholder="https://inkwell.example"
						value={website}
						onChange={(e) => onChange(e.target.value)}
					/>
				</Field>
				<p className="mt-1.5 mb-0 text-[12.5px] text-muted-foreground">
					The name, slug and icon are filled in from this.
				</p>
				<div className="mt-6 flex justify-end">
					<Button type="submit" disabled={!ok}>
						Continue <ArrowRight />
					</Button>
				</div>
			</form>
		</Card>
	);
}

function DetailsStep({ url, onBack, onCreated }: { url: URL; onBack: () => void; onCreated: (c: Created) => void }) {
	const [name, setName] = useState(url.hostname.replace(/^www\./, ""));
	const [slug, setSlug] = useState(slugOf(url.hostname));
	const [kind, setKind] = useState<IconKind>(url.protocol === "https:" ? "favicon" : "letter");
	const [upload, setUpload] = useState<string | null>(null);
	const [broken, setBroken] = useState(false);
	const [error, setError] = useState<unknown>(null);
	const [busy, setBusy] = useState(false);

	const pick = async (file: File | undefined) => {
		if (!file) return;
		if (!ICON_TYPES.includes(file.type) || file.size > ICON_MAX_BYTES) {
			setError(new Error("The icon must be a PNG, JPEG, WebP or ICO image of up to 64 KB. SVG is not accepted."));
			return;
		}
		setError(null);
		setUpload(await readDataUrl(file));
	};

	const icon = broken ? null : kind === "favicon" ? `${url.origin}/favicon.ico` : kind === "upload" ? upload : null;
	const submit = async () => {
		setBusy(true);
		setError(null);
		try {
			onCreated(
				await api.post<Created>("/api/sites", {
					website: url.origin,
					name,
					slug,
					icon: icon ?? undefined,
				}),
			);
		} catch (err) {
			setError(err);
			setBusy(false);
		}
	};

	return (
		<Card step={2} title="Name your site" lead="The name and icon can change later. The slug can't.">
			<div className="grid gap-4.5">
				<Field label="Name">
					<Input value={name} onChange={(e) => setName(e.target.value)} />
				</Field>
				<div>
					<Field label="Slug">
						<Input
							className="font-mono text-[13px]"
							value={slug}
							onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""))}
						/>
					</Field>
					<p className="mt-1.5 mb-0 text-[12.5px] text-muted-foreground">
						Lowercase letters, digits, “-” and “_”. Fixed once the site exists. Its tracking ID, a UUID, is
						created for you.
					</p>
				</div>
				<div>
					<div className="mb-1.5 text-[13px] font-semibold">Icon</div>
					<div className="flex items-center gap-3.5">
						<span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl border border-border bg-muted text-xl font-semibold">
							{icon && !broken ? (
								<img
									src={icon}
									alt=""
									onError={() => setBroken(true)}
									className="size-full object-contain"
								/>
							) : (
								(name[0] ?? "?").toUpperCase()
							)}
						</span>
						<div className="grid gap-1.5">
							<Segmented<IconKind>
								value={kind}
								onChange={(k) => {
									setBroken(false);
									setKind(k);
								}}
								options={[
									{ value: "favicon", label: "Site's favicon" },
									{ value: "upload", label: "Upload" },
									{ value: "letter", label: "Letter" },
								]}
							/>
							{kind === "upload" ? (
								<input
									type="file"
									accept={ICON_TYPES.join(",")}
									onChange={(e) => void pick(e.target.files?.[0])}
									className="text-[12.5px]"
								/>
							) : null}
						</div>
					</div>
				</div>
				{error ? <ErrorState error={error} /> : null}
			</div>
			<div className="mt-6 flex items-center justify-between">
				<Button variant="ghost" onClick={onBack}>
					Back
				</Button>
				<Button disabled={busy || !slug || !name} onClick={submit}>
					Create site <ArrowRight />
				</Button>
			</div>
		</Card>
	);
}

/** Polls until the site has an event, so the page can say it works. */
function useFirstEvent(slug: string): boolean {
	const [seen, setSeen] = useState(false);
	useEffect(() => {
		if (seen) return;
		const timer = setInterval(() => {
			api.get<{ events: unknown[] }>("/api/events", { project: slug, days: 1 })
				.then((r) => setSeen(r.events.length > 0))
				.catch(() => {});
		}, 3000);
		return () => clearInterval(timer);
	}, [slug, seen]);
	return seen;
}

function InstallStep({ created }: { created: Created }) {
	const { site, snippet } = created;
	const seen = useFirstEvent(site.id);
	const prompt = `Add Anately analytics to this project. Put this in the <head> of every page:\n\n${snippet}\n\nThen track signups and purchases with data-anately-event="signup" on the button, or anately.track("signup", { plan }) in code.`;
	const open = () => {
		prefs.project = site.id;
		location.hash = `#/overview?project=${encodeURIComponent(site.id)}`;
		location.reload();
	};
	return (
		<Card
			step={3}
			title="Install the tracker"
			lead={
				<>
					Add this to the &lt;head&gt; of <b className="text-foreground">{site.website}</b>. Pageviews, clicks
					and errors are tracked automatically.
				</>
			}
		>
			<div className="grid grid-cols-[minmax(0,1fr)] gap-4">
				<Field label="Site ID">
					<div className="flex items-center gap-2 rounded-lg border border-border bg-muted/50 py-1.5 pr-1.5 pl-3 font-mono text-[13px]">
						<span className="min-w-0 flex-1 truncate">{site.uuid}</span>
						<CopyButton text={site.uuid} />
					</div>
				</Field>
				<CodeBlock code={snippet} />
				<div>
					<div className="mb-1.5 text-[13px] font-semibold">Track an event, no JavaScript needed</div>
					<CodeBlock
						code={`<button data-anately-event="signup" data-anately-prop-plan="pro">Sign up</button>\n\n// or from code\nanately.track("signup", { plan: "pro" })`}
					/>
				</div>
				<div
					role="status"
					className={cn(
						"flex items-center gap-2.5 rounded-lg border px-4 py-3 text-sm",
						seen ? "border-border bg-muted/50" : "border-dashed border-input text-muted-foreground",
					)}
				>
					<span
						className={cn("size-2 rounded-full bg-muted-foreground", seen ? "bg-good" : "animate-pulse")}
					/>
					{seen ? <b>Receiving events.</b> : "Waiting for the first event. Open your site to send one."}
				</div>
			</div>
			<div className="mt-6 flex items-center justify-between">
				<CopyButton text={prompt} label="Copy prompt for your agent" Icon={Bot} />
				<Button onClick={open}>Go to Overview</Button>
			</div>
		</Card>
	);
}

/** The whole flow. `first` is the empty install: no sidebar around it. */
export function AddSite({ first }: { first?: boolean }) {
	const [website, setWebsite] = useState("");
	const [step, setStep] = useState<1 | 2>(1);
	const [created, setCreated] = useState<Created | null>(null);
	const url = parseWebsite(website);
	return (
		<div className={cn("w-full", first && "grid min-h-screen place-items-center bg-secondary/40 p-5")}>
			{created ? (
				<InstallStep created={created} />
			) : step === 2 && url ? (
				<DetailsStep url={url} onBack={() => setStep(1)} onCreated={setCreated} />
			) : (
				<WebsiteStep website={website} onChange={setWebsite} onNext={() => setStep(2)} />
			)}
		</div>
	);
}

export function AddSitePage(_: { route: Route }) {
	return <AddSite />;
}
