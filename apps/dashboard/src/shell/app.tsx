/**
 * Dashboard shell: sidebar, project switcher, date range, the "Show SQL" switch, the ⌘K
 * palette and hash routing.
 */

import { useCallback, useEffect, useReducer, useState } from "react";
import { cn } from "@/lib/utils";
import { api } from "../api.ts";
import { AddSite, type Site } from "../pages/add-site.tsx";
import { currentRoute, go, prefs, takeKeyFromLink } from "../state.ts";
import { KeyScreen } from "./key-screen.tsx";
import { pageFor } from "./pages.ts";
import { Palette } from "./palette.tsx";
import { Sidebar, type Theme } from "./sidebar.tsx";
import { Banner, Topbar, type Upgrade } from "./topbar.tsx";
import { useHash } from "./use-route.ts";

interface Boot {
	sites: Site[];
	version: string;
	upgrade: Upgrade | null;
}

const dismissedKey = (u: Upgrade) => `anately:upgrade-dismissed:${u.latest}`;

function rememberDismissed(u: Upgrade): void {
	try {
		localStorage.setItem(dismissedKey(u), "1");
	} catch {
		// ignore
	}
}

function dismissed(u: Upgrade): boolean {
	try {
		return localStorage.getItem(dismissedKey(u)) === "1";
	} catch {
		return false;
	}
}

async function load(): Promise<Boot> {
	try {
		const [r, health] = await Promise.all([
			api.get<{ projects: Site[] }>("/api/projects"),
			api.get<{
				version: string;
				latest?: string | null;
				upgradeAvailable?: boolean;
				upgradeCommand?: string;
			}>("/health"),
		]);
		const upgrade =
			health.upgradeAvailable && health.latest
				? {
						version: health.version,
						latest: health.latest,
						command: health.upgradeCommand ?? "npx anately-cli@latest upgrade",
					}
				: null;
		return {
			sites: r.projects,
			version: health.version,
			upgrade: upgrade && !dismissed(upgrade) ? upgrade : null,
		};
	} catch {
		return { sites: [], version: "", upgrade: null };
	}
}

/** Send a URL without a site to one: the last one used, or the first. Returns true when it navigated. */
function redirect(sites: Site[]): boolean {
	const route = currentRoute();
	if (route.params.get("project") || route.page === "add-site" || !sites[0]) return false;
	const preferred = sites.find((s) => s.id === prefs.project) ?? sites[0];
	go(route.page, { project: preferred.id });
	return true;
}

function isTyping(target: EventTarget | null): boolean {
	const el = target as HTMLElement | null;
	return !!el && (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.isContentEditable);
}

/** Projects, version and upgrade notice, loaded once signed in; null until then. */
function useBoot(signedIn: boolean) {
	const [boot, setBoot] = useState<Boot | null>(null);
	useEffect(() => {
		if (!signedIn) return setBoot(null);
		let live = true;
		void load().then((b) => {
			if (!live) return;
			redirect(b.sites);
			setBoot(b);
		});
		return () => {
			live = false;
		};
	}, [signedIn]);
	return [boot, setBoot] as const;
}

/** ⌘K and / open the palette, s toggles SQL, and a 401 from the API signs out. */
function useGlobalEvents(signOut: () => void, openPalette: () => void, toggleSql: () => void) {
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (!prefs.key) return;
			const mod = e.metaKey || e.ctrlKey;
			if (mod && e.key.toLowerCase() === "k") {
				e.preventDefault();
				openPalette();
				return;
			}
			if (mod || e.altKey || isTyping(e.target)) return;
			if (e.key === "/") {
				e.preventDefault();
				openPalette();
			} else if (e.key === "s") toggleSql();
		};
		window.addEventListener("anately:unauthorized", signOut);
		window.addEventListener("keydown", onKey);
		return () => {
			window.removeEventListener("anately:unauthorized", signOut);
			window.removeEventListener("keydown", onKey);
		};
	}, [signOut, openPalette, toggleSql]);
}

export function App() {
	const hash = useHash();
	const [signedIn, setSignedIn] = useState(() => {
		takeKeyFromLink();
		return !!prefs.key;
	});
	const [boot, setBoot] = useBoot(signedIn);
	const [showSql, setShowSqlState] = useState(prefs.showSql);
	const [theme, setThemeState] = useState<Theme>(prefs.theme);
	const [collapsed, setCollapsed] = useState(prefs.sidebarCollapsed);
	const [paletteOpen, setPaletteOpen] = useState(false);
	// Bumped to render the current page again, e.g. after the compare preference changes.
	const [tick, rerender] = useReducer((n: number) => n + 1, 0);

	const setShowSql = useCallback((on: boolean) => {
		prefs.showSql = on;
		setShowSqlState(on);
	}, []);
	const setTheme = (t: Theme) => {
		prefs.theme = t;
		setThemeState(t);
	};

	// A #key= link opened while the key screen shows signs in too.
	useEffect(() => {
		if (!signedIn && hash && takeKeyFromLink()) setSignedIn(true);
	}, [hash, signedIn]);

	const signOut = useCallback(() => {
		prefs.key = null;
		setSignedIn(false);
	}, []);
	const openPalette = useCallback(() => setPaletteOpen(true), []);
	const toggleSql = useCallback(() => setShowSql(!prefs.showSql), [setShowSql]);
	useGlobalEvents(signOut, openPalette, toggleSql);

	const route = currentRoute(hash);
	const page = pageFor(route);
	useEffect(() => {
		document.title = signedIn ? `${page.label} · Anately` : "Anately";
	}, [page, signedIn]);

	if (!signedIn) return <KeyScreen onDone={() => setSignedIn(true)} />;
	if (!boot) return null;
	// A new install has no site yet: the first thing to do is add one.
	if (boot.sites.length === 0) return <AddSite first />;

	return (
		<div
			className={cn(
				"grid min-h-screen grid-cols-[minmax(0,1fr)] md:grid-cols-[236px_minmax(0,1fr)]",
				collapsed && "md:grid-cols-[64px_minmax(0,1fr)]",
			)}
		>
			<div className="bg-rail">
				<Sidebar
					route={route}
					sites={boot.sites}
					version={boot.version}
					collapsed={collapsed}
					onCollapse={() => {
						prefs.sidebarCollapsed = !collapsed;
						setCollapsed(!collapsed);
					}}
					theme={theme}
					onTheme={setTheme}
					onSearch={() => setPaletteOpen(true)}
				/>
			</div>
			<div className="min-w-0">
				<Banner
					upgrade={boot.upgrade}
					onDismiss={() => {
						if (boot.upgrade) rememberDismissed(boot.upgrade);
						setBoot({ ...boot, upgrade: null });
					}}
				/>
				<Topbar route={route} hash={hash} showSql={showSql} onShowSql={setShowSql} onCompareChange={rerender} />
				<main id="content" className="max-w-[1600px] px-4 pt-5 pb-12 md:px-8 md:pt-7 md:pb-18">
					<div key={`${route.page}|${tick}`} className="animate-in duration-200 fade-in-0">
						<page.Component route={route} />
					</div>
				</main>
			</div>
			<Palette
				open={paletteOpen}
				onOpenChange={setPaletteOpen}
				showSql={showSql}
				onShowSql={setShowSql}
				onCompare={rerender}
				onTheme={setTheme}
			/>
		</div>
	);
}
