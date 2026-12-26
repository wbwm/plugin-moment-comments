import type { TranslationSections } from "@openrin/i18n/async";
import type {} from "./index.ts";

export async function loadMomentCommentsAdminLocale(locale: string): Promise<TranslationSections> {
  switch (locale) {
    case "zh-TW":
      return (await import("./dictionaries/zh-TW.ts")).momentCommentsAdmin;
    case "en":
      return (await import("./dictionaries/en.ts")).momentCommentsAdmin;
    case "ja":
      return (await import("./dictionaries/ja.ts")).momentCommentsAdmin;
    default:
      return (await import("./dictionaries/zh-CN.ts")).momentCommentsAdmin;
  }
}
