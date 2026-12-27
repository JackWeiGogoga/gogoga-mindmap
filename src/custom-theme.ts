/**
 * 用户自定义主题：在某个内置主题的基础上，按 4 档层级（中心主题 / 主主题 / 子主题 / 第 3 层及以下）
 * 改字体、外形、边框、宽度和连线。不依赖 obsidian，画布和设置页都能用。
 *
 * 落地方式：画布根元素仍挂内置主题的 data-theme（配色兜底），另挂 data-custom="<id>"；
 * 这里生成一段样式表（浅色 + 自动推算的深色）注入页面，用更高的选择器优先级盖掉对应部分。
 * 节点颜色标记（has-color）、手动拖出来的宽度（has-width）、每篇的连线设置仍然优先。
 * 「宽度对齐（同层 / 同父级）」靠量出来的宽度，CSS 做不到，由画布在布局时处理（alignedTiers）。
 */

import { cardAccent, selectionToneOn } from "./panel-colors";
import type { EdgeStyle, ThemeName } from "./theme";

export type Spacing = "compact" | "normal" | "loose";

/** 宽度对齐方式：不对齐 / 同层对齐 / 同父级对齐 */
export type AlignMode = "none" | "level" | "sibling";

/** 节点内文本对齐方式：左对齐 / 居中对齐 / 右对齐 */
export type TextAlignMode = "left" | "center" | "right";

export interface TierStyle {
  fontSize: number;
  bold: boolean;
  italic: boolean;
  color: string;
  /** 背景色；null 为透明 */
  fill: string | null;
  /** 下划线式：没有底色，文字下面一条线（线由连线画过去） */
  underline: boolean;
  radius: number;
  borderStyle: "none" | "solid" | "dashed";
  borderWidth: number;
  borderColor: string;
  /** 最大宽度：内容短就按内容，超过就在这里换行；null 为沿用默认上限 */
  maxWidth: number | null;
  /** 宽度对齐：不对齐 / 同层统一成最宽那个的宽度 / 只在同一父节点下的兄弟间统一 */
  align: AlignMode;
  /** 节点内文本对齐：左对齐（默认）/ 居中对齐 / 右对齐 */
  textAlign: TextAlignMode;
  /** 连到这一层的线；中心主题这一档不用 */
  lineColor: string;
  lineWidth: number;
}

export interface CustomTheme {
  id: string;
  name: string;
  base: ThemeName;
  edge: EdgeStyle;
  sharp: boolean;
  dashed: boolean;
  branchColors: boolean;
  spacing: Spacing;
  /** 画布背景色（#51）；没有就跟着基础主题 / Obsidian 的背景 */
  canvasBg?: string | null;
  /** 0 中心主题 · 1 主主题 · 2 子主题 · 3 第 3 层及以下 */
  tiers: TierStyle[];
}

export const CUSTOM_PREFIX = "custom-";
export const PREVIEW_ID = "custom-preview";

export const SPACING_LAYOUT: Record<Spacing, { gapRoot: number; gapLevel: number; gapSibling: number; gapMain: number }> = {
  compact: { gapRoot: 72, gapLevel: 26, gapSibling: 8, gapMain: 26 },
  normal: { gapRoot: 96, gapLevel: 36, gapSibling: 12, gapMain: 40 },
  loose: { gapRoot: 120, gapLevel: 50, gapSibling: 18, gapMain: 56 },
};

let registry: CustomTheme[] = [];
let preview: CustomTheme | null = null;

export function setCustomThemes(list: CustomTheme[]): void {
  registry = list;
}

export function getCustomThemes(): CustomTheme[] {
  return registry;
}

/** 编辑器的实时预览用一个临时主题，不进设置 */
export function setPreviewTheme(theme: CustomTheme | null): void {
  preview = theme ? { ...theme, id: PREVIEW_ID } : null;
}

export function getCustomTheme(id: string): CustomTheme | undefined {
  if (id === PREVIEW_ID) return preview ?? undefined;
  return registry.find((t) => t.id === id);
}

/** 兼容旧存档里的 boolean（true→level，false→none）以及更早期的固定宽度 width 字段 */
export function normalizeAlign(v: unknown, legacyWidth?: number | null): AlignMode {
  if (v === "level" || v === "sibling" || v === "none") return v;
  if (v === true) return "level";
  if (v === false) return "none";
  return legacyWidth ? "level" : "none";
}

/** 兼容旧存档缺失或非法的文本对齐取值，一律回落为左对齐 */
export function normalizeTextAlign(v: unknown): TextAlignMode {
  return v === "center" || v === "right" || v === "left" ? v : "left";
}

/**
 * 旧版的「固定宽度」（width）换成「最大宽度 + 同层对齐」：最接近原来整齐的效果，
 * 只是短内容的层不再被撑到那么宽；同时兼容旧存档里 boolean 类型的 align
 */
export function normalizeCustomTheme(theme: CustomTheme): CustomTheme {
  // 存档里可能是旧格式：有 width、没有 maxWidth / align / textAlign，或 align 是 boolean
  const tiers = theme.tiers.map(
    (t: Partial<Omit<TierStyle, "align" | "textAlign">> & { align?: unknown; textAlign?: unknown; width?: number | null }): TierStyle => {
      const { width: legacy, align, textAlign, ...rest } = t;
      return {
        ...(rest as Omit<TierStyle, "align" | "textAlign">),
        maxWidth: rest.maxWidth ?? legacy ?? null,
        align: normalizeAlign(align, legacy),
        textAlign: normalizeTextAlign(textAlign),
      };
    },
  );
  return { ...theme, tiers };
}

/** 哪几档开了宽度对齐（同层 / 同父级）；不是自定义主题或全是不对齐就返回 null */
export function alignedTiers(themeId: string): AlignMode[] | null {
  const th = getCustomTheme(themeId);
  if (!th) return null;
  const modes = th.tiers.map((t) => normalizeAlign(t.align));
  return modes.some((m) => m !== "none") ? modes : null;
}

export function newCustomThemeId(): string {
  return CUSTOM_PREFIX + Math.random().toString(36).slice(2, 8);
}

// ---------- 颜色 ----------

function parseColor(c: string): [number, number, number] | null {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c.trim());
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].replace(/./g, (x) => x + x) : hex[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
  }
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(c.trim());
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null;
}

export function toHex(c: string): string {
  const v = parseColor(c);
  return v ? "#" + v.map((x) => x.toString(16).padStart(2, "0")).join("") : c;
}

function rgbToHsl([r, g, b]: [number, number, number]): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function hsl(h: number, s: number, l: number): string {
  return `hsl(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

/**
 * 深色模式自动推算：浅底变深底（保留色相、降饱和），深字变浅字，太暗的线和边框提亮。
 * 本来就深的底色（比如中心主题的深蓝）、本来就浅的文字不动。
 */
export function darkVariant(c: string, role: "fill" | "text" | "stroke"): string {
  const v = parseColor(c);
  if (!v) return c;
  const [h, s, l] = rgbToHsl(v);
  if (role === "fill") return l > 0.55 ? hsl(h, s * 0.45, 0.16 + (1 - l) * 0.35) : c;
  if (role === "text") return l < 0.5 ? hsl(h, Math.min(s, 0.25), 0.88) : c;
  return l < 0.45 ? hsl(h, s * 0.7, 0.68) : c;
}

/** 「画布背景」色板里的浅色；深色模式按 darkVariant 换成对应的深色 */
export const CANVAS_COLORS: readonly string[] = ["#ffffff", "#f7f5ef", "#fdf6e3", "#fff4e0", "#fdeeee", "#fbeef6", "#f3effc", "#edf3fd", "#e8f6f8", "#eaf7ee", "#f1f5e6", "#f2f3f5"];

/** frontmatter 里的 mindmap-background：只认 #rgb / #rrggbb，别的当没写（不把任意内容塞进样式） */
export function canvasColor(v: string | null | undefined): string | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((v ?? "").trim());
  return m ? toHex(`#${m[1]}`).toLowerCase() : null;
}

// ---------- 样式表 ----------

/** 和 styles.css 一样，跟着当前容器的明暗变量选色。 */
function themeColor(light: string, dark: string): string {
  return light === dark ? light : `var(--gg-mm-if-light, ${light}) var(--gg-mm-if-dark, ${dark})`;
}

function tierRules(sel: string, t: TierStyle, depth: number, theme: CustomTheme): string {
  const col = (c: string, role: "fill" | "text" | "stroke") => themeColor(c, darkVariant(c, role));
  const node = `${sel} .gg-mm-node[data-depth="${depth}"]`;
  const border = t.borderStyle === "none" || t.underline ? "none" : `${t.borderWidth}px ${t.borderStyle} ${col(t.borderColor, "stroke")}`;
  const out = [
    `${node} { font-size: calc(${t.fontSize}px * var(--mm-font-scale, 1) * var(--mm-text-scale, 1)); font-weight: ${t.bold ? 600 : 400}; font-style: ${t.italic ? "italic" : "normal"}; }`,
    `${node}:not(.is-underline) { border-radius: ${t.radius}px; border: ${border}; }`,
  ];
  if (t.borderStyle !== "none" && !t.underline) {
    out.push(`${node}:not(.is-underline) { --mm-border-default: ${col(t.borderColor, "stroke")}; }`);
    out.push(`${node}:not(.is-underline):is(.has-border, .has-no-border) { border: none; }`);
  }
  // 最大宽度管的是文字在哪儿换行；节点里的表格有自己的「节点里表格的最大宽度」设置，不受它限制（群友反馈：表格大时被卡在这里）
  if (t.maxWidth) out.push(`${node}:not(.has-width):not(.has-table) { max-width: ${t.maxWidth}px; }`);
  const textAlign = normalizeTextAlign(t.textAlign);
  if (textAlign !== "left") {
    const target = `${node}:not(.has-image):not(.has-table):not(.has-frame):not([data-panel])`;
    const justify = textAlign === "center" ? "center" : "flex-end";
    const gridJustify = textAlign === "center" ? "center" : "end";
    out.push(`${target} { justify-content: ${justify}; }`);
    out.push(`${target} > .mm-label, ${target} > .mm-has-editor .cm-content { text-align: ${textAlign}; }`);
    if (textAlign === "right") {
      out.push(`${target}.has-progress-below { justify-content: ${gridJustify}; }`);
    }
    out.push(`${target}.has-progress-below > .mm-progress { justify-self: ${gridJustify}; }`);
  }
  // 彩虹分支打开时主主题用分支色填充，这里不抢
  const branchFill = theme.branchColors && depth === 1;
  if (!branchFill) {
    out.push(`${node}:not(.has-color):not(.is-underline) { background: ${t.fill ? col(t.fill, "fill") : "transparent"}; color: ${col(t.color, "text")}; }`);
    if (t.fill) {
      const lightTone = selectionToneOn(t.fill);
      const darkTone = selectionToneOn(darkVariant(t.fill, "fill"));
      const selBg = themeColor(`var(--mm-edit-sel-on-${lightTone}-bg)`, `var(--mm-edit-sel-on-${darkTone}-bg)`);
      const selFg = themeColor(`var(--mm-edit-sel-on-${lightTone}-fg)`, `var(--mm-edit-sel-on-${darkTone}-fg)`);
      out.push(`${node}:not(.has-color):not(.is-underline):not([data-panel]) { --mm-edit-sel-bg: ${selBg}; --mm-edit-sel-fg: ${selFg}; }`);
    } else {
      out.push(`${node}:not(.has-color):not(.is-underline):not([data-panel]) { --mm-edit-sel-bg: var(--mm-edit-sel-neutral-bg); --mm-edit-sel-fg: var(--mm-edit-sel-neutral-fg); }`);
    }
  }
  out.push(`${node}.is-underline:not(.has-color) { color: ${col(t.color, "text")}; }`);
  if (depth > 0) out.push(`${sel} .mm-edge[data-depth="${depth}"] { stroke: ${col(t.lineColor, "stroke")}; stroke-width: ${t.lineWidth}px; }`);
  return out.join("\n");
}

export function customThemeCss(themes: CustomTheme[]): string {
  const parts: string[] = [];
  for (const th of themes) {
    const sel = `.gg-mm-root[data-custom="${th.id}"]`;
    // 画布背景：写进 --mm-bg，折叠按钮、文字描边、导出图片的底色都跟着变；深色模式自动推一个深底
    if (th.canvasBg) {
      parts.push(`${sel} { --mm-bg: ${themeColor(th.canvasBg, darkVariant(th.canvasBg, "fill"))}; }`);
    }
    // 框图的卡片按主题的主色调淡：中心主题的底色 → 主主题的底色 → 主主题的线条色
    const accent = cardAccent([th.tiers[0]?.fill ?? null, th.tiers[1]?.fill ?? null, th.tiers[1]?.lineColor ?? null]);
    if (accent) {
      parts.push(`${sel} { --mm-card-accent: ${themeColor(accent.light, accent.dark)}; }`);
    }
    th.tiers.forEach((t, depth) => parts.push(tierRules(sel, t, depth, th)));
  }
  return parts.join("\n");
}

/** 层级在 4 档里的位置：第 3 层及更深都归最后一档 */
export function tierOf(relDepth: number): number {
  return Math.min(Math.max(relDepth, 0), 3);
}
