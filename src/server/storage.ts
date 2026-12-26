import { MOMENT_COMMENTS_MIGRATIONS } from "../migrations.ts";
import {
  type AdminMomentCommentDTO,
  type MomentCommentDTO,
  type MomentCommentStatus,
  type MomentCommentsConfig,
  parseCommentsConfig,
} from "./types.ts";

let tableReady = false;

/** Ensure the plugin table exists even if admin has not applied bundled migrations yet. */
export async function ensureMomentCommentsTable(db: D1Database): Promise<void> {
  if (tableReady) return;
  const existing = await db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'moment_comments'")
    .first();
  if (existing) {
    tableReady = true;
    return;
  }
  const sql = MOMENT_COMMENTS_MIGRATIONS[0]?.sql ?? "";
  for (const statement of sql.split(";").map((s) => s.trim()).filter(Boolean)) {
    await db.prepare(statement).run();
  }
  tableReady = true;
}

export interface MomentCommentRow {
  id: number;
  moment_id: number;
  parent_id: number | null;
  user_id: number | null;
  guest_name: string;
  guest_email: string;
  guest_website: string;
  content: string;
  status: string;
  created_at: string;
  user_display_name: string | null;
  user_avatar: string | null;
  moment_excerpt?: string | null;
  moment_created_at?: string | null;
}

export async function readMomentCommentsConfig(db: D1Database): Promise<MomentCommentsConfig> {
  const row = await db
    .prepare("SELECT value_json FROM site_settings WHERE key = ? LIMIT 1")
    .bind("comments.config")
    .first<{ value_json?: string | null }>();
  return parseCommentsConfig(row?.value_json);
}

export function mapMomentComment(row: MomentCommentRow): MomentCommentDTO {
  return {
    id: row.id,
    momentId: row.moment_id,
    parentId: row.parent_id ?? null,
    authorName: row.user_display_name || row.guest_name || "访客",
    authorAvatar: row.user_avatar || null,
    authorWebsite: row.guest_website || null,
    isRegisteredUser: Boolean(row.user_id),
    content: row.content,
    status: row.status as MomentCommentStatus,
    createdAt: row.created_at,
  };
}

export function mapAdminMomentComment(row: MomentCommentRow): AdminMomentCommentDTO {
  return {
    ...mapMomentComment(row),
    guestEmail: row.guest_email || "",
    momentExcerpt: (row.moment_excerpt || "").slice(0, 160),
    momentCreatedAt: row.moment_created_at ?? null,
  };
}

const SELECT_APPROVED = `SELECT c.id, c.moment_id, c.parent_id, c.user_id, c.guest_name,
  c.guest_email, c.guest_website, c.content, c.status, c.created_at,
  u.display_name AS user_display_name, u.avatar_url AS user_avatar
  FROM moment_comments c LEFT JOIN users u ON c.user_id = u.id
  WHERE c.status = 'approved' AND c.moment_id IN`;

export async function listApprovedByMoments(
  db: D1Database,
  momentIds: number[],
): Promise<Record<string, MomentCommentDTO[]>> {
  const byMoment: Record<string, MomentCommentDTO[]> = {};
  if (momentIds.length === 0) return byMoment;
  const placeholders = momentIds.map(() => "?").join(",");
  const res = await db
    .prepare(`${SELECT_APPROVED} (${placeholders}) ORDER BY c.created_at ASC, c.id ASC`)
    .bind(...momentIds)
    .all<MomentCommentRow>();
  for (const row of res.results ?? []) {
    const key = String(row.moment_id);
    (byMoment[key] ??= []).push(mapMomentComment(row));
  }
  return byMoment;
}

export async function getMomentExists(db: D1Database, momentId: number): Promise<boolean> {
  const row = await db.prepare("SELECT id FROM moments WHERE id = ? LIMIT 1").bind(momentId).first();
  return Boolean(row);
}

export async function insertMomentComment(
  db: D1Database,
  input: {
    momentId: number;
    parentId: number | null;
    userId: number | null;
    authorName: string;
    guestName: string;
    guestEmail: string;
    guestWebsite: string;
    clientIp: string;
    content: string;
    status: MomentCommentStatus;
  },
): Promise<MomentCommentDTO> {
  const res = await db
    .prepare(
      `INSERT INTO moment_comments
        (moment_id, parent_id, user_id, guest_name, guest_email, guest_website, client_ip, content, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING id, created_at`,
    )
    .bind(
      input.momentId,
      input.parentId,
      input.userId,
      input.guestName,
      input.guestEmail,
      input.guestWebsite,
      input.clientIp,
      input.content,
      input.status,
    )
    .first<{ id: number; created_at: string }>();
  return {
    id: Number(res?.id ?? 0),
    momentId: input.momentId,
    parentId: input.parentId,
    authorName: input.authorName,
    authorAvatar: null,
    authorWebsite: input.guestWebsite || null,
    isRegisteredUser: Boolean(input.userId),
    content: input.content,
    status: input.status,
    createdAt: res?.created_at ?? new Date().toISOString(),
  };
}
