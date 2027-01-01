import * as v from "@openrin/contracts/validate";

export type MomentCommentStatus = "pending" | "approved" | "rejected";

/** Comment target: a moment (动态) or an essay (随笔). */
export type CommentTargetType = "moment" | "essay";

export interface MomentCommentDTO {
  id: number;
  targetType: CommentTargetType;
  targetId: number;
  momentId: number;
  parentId: number | null;
  authorName: string;
  authorAvatar: string | null;
  authorWebsite: string | null;
  isRegisteredUser: boolean;
  content: string;
  status: MomentCommentStatus;
  createdAt: string;
}

export interface AdminMomentCommentDTO extends MomentCommentDTO {
  guestEmail: string;
  targetExcerpt: string;
  targetCreatedAt: string | null;
}

const PositiveInt = v.pipe(v.number(), v.integer(), v.minValue(1));

export const CreateMomentCommentSchema = v.object({
  momentId: v.optional(PositiveInt),
  essayId: v.optional(PositiveInt),
  parentId: v.optional(v.nullable(PositiveInt)),
  content: v.string(),
  guestName: v.optional(v.string()),
  guestEmail: v.optional(v.string()),
  guestWebsite: v.optional(v.string()),
});

export type CreateMomentCommentInput = v.InferOutput<typeof CreateMomentCommentSchema>;

export const ModerateMomentCommentSchema = v.object({
  status: v.picklist(["pending", "approved", "rejected"]),
});

export type ModerateMomentCommentInput = v.InferOutput<typeof ModerateMomentCommentSchema>;

export interface MomentCommentsConfig {
  requireApproval: boolean;
  cooldownSeconds: number;
}

export const DEFAULT_MOMENT_COMMENTS_CONFIG: MomentCommentsConfig = {
  requireApproval: false,
  cooldownSeconds: 20,
};

export function parseCommentsConfig(raw: string | undefined | null): MomentCommentsConfig {
  if (!raw) return DEFAULT_MOMENT_COMMENTS_CONFIG;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const cooldown = Number(parsed.cooldownSeconds);
    return {
      requireApproval: Boolean(parsed.requireApproval),
      cooldownSeconds: Number.isFinite(cooldown)
        ? Math.min(3600, Math.max(0, Math.floor(cooldown)))
        : DEFAULT_MOMENT_COMMENTS_CONFIG.cooldownSeconds,
    };
  } catch {
    return DEFAULT_MOMENT_COMMENTS_CONFIG;
  }
}

export function sanitizeWebsite(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function normalizeTargetType(raw: unknown): CommentTargetType {
  return raw === "essay" ? "essay" : "moment";
}
