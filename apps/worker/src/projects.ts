/**
 * Projects: one Anately install can serve several sites or apps.
 */

import type { D1Database } from "./env.ts";
import { HttpError } from "./http.ts";

export interface Project {
	/** The slug: the key every event, person and replay is stored under. */
	id: string;
	/** Public id given when the site is created; ingest accepts it in place of the slug. */
	uuid: string;
	name: string;
	website: string | null;
	/** A small data: image or an https URL. */
	icon: string | null;
	allowedOrigins: string[];
	createdAt: number;
}

interface ProjectRow {
	id: string;
	uuid: string;
	name: string;
	website: string | null;
	icon: string | null;
	allowed_origins: string | null;
	created_at: number;
}

const toProject = (r: ProjectRow): Project => ({
	id: r.id,
	uuid: r.uuid,
	name: r.name,
	website: r.website,
	icon: r.icon,
	allowedOrigins: r.allowed_origins ? (JSON.parse(r.allowed_origins) as string[]) : [],
	createdAt: r.created_at,
});

// Projects are read on every ingest request; cache them per isolate briefly.
const cache = new Map<string, { project: Project | null; until: number }>();
const TTL_MS = 30_000;

/** Look a site up by slug or UUID. */
export async function getProject(db: D1Database, idOrUuid: string): Promise<Project | null> {
	const hit = cache.get(idOrUuid);
	if (hit && hit.until > Date.now()) return hit.project;
	// Slugs can't look like UUIDs (see createProject), so the two never collide.
	const row = await db
		.prepare("SELECT * FROM projects WHERE id = ?1 OR uuid = ?1")
		.bind(idOrUuid)
		.first<ProjectRow>();
	const project = row ? toProject(row) : null;
	cache.set(idOrUuid, { project, until: Date.now() + TTL_MS });
	return project;
}

export async function listProjects(db: D1Database): Promise<Project[]> {
	const { results } = await db.prepare("SELECT * FROM projects ORDER BY created_at").all<ProjectRow>();
	return results.map(toProject);
}

const PROJECT_ID = /^[a-z0-9][a-z0-9_-]{0,62}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ICON_MAX_BYTES = 64 * 1024;
const ICON_MAGIC: Record<string, number[]> = {
	"image/png": [0x89, 0x50, 0x4e, 0x47],
	"image/jpeg": [0xff, 0xd8, 0xff],
	"image/webp": [0x52, 0x49, 0x46, 0x46],
	"image/x-icon": [0, 0, 1, 0],
};

/** A website's origin, e.g. "https://www.acme.com", or a 400 that says what to pass. */
export function websiteOrigin(website: string): string {
	try {
		const url = new URL(website.includes("://") ? website : `https://${website}`);
		if (url.protocol === "http:" || url.protocol === "https:") return url.origin;
	} catch {}
	throw new HttpError(400, `"${website}" is not a website URL`, 'Pass something like "https://acme.com".');
}

/**
 * Accept an https URL, or a PNG/JPEG/WebP/ICO data URL up to 64 KB whose bytes match its type.
 * SVG is refused: it can carry script.
 */
export function checkIcon(icon: string): string {
	if (/^https:\/\//.test(icon)) return icon;
	const m = /^data:(image\/[a-z-]+);base64,([A-Za-z0-9+/=]+)$/.exec(icon);
	const magic = m && ICON_MAGIC[m[1]!];
	let bytes: Uint8Array | null = null;
	try {
		bytes = m ? Uint8Array.from(atob(m[2]!), (c) => c.charCodeAt(0)) : null;
	} catch {}
	if (!magic || !bytes || !magic.every((b, i) => bytes[i] === b)) {
		throw new HttpError(
			400,
			"Icon must be an https URL or a PNG, JPEG, WebP or ICO image as a base64 data URL",
			"SVG is not accepted.",
		);
	}
	if (bytes.length > ICON_MAX_BYTES) throw new HttpError(400, "Icon is larger than 64 KB");
	return icon;
}

export async function createProject(
	db: D1Database,
	input: { id: string; name?: string; allowedOrigins?: string[]; website?: string; icon?: string },
): Promise<Project> {
	if (!PROJECT_ID.test(input.id) || UUID.test(input.id)) {
		throw new HttpError(
			400,
			'Project id must be 1-63 lowercase letters, digits, "-" or "_", starting with a letter or digit, and not a UUID',
		);
	}
	const website = input.website ? websiteOrigin(input.website) : null;
	const icon = input.icon ? checkIcon(input.icon) : null;
	const now = Date.now();
	// An existing site keeps its uuid, website and icon unless new ones are given.
	await db
		.prepare(
			`INSERT INTO projects (id, uuid, name, website, icon, allowed_origins, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET name = excluded.name, allowed_origins = excluded.allowed_origins,
         website = COALESCE(excluded.website, website), icon = COALESCE(excluded.icon, icon)`,
		)
		.bind(
			input.id,
			crypto.randomUUID(),
			input.name ?? input.id,
			website,
			icon,
			input.allowedOrigins?.length ? JSON.stringify(input.allowedOrigins) : null,
			now,
		)
		.run();
	cache.clear();
	return (await getProject(db, input.id))!;
}

/**
 * Pick the project for an API call: the one requested, or the only one, or
 * a helpful error listing the choices.
 */
export async function resolveProject(db: D1Database, requested?: string | null): Promise<string> {
	if (requested) {
		const project = await getProject(db, requested);
		if (!project) throw new HttpError(404, `Unknown project "${requested}"`);
		return project.id;
	}
	const projects = await listProjects(db);
	if (projects.length === 1) return projects[0]!.id;
	if (projects.length === 0)
		throw new HttpError(404, "No projects yet", "Create one with `anately projects add <id>`.");
	throw new HttpError(
		400,
		`Several projects exist; pass "project": one of ${projects.map((p) => `"${p.id}"`).join(", ")}`,
	);
}

export function clearProjectCache(): void {
	cache.clear();
}
