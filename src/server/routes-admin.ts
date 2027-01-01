import { Router } from "@openrin/contracts/router";
import * as v from "@openrin/contracts/validate";
import type { ServerEnv } from "@openrin/server";
import { requirePermission } from "@openrin/server/auth";
import { AppError } from "@openrin/server/errors";
import { parseOptionalPagination } from "@openrin/server/utils";
import { ensureMomentCommentsTable, mapAdminMomentComment, type MomentCommentRow } from "./storage.ts";
import { ModerateMomentCommentSchema } from "./types.ts";

const ADMIN_SELECT = `SELECT c.id, c.target_type, c.target_id, c.parent_id, c.user_id, c.guest_name,
  c.guest_email, c.guest_website, c.content, c.status, c.created_at,
  u.display_name AS user_display_name, u.avatar_url AS user_avatar,
  COALESCE(
    substr(replace(replace(m.content_md, char(10), ' '), char(13), ' '), 1, 160),
    substr(replace(replace(e.content, char(10), ' '), char(13), ' '), 1, 160),
    ''
  ) AS target_excerpt,
  COALESCE(m.created_at, e.created_at) AS target_created_at
  FROM content_comments c
  LEFT JOIN moments m ON c.target_type = 'moment' AND m.id = c.target_id
  LEFT JOIN essays e ON c.target_type = 'essay' AND e.id = c.target_id
  LEFT JOIN users u ON c.user_id = u.id`;

export function createAdminMomentCommentsRoutes() {
  const app = new Router<ServerEnv>();
  app.use("*", requirePermission("comments:moderate"));

  app.get("/", async (c) => {
    const rawDb = c.get("rawDb") as unknown as D1Database;
    await ensureMomentCommentsTable(rawDb);
    const status = c.req.query("status");
    const validStatus = status === "pending" || status === "approved" || status === "rejected";
    const typeParam = c.req.query("targetType");
    const validType = typeParam === "moment" || typeParam === "essay" ? typeParam : null;
    const targetId = Number.parseInt(
      c.req.query("targetId") ?? c.req.query("momentId") ?? c.req.query("essayId") ?? "",
      10,
    );
    const validTargetId = Number.isSafeInteger(targetId) && targetId > 0 ? targetId : null;
    const pagination = parseOptionalPagination(c, { defaultLimit: 20, maxLimit: 100 });
    const conditions: string[] = [];
    const args: unknown[] = [];
    if (validStatus) {
      conditions.push("c.status = ?");
      args.push(validStatus);
    }
    if (validType) {
      conditions.push("c.target_type = ?");
      args.push(validType);
    }
    if (validTargetId !== null) {
      conditions.push("c.target_id = ?");
      args.push(validTargetId);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const limit = pagination ? pagination.limit : 20;
    const offset = pagination ? pagination.offset : 0;

    const [countRes, pendingRes, listRes] = await rawDb.batch([
      rawDb.prepare(`SELECT COUNT(*) AS total FROM content_comments c ${where}`).bind(...args),
      rawDb.prepare("SELECT COUNT(*) AS total FROM content_comments WHERE status = 'pending'"),
      rawDb
        .prepare(
          `${ADMIN_SELECT} ${where} ORDER BY c.created_at DESC, c.id DESC LIMIT ? OFFSET ?`,
        )
        .bind(...args, limit, offset),
    ]);
    return c.json({
      items: ((listRes?.results ?? []) as MomentCommentRow[]).map(mapAdminMomentComment),
      total: Number((countRes?.results?.[0] as { total?: number } | undefined)?.total ?? 0),
      pendingCount: Number(
        (pendingRes?.results?.[0] as { total?: number } | undefined)?.total ?? 0,
      ),
    });
  });

  app.patch("/:id", async (c) => {
    const id = Number.parseInt(c.req.param("id"), 10);
    if (!Number.isSafeInteger(id) || id < 1) {
      throw AppError.raw("BAD_REQUEST", 400, "Invalid comment ID");
    }
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      throw AppError.raw("BAD_REQUEST", 400, "Invalid JSON body");
    }
    const parsed = v.safeParse(ModerateMomentCommentSchema, body);
    if (!parsed.success) {
      throw AppError.raw("BAD_REQUEST", 400, "Invalid moderation payload");
    }
    const input = parsed.output as v.InferOutput<typeof ModerateMomentCommentSchema>;
    const db = c.get("rawDb") as unknown as D1Database;
    const row = await db
      .prepare("SELECT id FROM content_comments WHERE id = ? LIMIT 1")
      .bind(id)
      .first();
    if (!row) throw AppError.raw("NOT_FOUND", 404, "Comment not found");
    await db
      .prepare("UPDATE content_comments SET status = ?, updated_at = ? WHERE id = ?")
      .bind(input.status, new Date().toISOString(), id)
      .run();
    return c.json({ ok: true, id, status: input.status });
  });

  app.delete("/:id", async (c) => {
    const id = Number.parseInt(c.req.param("id"), 10);
    if (!Number.isSafeInteger(id) || id < 1) {
      throw AppError.raw("BAD_REQUEST", 400, "Invalid comment ID");
    }
    const db = c.get("rawDb") as unknown as D1Database;
    const res = await db.prepare("DELETE FROM content_comments WHERE id = ?").bind(id).run();
    if (!res.meta?.changes) throw AppError.raw("NOT_FOUND", 404, "Comment not found");
    return c.json({ ok: true, id });
  });

  return app;
}
