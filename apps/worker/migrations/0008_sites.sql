-- A site's public id (a UUID) next to its slug, plus the website and icon the dashboard shows.
-- Ingest, flags and replay uploads accept either; events are still stored under the slug.
ALTER TABLE projects ADD COLUMN uuid TEXT;
ALTER TABLE projects ADD COLUMN website TEXT;
ALTER TABLE projects ADD COLUMN icon TEXT;

UPDATE projects SET uuid = lower(
  hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' ||
  substr('89ab', 1 + abs(random()) % 4, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))
) WHERE uuid IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS projects_uuid ON projects (uuid);
