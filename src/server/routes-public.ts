import { Router } from "@openrin/contracts/router";
import * as v from "@openrin/contracts/validate";
import type { ServerEnv } from "@openrin/server";
import { AppError } from "@openrin/server/errors";
import {
  ensureMomentCommentsTable,
  getMomentExists,
  insertMomentComment,
  listApprovedByMoments,
  readMomentCommentsConfig,
} from "./storage.ts";
import {
  CreateMomentCommentSchema,
  sanitizeWebsite,
  type CreateMomentCommentInput,
  type MomentCommentStatus,
} from "./types.ts";

const MAX_CONTENT_LENGTH = 2000;
const MAX_GUEST_NAME_LENGTH = 40;
const MAX_MOMENT_IDS = 50;

function parseMomentIds(raw: string | undefined): number[] {
  if (!raw) return [];
  const out: number[] = [];
  for (const part of raw.split(",")) {
    const id = Number.parseInt(part.trim(), 10);
    if (Number.isSafeInteger(id) && id > 0 && !out.includes(id)) out.push(id);
    if (out.length >= MAX_MOMENT_IDS) break;
  }
  return out;
}

export function createPublicMomentCommentsRoutes() {
  const app = new Router<ServerEnv>();

  app.get("/", async (c) => {
    const single = Number.parseInt(c.req.query("momentId") ?? "", 10);
    const ids =
      Number.isSafeInteger(single) && single > 0 ? [single] : parseMomentIds(c.req.query("momentIds"));
    if (ids.length === 0) {
      throw AppError.raw("BAD_REQUEST", 400, "Invalid momentId");
    }
    const db = c.get("rawDb") as unknown as D1Database;
    await ensureMomentCommentsTable(db);
    const byMoment = await listApprovedByMoments(db, ids);
    c.header("Cache-Control", "no-store");
    if (Number.isSafeInteger(single) && single > 0) {
      return c.json({ items: byMoment[String(single)] ?? [] });
    }
    return c.json({ byMoment });
  });

  app.post("/", async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      throw AppError.raw("BAD_REQUEST", 400, "Invalid JSON body");
    }
    const parsed = v.safeParse(CreateMomentCommentSchema, body);
    if (!parsed.success) {
      throw AppError.raw("BAD_REQUEST", 400, "Invalid comment payload");
    }
    const input: CreateMomentCommentInput = parsed.output;
    const user = c.get("user");
    const isAdmin = user?.role === "admin";
    const content = input.content.trim();
    const guestName = (input.guestName ?? "").trim();
    const guestEmail = (input.guestEmail ?? "").trim();
    const guestWebsite = sanitizeWebsite(input.guestWebsite ?? "") ?? "";

    if (content.length < 1 || content.length > MAX_CONTENT_LENGTH) {
      throw AppError.raw("BAD_REQUEST", 400, "Comment content must be 1-2000 characters");
    }
    if (!user && !guestName) {
      throw AppError.raw("BAD_REQUEST", 400, "Guest name is required");
    }
    if (guestName.length > MAX_GUEST_NAME_LENGTH) {
      throw AppError.raw("BAD_REQUEST", 400, "Guest name is too long");
    }
    if (guestEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail)) {
      throw AppError.raw("BAD_REQUEST", 400, "Invalid email address");
    }

    const db = c.get("rawDb") as unknown as D1Database;
    await ensureMomentCommentsTable(db);
    const config = await readMomentCommentsConfig(db);
    if (!(await getMomentExists(db, input.momentId))) {
      throw AppError.raw("NOT_FOUND", 404, "Moment not found");
    }

    let parentId: number | null = null;
    if (input.parentId != null && input.parentId > 0) {
      const parent = await db
        .prepare(
          "SELECT id FROM moment_comments WHERE id = ? AND moment_id = ? AND status = 'approved' LIMIT 1",
        )
        .bind(input.parentId, input.momentId)
        .first();
      if (!parent) throw AppError.raw("BAD_REQUEST", 400, "Invalid parent comment");
      parentId = input.parentId;
    }

    const clientIp =
      c.req.header("CF-Connecting-IP") || c.req.header("x-forwarded-for")?.split(",")[0]?.trim() || "";
    if (!isAdmin && config.cooldownSeconds > 0) {
      const since = new Date(Date.now() - config.cooldownSeconds * 1000).toISOString();
      const key = user ? "user_id" : "client_ip";
      const value = user ? String(user.id) : clientIp || guestName;
      const recent = value
        ? await db
            .prepare(
              `SELECT id FROM moment_comments
               WHERE ${key} = ? AND created_at >= ? LIMIT 1`,
            )
            .bind(value, since)
            .first()
        : null;
      if (recent) {
        c.header("Retry-After", String(config.cooldownSeconds));
        throw AppError.raw(
          "RATE_LIMITED",
          429,
          `Please wait ${config.cooldownSeconds} seconds before commenting again`,
        );
      }
    }

    const authorName = user?.displayName || guestName;
    const status: MomentCommentStatus = config.requireApproval && !isAdmin ? "pending" : "approved";
    const comment = await insertMomentComment(db, {
      momentId: input.momentId,
      parentId,
      userId: user?.id ?? null,
      authorName,
      guestName: user ? "" : guestName,
      guestEmail: user ? "" : guestEmail,
      guestWebsite,
      clientIp,
      content,
      status,
    });

    c.header("Cache-Control", "no-store");
    return c.json({ comment, pending: status === "pending" }, 201);
  });

  return app;
}
