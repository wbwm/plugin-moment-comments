import {
  type AssertExactDictionary,
  type FlattenDictionaryKeys,
  registerTranslations,
} from "@openrin/i18n";
import { momentCommentsAdmin as enAdmin } from "./dictionaries/en.ts";
import { momentCommentsAdmin as jaAdmin } from "./dictionaries/ja.ts";
import { momentCommentsAdmin as zhCNAdmin } from "./dictionaries/zh-CN.ts";
import { momentCommentsAdmin as zhTWAdmin } from "./dictionaries/zh-TW.ts";

type _ExactZhCN = AssertExactDictionary<typeof enAdmin, typeof zhCNAdmin>;
type _ExactZhTW = AssertExactDictionary<typeof enAdmin, typeof zhTWAdmin>;
type _ExactJa = AssertExactDictionary<typeof enAdmin, typeof jaAdmin>;
void (null as unknown as _ExactZhCN | _ExactZhTW | _ExactJa);

export type MomentCommentsTranslationKey = FlattenDictionaryKeys<typeof enAdmin>;

type MomentCommentsKeyMap = {
  readonly [K in MomentCommentsTranslationKey]: true;
};

declare module "@openrin/i18n" {
  interface I18nKeyRegistry extends MomentCommentsKeyMap {}
}

let registered = false;

export function registerMomentCommentsI18n(): void {
  if (registered) return;
  registered = true;
  registerTranslations("en", enAdmin);
  registerTranslations("zh-CN", zhCNAdmin);
  registerTranslations("zh-TW", zhTWAdmin);
  registerTranslations("ja", jaAdmin);
}
