import { apiRequest } from "@openrin/admin-runtime";
import type { AdminMomentCommentDTO, MomentCommentStatus } from "../server/types.ts";

const BASE = "/api/v1/admin/moment-comments";

export interface MomentCommentsListResponse {
  items: AdminMomentCommentDTO[];
  total: number;
  pendingCount: number;
}

export async function listMomentComments(params: {
  status?: "" | MomentCommentStatus;
  limit?: number;
  offset?: number;
}): Promise<MomentCommentsListResponse> {
  const qs = new URLSearchParams();
  if (params.status) qs.set("status", params.status);
  if (params.limit) qs.set("limit", String(params.limit));
  if (params.offset) qs.set("offset", String(params.offset));
  const str = qs.toString();
  return apiRequest<MomentCommentsListResponse>(str ? `${BASE}?${str}` : BASE);
}

export async function moderateMomentComment(
  id: number,
  status: MomentCommentStatus,
): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(`${BASE}/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export async function deleteMomentComment(id: number): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(`${BASE}/${id}`, { method: "DELETE" });
}
