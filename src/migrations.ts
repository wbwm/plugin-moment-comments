import type { PluginMigration } from "@openrin/plugin-kernel/server";

export const MOMENT_COMMENTS_OWNED_TABLES = ["moment_comments"] as const;

export const MOMENT_COMMENTS_MIGRATIONS: readonly PluginMigration[] = [
  {
    name: "0001_init_moment_comments.sql",
    ownedTables: MOMENT_COMMENTS_OWNED_TABLES,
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
];

export default MOMENT_COMMENTS_MIGRATIONS;
