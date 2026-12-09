import { buildSvg } from "./export";
import type { MindMapCanvas } from "./canvas";

/**
 * 导出 PDF、导出图片时（#75）：嵌入的脑图换成一张整图（SVG 图片），宽度跟着页面走。
 *
 * 画布是按渲染那一刻的框宽「适应画布」摆好的，打印时页面按纸宽重新排版，但 JS 不会再跑，
 * 图就偏到一边、露出工具栏。截图类插件（Export Image）复制的 DOM 也拿不到画布的状态。
 * 换成图片后不依赖框宽：纸窄就按比例缩小，小图不放大。
 *
 * 认的容器：Obsidian 原生导出 PDF 和 Better Export PDF 都把笔记渲染在 body 下的 `.print` 里；
 * Export Image 先渲染在没挂上的 div 里，挂进 `.export-image-root` 后才截图，所以每次排版后都要再看一次。
 */
export function inExportHost(el: HTMLElement): boolean {
  return el.isConnected && !!el.closest(".print, .export-image-root");
}

const busy = new WeakMap<HTMLElement, number>();

/** 在导出容器里：给 wrap 换上整图；不在就什么都不做。同一个框连着排版几次，只用最后一次的结果 */
export async function snapshotForExport(wrap: HTMLElement, canvas: MindMapCanvas): Promise<void> {
  if (!inExportHost(wrap)) return;
  const id = (busy.get(wrap) ?? 0) + 1;
  busy.set(wrap, id);
  let svg: string;
  try {
    svg = (await buildSvg(canvas, { padding: 16 })).svg;
  } catch {
    return;
  }
  if (busy.get(wrap) !== id || !wrap.isConnected) return;
  let img = wrap.querySelector<HTMLImageElement>(":scope > img.mm-export-snap");
  if (!img) img = wrap.createEl("img", { cls: "mm-export-snap" });
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  wrap.addClass("is-export-snap");
}
