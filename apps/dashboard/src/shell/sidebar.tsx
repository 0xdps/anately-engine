import { ChevronsUpDown, Monitor, Moon, PanelLeft, Plus, Search, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";
import logo from "../logo.webp";
import type { Site } from "../pages/add-site.tsx";
import { go, href, prefs, type Route } from "../state.ts";
import { NAV, PAGES } from "./pages.ts";

export type Theme = "system" | "light" | "dark";

export const THEMES: { value: Theme; label: string; Icon: typeof Sun }[] = [
	{ value: "system", label: "System theme", Icon: Monitor },
	{ value: "light", label: "Light theme", Icon: Sun },
	{ value: "dark", label: "Dark theme", Icon: Moon },
];

export const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

const rowClass =
	"flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-[13.5px] font-medium text-rail-muted no-underline transition-colors hover:bg-rail-hover hover:text-rail-foreground hover:no-underline group-data-[collapsed=true]/rail:justify-center group-data-[collapsed=true]/rail:px-0";
const labelClass = "truncate group-data-[collapsed=true]/rail:hidden";

function SiteMark({ site }: { site: Site | undefined }) {
	return (
		<span
			aria-hidden="true"
			className="grid size-6 shrink-0 place-items-center overflow-hidden rounded-full bg-foreground text-xs font-semibold text-background"
		>
			{site?.icon ? (
				<img src={site.icon} alt="" className="size-full bg-card object-contain" />
			) : (
				(site?.name[0] ?? "?").toUpperCase()
			)}
		</span>
	);
}

const hostOf = (site: Site) => (site.website ? new URL(site.website).host : site.id);

function SiteSwitcher({ route, sites }: { route: Route; sites: Site[] }) {
	const current = route.params.get("project") ?? prefs.project ?? sites[0]?.id;
	const site = sites.find((s) => s.id === current || s.uuid === current) ?? sites[0];
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg border border-rail-line bg-rail-2 px-2 py-1.5 hover:bg-rail-hover group-data-[collapsed=true]/rail:justify-center group-data-[collapsed=true]/rail:border-transparent group-data-[collapsed=true]/rail:bg-transparent group-data-[collapsed=true]/rail:px-0"
				aria-label="Site"
			>
				<SiteMark site={site} />
				<span className={cn("min-w-0 flex-1 text-left", labelClass)}>
					<span className="block truncate text-[13.5px] leading-tight font-semibold text-rail-foreground">
						{site?.name}
					</span>
					<span className="block truncate text-xs text-rail-muted">{site ? hostOf(site) : ""}</span>
				</span>
				<ChevronsUpDown className={cn("size-4 text-rail-muted", labelClass)} />
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" className="min-w-60">
				<DropdownMenuRadioGroup
					value={site?.id}
					onValueChange={(value: string) => {
						prefs.project = value;
						go(route.page, { project: value });
					}}
				>
					{sites.map((s) => (
						<DropdownMenuRadioItem key={s.id} value={s.id}>
							{s.name}
							<span className="ml-1.5 text-xs text-muted-foreground">{hostOf(s)}</span>
						</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
				<DropdownMenuSeparator />
				<DropdownMenuItem onClick={() => go("add-site", { project: null }, false)}>
					<Plus />
					Add a site
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

function NavLink({ id, route, sites }: { id: string; route: Route; sites: Site[] }) {
	const page = PAGES[id]!;
	const active = id === route.page;
	return (
		<li>
			<a
				href={href(id, { project: route.params.get("project") ?? prefs.project ?? sites[0]?.id })}
				aria-current={active ? "page" : undefined}
				title={page.label}
				className={cn(rowClass, active && "bg-rail-active text-rail-foreground")}
			>
				<page.Icon className="size-[17px] shrink-0" />
				<span className={labelClass}>{page.label}</span>
			</a>
		</li>
	);
}

export function Sidebar({
	route,
	sites,
	version,
	collapsed,
	onCollapse,
	theme,
	onTheme,
	onSearch,
}: {
	route: Route;
	sites: Site[];
	version: string;
	collapsed: boolean;
	onCollapse: () => void;
	theme: Theme;
	onTheme: (theme: Theme) => void;
	onSearch: () => void;
}) {
	const current = THEMES.find((t) => t.value === theme) ?? THEMES[0]!;
	const next = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length]!;
	return (
		<nav
			aria-label="Sections"
			data-collapsed={collapsed}
			className="group/rail flex flex-col gap-1.5 bg-rail p-3 text-rail-foreground max-md:flex-row max-md:flex-wrap max-md:items-center md:sticky md:top-0 md:h-screen md:overflow-y-auto"
		>
			<div className="flex items-center justify-between gap-2 pb-2 pl-1.5 group-data-[collapsed=true]/rail:flex-col max-md:pb-0">
				<a
					href={href("overview")}
					className="flex items-center gap-2.5 text-[16.5px] font-bold tracking-tight text-rail-foreground no-underline hover:no-underline"
				>
					<img src={logo} alt="" className="h-6 w-auto flex-none" />
					<span className={labelClass}>Anately</span>
				</a>
				<Button
					variant="ghost"
					size="icon-sm"
					className="text-rail-muted hover:bg-rail-hover hover:text-rail-foreground max-md:hidden"
					aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
					title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
					onClick={onCollapse}
				>
					<PanelLeft />
				</Button>
			</div>
			<div className="max-md:hidden">
				<SiteSwitcher route={route} sites={sites} />
			</div>
			<button
				type="button"
				data-slot="search"
				onClick={onSearch}
				title="Search and jump (⌘K)"
				className={cn(rowClass, "my-1 cursor-pointer border border-rail-line max-md:hidden")}
			>
				<Search className="size-[15px] shrink-0" />
				<span className={cn("flex-1 text-left", labelClass)}>Search</span>
				<Kbd className={cn("bg-rail-hover text-rail-muted", labelClass)}>{isMac ? "⌘K" : "Ctrl K"}</Kbd>
			</button>
			<div className="flex flex-1 flex-col gap-4 py-2 max-md:order-3 max-md:basis-full max-md:flex-row max-md:gap-0.5 max-md:overflow-x-auto max-md:py-0">
				<ul className="m-0 flex list-none flex-col gap-0.5 p-0 max-md:flex-row">
					{NAV.map((id) => (
						<NavLink key={id} id={id} route={route} sites={sites} />
					))}
				</ul>
			</div>
			<div className="flex flex-col gap-0.5 border-t border-rail-line pt-2 max-md:ml-auto max-md:flex-row max-md:border-0 max-md:pt-0">
				<ul className="m-0 list-none p-0">
					<NavLink id="settings" route={route} sites={sites} />
				</ul>
				<button
					type="button"
					data-slot="theme"
					onClick={() => onTheme(next.value)}
					title={`${current.label} (click for ${next.label.toLowerCase()})`}
					className={cn(rowClass, "cursor-pointer")}
				>
					<current.Icon className="size-4 shrink-0" />
					<span className={cn(labelClass, "max-md:hidden")}>{current.label}</span>
				</button>
				{version ? (
					<div className={cn("px-2.5 pt-1 text-[11.5px] text-rail-muted max-md:hidden", labelClass)}>
						Anately {version}
					</div>
				) : null}
			</div>
		</nav>
	);
}
