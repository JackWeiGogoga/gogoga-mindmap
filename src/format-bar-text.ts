/** 脑图自己给共用格式栏（format-bar.ts）的文案和色块说明；format-bar.ts 和表格共用，不能引用脑图的 i18n */

import { type ColorKind, THEME_HIGHLIGHT } from "./color-palette";
import { colorName } from "./color-names";
import { type FormatBarText } from "./format-bar";
import { paletteText, t } from "./i18n";

/** 颜色的说明：🔴 这些和主题高亮用文字，其余就是色值；文字颜色在设置里起了名字的写成「核心观点（#e03e3e）」 */
export function colorTitle(color: string, kind?: ColorKind): string {
  const base = color === THEME_HIGHLIGHT ? t("palette.themeHighlight") : color;
  const name = kind === "text" ? colorName("text", color) : "";
  return name ? t("color.named", { name, color: base }) : base;
}

/** underlineKey / linkKey：快捷键说明，比如 ⌘U、⌘K */
export function formatBarText(underlineKey: string, linkKey = ""): FormatBarText {
  return {
    bold: t("format.bold"),
    italic: t("format.italic"),
    strike: t("format.strike"),
    underline: t("format.underline", { key: underlineKey }),
    highlight: t("format.highlight"),
    clear: t("format.clear"),
    textColor: t("bar.textColor"),
    highlightColor: t("bar.highlight"),
    textMore: t("palette.textMore"),
    bgMore: t("palette.bgMore"),
    noText: t("palette.noText"),
    noHighlight: t("palette.noHighlight"),
    themeHighlight: t("palette.themeHighlight"),
    link: t("format.link", { key: linkKey }),
    palette: paletteText(),
  };
}
