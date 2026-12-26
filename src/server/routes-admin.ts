import { Router } from "@openrin/contracts/router";
import * as v from "@openrin/contracts/validate";
import type { ServerEnv } from "@openrin/server";
import { requirePermission } from "@openrin/server/auth";
import { AppError } from "@openrin/server/errors";
import { parseOptionalPagination } from "@openrin/server/utils";
import { ensureMomentCommentsTable, mapAdminMomentComment, type MomentCommentRow } from "./storage.ts";
import { ModerateMomentCommentSchema } from "./types.ts";

const ADMIN_SELECT = `SELECT c.id, c.moment_id, c.parent_id, c.user_id, c.guest_name,
  c.guest_email, c.guest_website, c.content, c.status, c.created_at,
  u.display_name AS user_display_name, u.avatar_url AS user_avatar,
  substr(replace(replace(m.content_md, char(10), ' '), char(13), ' '), 1, 160) AS moment_excerpt,
  m.created_at AS moment_created_at
  FROM moment_comments c
  INNER JOIN moments m ON c.moment_id = m.id
  LEFT JOIN users u ON c.user_id = u.id`;

export function createAdminMomentCommentsRoutes() {
  const app = new Router<ServerEnv>();
  app.use("*", requirePermission("comments:moderate"));

  app.get("/", async (c) => {
    const rawDb = c.get("rawDb") as unknown as D1Database;
    await ensureMomentCommentsTable(rawDb);
    const status = c.req.query("status");
    const validStatus = status === "pending" || status === "approved" || status === "rejected";
    const momentId = Number.parseInt(c.req.query("momentId") ?? "", 10);
    const validMomentId = Number.isSafeInteger(momentId) && momentId > 0 ? momentId : null;
    const pagination = parseOptionalPagination(c, { defaultLimit: 20, maxLimit: 100 });
    const conditions: string[] = [];
    const args: unknown[] = [];
    if (validStatus) {
      conditions.push("c.status = ?");
      args.push(validStatus);
    }
    if (validMomentId !== null) {
      conditions.push("c.moment_id = ?");
      args.push(validMomentId);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const limit = pagination ? pagination.limit : 20;
    const offset = pagination ? pagination.offset : 0;

    const [countRes, pendingRes, listRes] = await rawDb.batch([
      rawDb.prepare(`SELECT COUNT(*) AS total FROM moment_comments c ${where}`).bind(...args),
      rawDb.prepare("SELECT COUNT(*) AS total FROM moment_comments WHERE status = 'pending'"),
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
      .prepare("SELECT id FROM moment_comments WHERE id = ? LIMIT 1")
      .bind(id)
      .first();
    if (!row) throw AppError.raw("NOT_FOUND", 404, "Comment not found");
    await db
      .prepare("UPDATE moment_comments SET status = ?, updated_at = ? WHERE id = ?")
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
    const res = await db.prepare("DELETE FROM moment_comments WHERE id = ?").bind(id).run();
    if (!res.meta?.changes) throw AppError.raw("NOT_FOUND", 404, "Comment not found");
    return c.json({ ok: true, id });
  });

  return app;
}
