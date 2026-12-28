import { internalLinkHref } from "./table/editor/internal-link";

export interface NoteBodyLinkHandlers {
  openLink: (href: string, ev: MouseEvent) => void;
  openLightbox: (img: HTMLImageElement) => void;
  hoverLink?: (ev: MouseEvent, href: string, link: HTMLAnchorElement) => void;
}

/** 备注正文里的双链与图片交互：空/空白 href 内部链接直接放行，也不落入图片灯箱 */
export function bindNoteBodyInteractions(body: HTMLElement, handlers: NoteBodyLinkHandlers): void {
  body.addEventListener("click", (ev) => {
    const target = ev.target as HTMLElement | null;
    const link = target?.closest?.<HTMLAnchorElement>("a.internal-link") ?? null;
    if (link) {
      const href = internalLinkHref(link);
      if (!href) return;
      ev.preventDefault();
      ev.stopPropagation();
      handlers.openLink(href, ev);
      return;
    }
    const img = target?.closest?.<HTMLImageElement>("img") ?? null;
    if (!img) return;
    ev.preventDefault();
    ev.stopPropagation();
    handlers.openLightbox(img);
  });
  body.addEventListener("mouseover", (ev) => {
    const target = ev.target as HTMLElement | null;
    const link = target?.closest?.<HTMLAnchorElement>("a.internal-link") ?? null;
    const href = internalLinkHref(link);
    if (link && href) handlers.hoverLink?.(ev, href, link);
  });
}

/** openLink 入口的空串兜底（不依赖 Obsidian 运行时，便于单测） */
export function runOpenLinkIfNonEmpty(href: string, run: (target: string) => void): boolean {
  const target = href.trim();
  if (!target) return false;
  run(target);
  return true;
}
