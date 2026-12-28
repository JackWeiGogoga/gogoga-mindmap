/**
 * 表格格子与卡片视图内部链接点击 / 中键 / clickEdit 过滤的纯逻辑（不依赖 Obsidian，随 src/editor 同步到脑图）。
 * 第三方插件渲染的无 href / 空 href / 空白 href 内部链接由对方直接绑定异步 click 监听完成跳转，
 * 此处只处理去空白后非空的内部链接（保留 #heading、#^blockid 等页内锚点），其余直接放行。
 */

export const CLICK_EDIT_SKIP_SELECTOR = "a, .tag, input, img, .ggt-secret-btn, .internal-embed";

export type LinkClickResult = "handled" | "passthrough" | "none";

export interface LinkLikeElement {
  dataset?: { href?: string };
  getAttribute(name: string): string | null;
  closest?(selector: string): unknown;
}

export interface ClickEventLike {
  target: unknown;
  button?: number;
  preventDefault(): void;
  stopPropagation(): void;
}

function closestOf<T>(target: unknown, selector: string): T | null {
  if (!target || typeof target !== "object" || !("closest" in target)) return null;
  const host = target as { closest?: (sel: string) => unknown };
  if (typeof host.closest !== "function") return null;
  return host.closest(selector) as T | null;
}

export function internalLinkHref(link: LinkLikeElement | null | undefined): string {
  if (!link) return "";
  return (link.dataset?.href ?? link.getAttribute("href") ?? "").trim();
}

export function handleInternalLinkClick<E extends ClickEventLike>(
  ev: E,
  openLink: ((href: string, ev: E) => void) | undefined,
  opts?: { requireCell?: boolean },
): LinkClickResult {
  const link = closestOf<LinkLikeElement>(ev.target, "a.internal-link");
  if (!link || (opts?.requireCell && !closestOf(link, ".ggt-cell"))) return "none";
  const target = internalLinkHref(link);
  if (!target || !openLink) return "passthrough";
  ev.preventDefault();
  ev.stopPropagation();
  openLink(target, ev);
  return "handled";
}

export function handleInternalLinkAuxClick<E extends ClickEventLike>(
  ev: E,
  openLink: ((href: string, ev: E) => void) | undefined,
): LinkClickResult {
  const link = closestOf<LinkLikeElement>(ev.target, "a.internal-link");
  if (!link || ev.button !== 1) return "none";
  const target = internalLinkHref(link);
  if (!target || !openLink) return "passthrough";
  ev.preventDefault();
  openLink(target, ev);
  return "handled";
}

export function shouldSkipClickEdit(target: unknown): boolean {
  return closestOf(target, CLICK_EDIT_SKIP_SELECTOR) !== null;
}
