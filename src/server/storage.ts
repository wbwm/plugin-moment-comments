import { CONTENT_COMMENTS_SCHEMA_SQL } from "../migrations.ts";
import {
  type AdminMomentCommentDTO,
  type CommentTargetType,
  type MomentCommentDTO,
  type MomentCommentStatus,
  type MomentCommentsConfig,
  parseCommentsConfig,
} from "./types.ts";

let tableReady = false;

async function tableExists(db: D1Database, name: string): Promise<boolean> {
  const row = await db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ? LIMIT 1")
    .bind(name)
    .first();
  return Boolean(row);
}

/**
 * Ensure the unified comments table exists even if bundled migrations have not been applied yet.
 * Comments of moments and essays live in `content_comments` keyed by (target_type, target_id).
 */
export async function ensureMomentCommentsTable(db: D1Database): Promise<void> {
  if (tableReady) return;
  if (await tableExists(db, "content_comments")) {
    tableReady = true;
    return;
  }
  for (const statement of CONTENT_COMMENTS_SCHEMA_SQL.split(";")
    .map((s) => s.trim())
    .filter(Boolean)) {
    await db.prepare(statement).run();
  }
  if (await tableExists(db, "moment_comments")) {
    try {
      await db
        .prepare(
          `INSERT INTO content_comments (target_type, target_id, user_id, parent_id, guest_name, guest_email, guest_website, client_ip, content, status, created_at, updated_at)
           SELECT 'moment', moment_id, user_id, parent_id, guest_name, guest_email, guest_website, client_ip, content, status, created_at, updated_at
           FROM moment_comments
           WHERE NOT EXISTS (SELECT 1 FROM content_comments LIMIT 1)`,
        )
        .run();
    } catch {
      // Legacy table copy is best-effort.
    }
  }
  tableReady = true;
}

export interface MomentCommentRow {
  id: number;
  target_type?: string | null;
  target_id?: number | null;
  moment_id?: number | null;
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
  target_excerpt?: string | null;
  target_created_at?: string | null;
}

export async function readMomentCommentsConfig(db: D1Database): Promise<MomentCommentsConfig> {
  const row = await db
    .prepare("SELECT value_json FROM site_settings WHERE key = ? LIMIT 1")
    .bind("comments.config")
    .first<{ value_json?: string | null }>();
  return parseCommentsConfig(row?.value_json);
}

function rowTargetType(row: MomentCommentRow): CommentTargetType {
  return row.target_type === "essay" ? "essay" : "moment";
}

function rowTargetId(row: MomentCommentRow): number {
  return Number(row.target_id ?? row.moment_id ?? 0);
}

export function mapMomentComment(row: MomentCommentRow): MomentCommentDTO {
  const targetType = rowTargetType(row);
  const targetId = rowTargetId(row);
  return {
    id: row.id,
    targetType,
    targetId,
    momentId: targetType === "moment" ? targetId : 0,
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
    targetExcerpt: (row.target_excerpt || "").slice(0, 160),
    targetCreatedAt: row.target_created_at ?? null,
  };
}

const SELECT_APPROVED = `SELECT c.id, c.target_type, c.target_id, c.parent_id, c.user_id, c.guest_name,
  c.guest_email, c.guest_website, c.content, c.status, c.created_at,
  u.display_name AS user_display_name, u.avatar_url AS user_avatar
  FROM content_comments c LEFT JOIN users u ON c.user_id = u.id
  WHERE c.status = 'approved' AND c.target_type = ? AND c.target_id IN`;

export async function listApprovedByTargets(
  db: D1Database,
  targetType: CommentTargetType,
  targetIds: number[],
): Promise<Record<string, MomentCommentDTO[]>> {
  const out: Record<string, MomentCommentDTO[]> = {};
  if (targetIds.length === 0) return out;
  const placeholders = targetIds.map(() => "?").join(",");
  const res = await db
    .prepare(`${SELECT_APPROVED} (${placeholders}) ORDER BY c.created_at ASC, c.id ASC`)
    .bind(targetType, ...targetIds)
    .all<MomentCommentRow>();
  for (const row of res.results ?? []) {
    const key = String(rowTargetId(row));
    (out[key] ??= []).push(mapMomentComment(row));
  }
  return out;
}

/** Backwards-compatible helper for moments. */
export async function listApprovedByMoments(
  db: D1Database,
  momentIds: number[],
): Promise<Record<string, MomentCommentDTO[]>> {
  return listApprovedByTargets(db, "moment", momentIds);
}

export async function getTargetExists(
  db: D1Database,
  targetType: CommentTargetType,
  targetId: number,
): Promise<boolean> {
  try {
    if (targetType === "essay") {
      if (!(await tableExists(db, "essays"))) return false;
      const row = await db.prepare("SELECT id FROM essays WHERE id = ? LIMIT 1").bind(targetId).first();
      return Boolean(row);
    }
    const row = await db.prepare("SELECT id FROM moments WHERE id = ? LIMIT 1").bind(targetId).first();
    return Boolean(row);
  } catch {
    return false;
  }
}

export async function getMomentExists(db: D1Database, momentId: number): Promise<boolean> {
  return getTargetExists(db, "moment", momentId);
}

export async function insertTargetComment(
  db: D1Database,
  input: {
    targetType: CommentTargetType;
    targetId: number;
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
      `INSERT INTO content_comments
        (target_type, target_id, parent_id, user_id, guest_name, guest_email, guest_website, client_ip, content, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING id, created_at`,
    )
    .bind(
      input.targetType,
      input.targetId,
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
    targetType: input.targetType,
    targetId: input.targetId,
    momentId: input.targetType === "moment" ? input.targetId : 0,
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

/** Backwards-compatible helper for moments. */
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
  return insertTargetComment(db, { ...input, targetType: "moment", targetId: input.momentId });
}

export async function ensureCommentsTable(db: D1Database): Promise<void> {
  await ensureMomentCommentsTable(db);
}
