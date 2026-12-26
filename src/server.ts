import { defineServerPlugin } from "@openrin/plugin-kernel/server";
import { MOMENT_COMMENTS_MIGRATIONS, MOMENT_COMMENTS_OWNED_TABLES } from "./migrations.ts";

export { MOMENT_COMMENTS_MIGRATIONS };

export const momentCommentsServerPlugin = defineServerPlugin({
  id: "moment-comments",
  name: "Moment Comments",
  description: "Guest and member comments on moments with moderation",
  defaultEnabled: true,
  ownedTables: MOMENT_COMMENTS_OWNED_TABLES,
  migrations: MOMENT_COMMENTS_MIGRATIONS,
  inject: { required: ["router"] },
  apply(ctx) {
    const router = ctx.require("router");
    ctx.onDispose(
      router.lazy("/v1/moment-comments", () =>
        import("./server/routes-public.ts").then((m) => m.createPublicMomentCommentsRoutes()),
      ),
    );
    ctx.onDispose(
      router.lazy("/v1/admin/moment-comments", () =>
        import("./server/routes-admin.ts").then((m) => m.createAdminMomentCommentsRoutes()),
      ),
    );
  },
});

export default momentCommentsServerPlugin;
