import { defineAdminPlugin } from "@openrin/plugin-kernel/admin";
import { MessageSquare } from "lucide-vue-next";
import { loadMomentCommentsAdminLocale } from "./i18n/admin-async.ts";
import { registerMomentCommentsI18n } from "./i18n/index.ts";

registerMomentCommentsI18n();

export const momentCommentsAdminPlugin = defineAdminPlugin({
  id: "moment-comments",
  inject: ["admin"],
  apply(ctx) {
    const admin = ctx.require("admin");
    ctx.onDispose(admin.addLocaleLoader(loadMomentCommentsAdminLocale));
    ctx.onDispose(
      admin.addRoute({
        path: "/moment-comments",
        name: "moment-comments",
        component: () => import("./admin/MomentCommentsPage.vue"),
        meta: { titleKey: "adminMomentComments.title", skeleton: "list" },
      }),
    );
    ctx.onDispose(
      admin.addNavItem({
        id: "moment-comments",
        labelKey: "adminMomentComments.title",
        to: "/moment-comments",
        icon: MessageSquare,
        section: "content",
        order: 35,
      }),
    );
  },
});

export default momentCommentsAdminPlugin;
