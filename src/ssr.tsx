/** @jsxImportSource @openrin/jsx */
import { defineSsrPlugin } from "@openrin/plugin-kernel/ssr";
import type { RinTheme, ThemeSiteViewModel } from "@openrin/theme-sdk";

const normalizePath = (path: string): string =>
  path.replace(/\/index\.html$/i, "").replace(/\/+$/, "") || "/";

type ThemePages = Record<string, (props: unknown) => unknown>;

function getThemePage(theme: unknown, name: string): ((props: unknown) => unknown) | null {
  const t = theme as { pages?: ThemePages } | null;
  const fn = t?.pages?.[name];
  return typeof fn === "function" ? fn : null;
}

function safeJsonArray(raw: unknown): string[] {
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

interface MomentDetailData {
  prefix: string;
  moment: {
    id: number;
    authorId: number;
    contentMd: string;
    renderedHtml: string;
    media: string[];
    createdAt: string;
    updatedAt: string;
  } | null;
  author: {
    id: number;
    username: string;
    displayName: string;
    avatarUrl: string;
  } | null;
  prevId: number | null;
  nextId: number | null;
}

export const momentCommentsSsrPlugin = defineSsrPlugin({
  id: "moment-comments-ssr",
  inject: { required: ["ssr"] },
  apply(ctx) {
    const ssr = ctx.require("ssr");

    ctx.onDispose(
      ssr.addPage<MomentDetailData>({
        id: "moment-detail",
        match: (path) => {
          const norm = normalizePath(path);
          const m = /^\/moments\/(\d+)$/.exec(norm);
          return m ? { id: m[1]! } : null;
        },
        mirrorPaths: () => [],
        async load(ctx, params) {
          const site = ctx.preloadedSite as unknown as Record<string, unknown>;
          const i18n = (site?.i18n ?? {}) as { defaultLocale?: string };
          const defaultLocale = i18n.defaultLocale || "zh-CN";
          const curLocale = ctx.locale || defaultLocale;
          const prefix = curLocale === defaultLocale ? "" : `/${curLocale}`;
          const id = Number(params.id);
          let data: MomentDetailData = {
            prefix,
            moment: null,
            author: null,
            prevId: null,
            nextId: null,
          };
          let status = 200;
          try {
            const db = ctx.db as unknown as D1Database;
            const row =
              Number.isSafeInteger(id) && id > 0
                ? await db
                    .prepare(
                      "SELECT id, author_id, content_md, rendered_html, media_json, created_at, updated_at FROM moments WHERE id = ? LIMIT 1",
                    )
                    .bind(id)
                    .first<Record<string, unknown>>()
                : null;
            if (!row) {
              status = 404;
            } else {
              const author = await db
                .prepare("SELECT id, username, display_name, avatar_url FROM users WHERE id = ? LIMIT 1")
                .bind(row.author_id)
                .first<Record<string, unknown>>();
              const prev = await db
                .prepare(
                  "SELECT id FROM moments WHERE created_at < ? OR (created_at = ? AND id < ?) ORDER BY created_at DESC, id DESC LIMIT 1",
                )
                .bind(row.created_at, row.created_at, id)
                .first<{ id: number }>();
              const next = await db
                .prepare(
                  "SELECT id FROM moments WHERE created_at > ? OR (created_at = ? AND id > ?) ORDER BY created_at ASC, id ASC LIMIT 1",
                )
                .bind(row.created_at, row.created_at, id)
                .first<{ id: number }>();
              data = {
                prefix,
                moment: {
                  id: Number(row.id),
                  authorId: Number(row.author_id),
                  contentMd: String(row.content_md || ""),
                  renderedHtml: String(row.rendered_html || ""),
                  media: safeJsonArray(row.media_json),
                  createdAt: String(row.created_at || ""),
                  updatedAt: String(row.updated_at || ""),
                },
                author: author
                  ? {
                      id: Number(author.id),
                      username: String(author.username || ""),
                      displayName: String(author.display_name || author.username || ""),
                      avatarUrl: String(author.avatar_url || ""),
                    }
                  : null,
                prevId: prev ? Number(prev.id) : null,
                nextId: next ? Number(next.id) : null,
              };
            }
          } catch {
            status = 200;
          }
          return { data, site: ctx.preloadedSite, status };
        },
        render({ data, theme, site: rawSite, render, slots }) {
          const site = rawSite as unknown as ThemeSiteViewModel;
          const DetailPage = getThemePage(theme, "MomentDetail");
          if (DetailPage) {
            return DetailPage({
              model: { site, ...(data as unknown as Record<string, unknown>) },
              slots: { ...(slots as object) },
              render,
            });
          }
          const t = theme as unknown as RinTheme;
          const Layout = t.Layout as unknown as (props: Record<string, unknown>) => unknown;
          return Layout({
            site,
            render,
            headerActions: (slots as { headerActions?: unknown } | null)?.headerActions,
            title: "动态",
            children: null,
          });
        },
      }),
    );
  },
});

export default momentCommentsSsrPlugin;
