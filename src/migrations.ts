import type { PluginMigration } from "@openrin/plugin-kernel/server";

export const MOMENT_COMMENTS_OWNED_TABLES = ["moment_comments", "content_comments"] as const;

export const CONTENT_COMMENTS_SCHEMA_SQL = `CREATE TABLE IF NOT EXISTS content_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  target_type TEXT NOT NULL DEFAULT 'moment',
  target_id INTEGER NOT NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  parent_id INTEGER,
  guest_name TEXT DEFAULT '' NOT NULL,
  guest_email TEXT DEFAULT '' NOT NULL,
  guest_website TEXT DEFAULT '' NOT NULL,
  client_ip TEXT DEFAULT '' NOT NULL,
  content TEXT NOT NULL,
  status TEXT DEFAULT 'approved' NOT NULL,
  created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  updated_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
CREATE INDEX IF NOT EXISTS content_comments_target_idx ON content_comments (target_type, target_id, status, created_at);
CREATE INDEX IF NOT EXISTS content_comments_created_at_idx ON content_comments (created_at);
CREATE INDEX IF NOT EXISTS content_comments_status_created_idx ON content_comments (status, created_at);
CREATE INDEX IF NOT EXISTS content_comments_parent_id_idx ON content_comments (parent_id) WHERE parent_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS content_comments_user_id_idx ON content_comments (user_id) WHERE user_id IS NOT NULL;`;

export const MOMENT_COMMENTS_MIGRATIONS: readonly PluginMigration[] = [
  {
    name: "0001_init_moment_comments.sql",
    ownedTables: ["moment_comments"],
    sql: `CREATE TABLE IF NOT EXISTS moment_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  moment_id INTEGER NOT NULL REFERENCES moments(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  parent_id INTEGER,
  guest_name TEXT DEFAULT '' NOT NULL,
  guest_email TEXT DEFAULT '' NOT NULL,
  guest_website TEXT DEFAULT '' NOT NULL,
  client_ip TEXT DEFAULT '' NOT NULL,
  content TEXT NOT NULL,
  status TEXT DEFAULT 'approved' NOT NULL,
  created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  updated_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
CREATE INDEX IF NOT EXISTS moment_comments_moment_status_idx ON moment_comments (moment_id, status, created_at);
CREATE INDEX IF NOT EXISTS moment_comments_created_at_idx ON moment_comments (created_at);
CREATE INDEX IF NOT EXISTS moment_comments_status_created_idx ON moment_comments (status, created_at);`,
  },
  {
    name: "0002_content_comments.sql",
    ownedTables: ["content_comments"],
    sql: `${CONTENT_COMMENTS_SCHEMA_SQL}
INSERT INTO content_comments (target_type, target_id, user_id, parent_id, guest_name, guest_email, guest_website, client_ip, content, status, created_at, updated_at)
SELECT 'moment', moment_id, user_id, parent_id, guest_name, guest_email, guest_website, client_ip, content, status, created_at, updated_at
FROM moment_comments
WHERE NOT EXISTS (SELECT 1 FROM content_comments LIMIT 1);`,
  },
];

export default MOMENT_COMMENTS_MIGRATIONS;
