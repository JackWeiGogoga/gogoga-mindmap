/**
 * 导出：把当前画布序列化成自包含的 SVG（连线用原生 path，节点用 foreignObject 内联样式），
 * 再按需光栅化成 PNG。不依赖第三方库。
 */

import type { MindMapCanvas } from "./canvas";
import { t } from "./i18n";

const INLINE_PROPS = [
  "position", "left", "top", "width", "height", "box-sizing", "display", "align-items", "justify-content", "gap", "flex",
  "padding", "margin", "border", "border-radius", "border-bottom", "background-color", "color", "opacity",
  "font-family", "font-size", "font-weight", "font-style", "line-height", "letter-spacing", "text-align", "text-decoration",
  "white-space", "overflow-wrap", "word-break", "max-width", "vertical-align",
  // 节点里的表格：导出时去掉了类名，不写的话表格按浏览器默认格子间隔 2px 排，比画面上高一截，最后一行伸出节点
  "border-collapse", "border-spacing", "border-top", "border-left", "border-right", "table-layout", "background-image",
  // 展开的备注：超出最大高度的部分照画面裁掉，底部渐隐
  "overflow", "max-height", "mask-image", "-webkit-mask-image",
  "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin",
  // 表格结构的格子线画在 outline 上
  "outline", "outline-offset",
];

export interface ExportOptions {
  padding?: number;
  /** 传 null 表示透明背景 */
  background?: string | null;
  /** 把页面里 @font-face 声明的字体（比如 Obsidian 自带的 Inter）内嵌进 SVG，默认开 */
  embedFonts?: boolean;
}

/** 带阴影的框图卡片（styles.css 里同一个条件）：有备注时阴影归备注，不填充的没有 */
const CARD_SHADOW = '[data-panel="card"]:not(.has-panel-note, .is-card-nofill)';

const fontCssCache = new Map<string, Promise<string>>();

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error ?? new Error(t("export.readFailed")));
    r.readAsDataURL(blob);
  });
}

/** 收集页面样式表里指定字体族的 @font-face，把字体文件抓下来变成 data URL */
async function collectFontCss(families: string[]): Promise<string> {
  const key = families.join("|").toLowerCase();
  const cached = fontCssCache.get(key);
  if (cached) return cached;
  const task = (async () => {
    const wanted = new Set(families.map((f) => f.toLowerCase()));
    const parts: string[] = [];
    for (const sheet of Array.from(document.styleSheets)) {
      let rules: CSSRuleList;
      try {
        rules = sheet.cssRules;
      } catch {
        continue;
      }
      for (const rule of Array.from(rules)) {
        if (!(rule instanceof CSSFontFaceRule)) continue;
        const fam = rule.style.getPropertyValue("font-family").replace(/["']/g, "").trim();
        if (!wanted.has(fam.toLowerCase())) continue;
        const m = /url\(["']?([^"')]+)["']?\)/.exec(rule.style.getPropertyValue("src"));
        if (!m) continue;
        try {
          const url = new URL(m[1], sheet.href ?? location.href).toString();
          const blob = await (await fetch(url)).blob();
          const data = await blobToDataUrl(blob);
          const style = rule.style.getPropertyValue("font-style") || "normal";
          const weight = rule.style.getPropertyValue("font-weight") || "normal";
          parts.push(`@font-face{font-family:"${fam}";font-style:${style};font-weight:${weight};src:url(${data})}`);
        } catch {
          // 抓不到就退回系统字体
        }
      }
    }
    return parts.join("");
  })();
  fontCssCache.set(key, task);
  return task;
}

let mathCssCache: Promise<string> | null = null;

/**
 * MathJax 的 CHTML 输出靠页面里一张 <style id="MJX-CHTML-styles"> 和自带字体，
 * 进了 SVG 的 foreignObject 就没了。把整张表连同字体（转 data URL）搬进去。
 */
function collectMathJaxCss(): Promise<string> {
  if (mathCssCache) return mathCssCache;
  mathCssCache = (async () => {
    const style = document.getElementById("MJX-CHTML-styles") as HTMLStyleElement | null;
    // 字符规则是 MathJax 用 insertRule 动态加的，textContent 里没有，要从 CSSOM 序列化
    let css = "";
    try {
      css = [...(style?.sheet?.cssRules ?? [])].map((r) => r.cssText).join("\n");
    } catch {
      css = style?.textContent ?? "";
    }
    if (!css) return "";
    const urls = [...new Set([...css.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map((m) => m[1]))];
    for (const url of urls) {
      try {
        const blob = await (await fetch(url)).blob();
        const data = await blobToDataUrl(blob);
        css = css.split(url).join(data);
      } catch {
        // 抓不到的字体就留原样
      }
    }
    return css;
  })();
  return mathCssCache;
}

export interface SvgExport {
  svg: string;
  width: number;
  height: number;
  /** 分页导出 PDF 用：同一张图拆开的各个部分（坐标都是导出图里的） */
  parts?: SvgParts;
}

interface SvgParts {
  fontCss: string;
  bg: string | null;
  /** 外框和连线（已带平移） */
  shapes: string;
  /** 节点层外壳的开头（不含结尾的 </div>） */
  shellOpen: string;
  /** 节点层里每个元素：上下边（导出图坐标，量不到是 NaN）和序列化好的内容 */
  items: { top: number; bottom: number; html: string }[];
}

function inlineStyles(orig: Element, clone: Element): void {
  const cs = getComputedStyle(orig);
  const target = clone as HTMLElement | SVGElement;
  for (const prop of INLINE_PROPS) {
    const v = cs.getPropertyValue(prop);
    if (v) target.style.setProperty(prop, v);
  }
  const oc = orig.children;
  const cc = clone.children;
  for (let i = 0; i < oc.length; i++) inlineStyles(oc[i], cc[i]);
}

export interface RectBox { left: number; top: number; right: number; bottom: number; }

/** 计算导出画布包围盒：若额外元素（如最外缘折叠徽章）超出 pad 留白，只扩对应边 */
export function exportBox(
  bounds: { x: number; y: number; w: number; h: number },
  pad: number,
  extras: readonly RectBox[],
  margin = 4,
): { width: number; height: number; ox: number; oy: number } {
  let x0 = bounds.x - pad;
  let y0 = bounds.y - pad;
  let x1 = bounds.x + bounds.w + pad;
  let y1 = bounds.y + bounds.h + pad;
  for (const r of extras) {
    if (r.right <= r.left || r.bottom <= r.top) continue;
    x0 = Math.min(x0, r.left - margin);
    y0 = Math.min(y0, r.top - margin);
    x1 = Math.max(x1, r.right + margin);
    y1 = Math.max(y1, r.bottom + margin);
  }
  return { width: Math.ceil(x1 - x0), height: Math.ceil(y1 - y0), ox: -x0, oy: -y0 };
}

export async function buildSvg(canvas: MindMapCanvas, opts: ExportOptions = {}): Promise<SvgExport> {
  const bounds = canvas.getBounds();
  if (!bounds) throw new Error(t("export.nothing"));
  const pad = opts.padding ?? 32;
  const { nodes, edges } = canvas.layers;
  const scale = canvas.el.getBoundingClientRect().width / Math.max(1, canvas.el.clientWidth);
  const zoom = (canvas as unknown as { k: number }).k || 1;
  const unit = (scale || 1) * zoom;
  const toggleBoxes: RectBox[] = [];
  if (unit > 0) {
    const nodesRect = nodes.getBoundingClientRect();
    nodes.querySelectorAll<HTMLElement>(".mm-toggle.is-folded").forEach((el) => {
      const tr = el.getBoundingClientRect();
      toggleBoxes.push({
        left: (tr.left - nodesRect.left) / unit,
        top: (tr.top - nodesRect.top) / unit,
        right: (tr.right - nodesRect.left) / unit,
        bottom: (tr.bottom - nodesRect.top) / unit,
      });
    });
  }
  const { width, height, ox, oy } = exportBox(bounds, pad, toggleBoxes);

  const boxes = [...edges.querySelectorAll<SVGRectElement>("rect.mm-box, rect.mm-panel")]
    .filter((r) => r.style.display !== "none")
    .map((r) => {
      const cs = getComputedStyle(r);
      const a = (k: string) => r.getAttribute(k) ?? "0";
      return `<rect x="${a("x")}" y="${a("y")}" width="${a("width")}" height="${a("height")}" rx="${a("rx")}" fill="${cs.fill}" fill-opacity="${cs.fillOpacity}" stroke="${cs.stroke}" stroke-opacity="${cs.strokeOpacity}" stroke-width="${cs.strokeWidth}" stroke-dasharray="${cs.strokeDasharray}"/>`;
    });
  // 连线和概要的括号；用不上的 path 只是藏起来（display: none）留着复用，不能导出去
  const paths = [...edges.querySelectorAll<SVGPathElement>("path")].filter((p) => p.style.display !== "none" && !p.classList.contains("is-peek") && !p.classList.contains("mm-rel-hit") && !p.classList.contains("mm-rel-guide") && !p.classList.contains("mm-summary-hit") && !p.classList.contains("mm-rel-draft")).map((p) => {
    const cs = getComputedStyle(p);
    const d = p.getAttribute("d") ?? "";
    const dash = cs.strokeDasharray && cs.strokeDasharray !== "none" ? ` stroke-dasharray="${cs.strokeDasharray}"` : "";
    // 标注的尖角是填色的三角形，其余都是线
    if (p.classList.contains("mm-callout-tail")) return `<path d="${d}" fill="${cs.fill}" stroke="none"/>`;
    if (p.classList.contains("mm-rel-arrow")) return `<path d="${d}" fill="${cs.fill}" fill-opacity="${cs.opacity}" stroke="none"/>`;
    if (p.classList.contains("mm-rel-line")) return `<path d="${d}" fill="none" stroke="${cs.stroke}" stroke-opacity="${cs.opacity}" stroke-width="${cs.strokeWidth}" stroke-linecap="${cs.strokeLinecap}"${dash}/>`;
    return `<path d="${d}" fill="none" stroke="${cs.stroke}" stroke-width="${cs.strokeWidth}" stroke-linecap="${cs.strokeLinecap}" stroke-linejoin="${cs.strokeLinejoin}"${dash}/>`;
  });

  const clone = nodes.cloneNode(true) as HTMLElement;
  inlineStyles(nodes, clone);
  // 折叠徽章靠 transform 偏移与居中：内联样式不含 transform，这里只补给保留下来的折叠徽章
  const origFolded = nodes.querySelectorAll<HTMLElement>(".mm-toggle.is-folded");
  const cloneFolded = clone.querySelectorAll<HTMLElement>(".mm-toggle.is-folded");
  origFolded.forEach((el, i) => {
    const tr = getComputedStyle(el).transform;
    if (tr && tr !== "none") cloneFolded[i].style.transform = tr;
  });
  // 记下节点层里每个元素的上下边，分页导出 PDF 时按它们找切开的位置、决定每页放哪些
  const spans: [number, number][] = Array.from(nodes.children).map((el, i) => {
    const h = el as HTMLElement;
    (clone.children[i] as HTMLElement).dataset.ggSpan = String(i);
    return h.offsetHeight ? [h.offsetTop + oy, h.offsetTop + h.offsetHeight + oy] : [NaN, NaN];
  });
  // 节点里的图片：SVG 图像不能加载外部资源，转成 data URL 内嵌
  const origImgs = nodes.querySelectorAll<HTMLImageElement>("img");
  const cloneImgs = clone.querySelectorAll<HTMLImageElement>("img");
  await Promise.all(
    [...origImgs].map(async (img, i) => {
      try {
        const blob = await (await fetch(img.src)).blob();
        cloneImgs[i].src = await blobToDataUrl(blob);
      } catch {
        cloneImgs[i].remove();
      }
      cloneImgs[i].removeAttribute("srcset");
      cloneImgs[i].style.width = `${img.clientWidth}px`;
      cloneImgs[i].style.height = `${img.clientHeight}px`;
    }),
  );
  // 节点里的视频：SVG 里放不了播放器，换成当前这一帧的截图（取不到就是一块黑底）；挡板、激活按钮去掉
  const origVideos = nodes.querySelectorAll<HTMLVideoElement>("video");
  const cloneVideos = clone.querySelectorAll<HTMLVideoElement>("video");
  origVideos.forEach((v, i) => {
    const still = createEl("img");
    still.setCssStyles({ width: `${v.clientWidth}px`, height: `${v.clientHeight}px`, display: "block", background: "#000", borderRadius: "6px", objectFit: "contain" });
    try {
      const c = createEl("canvas");
      c.width = v.videoWidth || v.clientWidth;
      c.height = v.videoHeight || v.clientHeight;
      c.getContext("2d")?.drawImage(v, 0, 0, c.width, c.height);
      still.src = c.toDataURL("image/png");
    } catch {
      still.removeAttribute("src");
    }
    cloneVideos[i].replaceWith(still);
  });
  // 音频没有画面：留一行文件名
  clone.querySelectorAll<HTMLAudioElement>("audio").forEach((a) => {
    const name = decodeURIComponent((a.getAttribute("src") ?? "").split(/[?#]/)[0].split("/").pop() ?? "");
    a.replaceWith(createSpan({ text: `♪ ${name}` }));
  });
  clone.querySelectorAll(".mm-frame-shield").forEach((x) => x.remove());
  // 单行标签禁止换行：导出环境的字体若略宽，宁可溢出也不要多出一行
  const origLabels = nodes.querySelectorAll<HTMLElement>(".mm-label, .mm-summary-text");
  const cloneLabels = clone.querySelectorAll<HTMLElement>(".mm-label, .mm-summary-text");
  origLabels.forEach((label, i) => {
    const lh = parseFloat(getComputedStyle(label).lineHeight) || 20;
    const h = label.getBoundingClientRect().height / (scale || 1);
    if (h / zoom > lh * 1.5) return;
    // 里面的加粗、斜体、链接也各自内联了 white-space（pre-wrap 等），只改外层管不住它们：一起换成不折行的写法
    for (const el of [cloneLabels[i], ...Array.from(cloneLabels[i].querySelectorAll<HTMLElement>("*"))]) {
      if (el.closest("mjx-container, .katex")) continue;
      const ws = el.style.getPropertyValue("white-space");
      const to = NO_WRAP[ws];
      if (to) el.style.setProperty("white-space", to);
    }
  });
  // 节点里嵌入的脑图预览：导出时换成一张写着脑图名字的卡片（里面那张图靠插件样式排版，去掉类名后会散掉）；克隆出来的不在页面上量不出尺寸，用预览框上写的宽高
  clone.querySelectorAll<HTMLElement>(".mm-map-preview").forEach((p) => {
    const card = createDiv({ text: `🗺 ${(p.dataset.link ?? "").split(/[#|]/)[0].split("/").pop()?.replace(/\.md$/i, "") ?? ""}` });
    card.setCssStyles({ display: "flex", alignItems: "center", justifyContent: "center", width: p.style.getPropertyValue("--mm-map-w") || "320px", height: p.style.getPropertyValue("--mm-map-h") || "200px", boxSizing: "border-box", border: "1px solid #d0d0d0", borderRadius: "8px", fontSize: "13px", color: "#666" });
    p.replaceWith(card);
  });
  clone.querySelectorAll(".mm-toggle:not(.is-folded), .mm-img-handle, .mm-width-handle, .mm-range-handle, .mm-summary-handle, .mm-rel-handle, .mm-callout-icon, .mm-callout.is-peek, .mm-note-card-fold, .mm-note-card-resize, .mm-note-table-extract, .mm-quiz-tag, .mm-pdf-jump, .ggt-corner, .ggt-fs-btn, .ggt-add, .ggt-handle, .ggt-resize, .ggt-fill, .ggt-fill-preview, .ggt-range-box, .ggt-cross-band, .ggt-input, .ggt-suggest").forEach((t) => t.remove());
  clone.querySelectorAll(".is-selected, .is-drop-target, .mm-rel-label.is-active").forEach((n) => {
    (n as HTMLElement).setCssStyles({ boxShadow: "none" });
  });
  // 框图的卡片带一点阴影；只取卡片自己的，选中、搜索那圈不导出
  const shadow = getComputedStyle(canvas.el).getPropertyValue("--mm-card-shadow").trim();
  if (shadow) clone.querySelectorAll<HTMLElement>(`.gg-mm-node${CARD_SHADOW}, .mm-note-card.is-panel-note`).forEach((n) => n.setCssStyles({ boxShadow: shadow }));
  // 去掉类名让导出不依赖插件 CSS；但 MathJax 的字形靠 .mjx-cXXXX::before 的 content 规则，那一棵要保留
  clone.querySelectorAll("[class]").forEach((n) => {
    if (!n.closest("mjx-container")) n.removeAttribute("class");
  });
  clone.querySelectorAll("[contenteditable]").forEach((n) => n.removeAttribute("contenteditable"));
  clone.setCssStyles({ position: "absolute", left: `${ox}px`, top: `${oy}px` });
  const ser = new XMLSerializer();
  const items = (Array.from(clone.children) as HTMLElement[]).map((k) => {
    const span = spans[Number(k.dataset.ggSpan)] ?? [NaN, NaN];
    k.removeAttribute("data-gg-span");
    return { top: span[0], bottom: span[1], html: ser.serializeToString(k) };
  });
  const shell = ser.serializeToString(clone.cloneNode(false));
  const shellOpen = shell.slice(0, shell.lastIndexOf("</div>"));
  const xhtml = shellOpen + items.map((x) => x.html).join("") + "</div>";

  const bg = opts.background === undefined ? getComputedStyle(canvas.el).backgroundColor : opts.background;
  let fontCss = "";
  if (opts.embedFonts !== false) {
    const families = getComputedStyle(canvas.el).fontFamily.split(",").map((f) => f.replace(/["']/g, "").trim()).filter(Boolean);
    fontCss = await collectFontCss(families);
    if (clone.querySelector("mjx-container")) fontCss += await collectMathJaxCss();
  }
  const shapes = `<g transform="translate(${ox} ${oy})">${boxes.join("")}${paths.join("")}</g>`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    (fontCss ? `<defs><style>${fontCss}</style></defs>` : "") +
    (bg ? `<rect width="100%" height="100%" fill="${bg}"/>` : "") +
    shapes +
    `<foreignObject x="0" y="0" width="${width}" height="${height}">` +
    `<div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:${width}px;height:${height}px;overflow:hidden">${xhtml}</div>` +
    `</foreignObject></svg>`;
  return { svg, width, height, parts: { fontCss, bg: bg || null, shapes, shellOpen, items } };
}

/**
 * 长图分页：页宽是图宽，页高按 A4 竖版比例（至少 800）。切口尽量放在节点之间的空隙里，
 * 找不到（一个元素比一页还高）就硬切。返回每页的上下边（导出图坐标）
 */
export function pageBands(height: number, width: number, items: { top: number; bottom: number }[]): { pageH: number; bands: [number, number][] } {
  const pageH = Math.max(800, Math.round(width * 1.414));
  if (height <= pageH * 1.15) return { pageH: height, bands: [[0, height]] };
  const spans = items.filter((x) => !Number.isNaN(x.top));
  const straddles = (c: number) => spans.some((x) => x.top < c && x.bottom > c);
  const bands: [number, number][] = [];
  for (let y = 0; y < height; ) {
    const target = y + pageH;
    if (target >= height) {
      bands.push([y, height]);
      break;
    }
    const lo = y + pageH * 0.6;
    const cands = [target, ...spans.map((x) => x.bottom + 6).filter((c) => c > lo && c < target)].sort((a, b) => b - a);
    const cut = cands.find((c) => !straddles(c)) ?? target;
    bands.push([y, cut]);
    y = cut;
  }
  return { pageH, bands };
}

/** 能折行的 white-space → 保留空白方式相同、但不折行的写法 */
const NO_WRAP: Record<string, string> = { normal: "nowrap", "pre-line": "nowrap", "pre-wrap": "pre", "break-spaces": "pre" };

const MAX_CANVAS_SIDE = 32000;
const MAX_CANVAS_AREA = 2.5e8;

export async function svgToPng(exp: SvgExport, scale = 2): Promise<Blob> {
  const img = new Image();
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(exp.svg)}`;
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error(t("export.svgRenderFailed")));
    img.src = url;
  });
  // 浏览器画布有上限（每边 32767 像素、总共约 2.68 亿像素），超了画不出、toBlob 拿到空的：大图按上限缩小倍数
  scale = Math.min(scale, MAX_CANVAS_SIDE / exp.width, MAX_CANVAS_SIDE / exp.height, Math.sqrt(MAX_CANVAS_AREA / (exp.width * exp.height)));
  const c = createEl("canvas");
  c.width = Math.round(exp.width * scale);
  c.height = Math.round(exp.height * scale);
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error(t("export.noCanvas"));
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0);
  return new Promise<Blob>((resolve, reject) => {
    c.toBlob((b) => (b ? resolve(b) : reject(new Error(t("export.pngEncodeFailed")))), "image/png");
  });
}

/**
 * SVG → PDF（只在桌面端）：在一个不显示的窗口里打开导出的 SVG 打印成 PDF，文字和线条都是矢量的。不长的图按图的大小打成一页；很长的图分页（见 pageBands）。
 * Chromium 一页最大 200 英寸，图再大就整体缩小放进一页
 */
/** PDF 要打印的整页 HTML：不长的图一页，很长的图按 A4 比例分页。电脑上交给隐藏窗口打印，手机上交给系统打印 */
export function pdfHtml(exp: SvgExport, fit = false): string {
  const MAX = 200 * 96;
  const parts = exp.parts;
  const paged = parts ? pageBands(exp.height, exp.width, parts.items) : null;
  let html: string;
  if (parts && paged && paged.bands.length > 1) {
    // 长图分成多页：整张图一页的话，几十英寸高的一页让 PDF 查看器一次画完会卡死（Obsidian 自带的查看器也是），字也被缩得很小
    const k = Math.min(1, MAX / exp.width);
    const W = Math.max(1, Math.floor(exp.width * k));
    const H = Math.max(1, Math.floor(paged.pageH * k));
    const pages = paged.bands.map(([a, b], pi) => {
      const kids = parts.items.filter((x) => (Number.isNaN(x.top) ? pi === 0 : x.bottom > a && x.top < b)).map((x) => x.html).join("");
      return (
        `<div class="pg"><svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Math.ceil((b - a) * k)}" viewBox="0 ${a} ${exp.width} ${b - a}">` +
        parts.shapes +
        `<foreignObject x="0" y="0" width="${exp.width}" height="${exp.height}">` +
        `<div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:${exp.width}px;height:${exp.height}px;overflow:hidden">${parts.shellOpen}${kids}</div></div>` +
        `</foreignObject></svg></div>`
      );
    });
    const bg = parts.bg ? `background:${parts.bg};` : "";
    if (fit) return fitHtml(pages.map((pg) => pg.replace(/^<div class="pg"><svg ([^>]*?)width="[^"]*" height="[^"]*"/, '<div class="pg"><svg $1width="100%" height="100%"')), parts.fontCss, parts.bg ?? "");
    html = `<!doctype html><html><head><meta charset="utf-8"><style>${parts.fontCss}@page{size:${W}px ${H}px;margin:0}html,body{margin:0;padding:0;${bg}-webkit-print-color-adjust:exact;print-color-adjust:exact}.pg{width:${W}px;height:${H}px;overflow:hidden;break-after:page}.pg:last-child{break-after:auto}svg{display:block}</style></head><body>${pages.join("")}</body></html>`;
  } else {
    const k = Math.min(1, MAX / Math.max(exp.width, exp.height));
    const w = Math.max(1, Math.floor(exp.width * k));
    const h = Math.max(1, Math.floor(exp.height * k));
    if (fit) return fitHtml([`<div class="pg">${exp.svg.replace(/^<svg ([^>]*?)width="[^"]*" height="[^"]*"/, '<svg $1width="100%" height="100%"')}</div>`], "", "");
    const svg = exp.svg.replace(/^<svg ([^>]*?)width="[^"]*" height="[^"]*"/, `<svg $1width="${w}" height="${h}"`);
    html = `<!doctype html><html><head><meta charset="utf-8"><style>@page{size:${w}px ${h}px;margin:0}html,body{margin:0;padding:0}svg{display:block}</style></head><body>${svg}</body></html>`;
  }
  return html;
}

/**
 * 手机上交给系统打印的版本：纸张由系统定（A4、Letter），不认 @page 里写的尺寸，所以每页把图按比例缩放、居中铺满一页。
 * 页高留一点余量，免得多出一张空白页
 */
function fitHtml(pages: string[], fontCss: string, bg: string): string {
  const back = bg ? `background:${bg};` : "";
  return `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}@page{margin:8mm}html,body{margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}.pg{width:100%;height:98vh;overflow:hidden;break-after:page;${back}}.pg:last-child{break-after:auto}svg{display:block;width:100%;height:100%}</style></head><body>${pages.join("")}</body></html>`;
}

/** 手机上打印用横向纸张：只有一页、图比纸宽的时候 */
export function pdfLandscape(exp: SvgExport): boolean {
  const parts = exp.parts;
  const paged = parts ? pageBands(exp.height, exp.width, parts.items) : null;
  return !(paged && paged.bands.length > 1) && exp.width > exp.height;
}

export async function svgToPdf(exp: SvgExport): Promise<ArrayBuffer> {
  type Win = {
    loadFile(path: string): Promise<void>;
    webContents: { printToPDF(o: Record<string, unknown>): Promise<Uint8Array> };
    destroy(): void;
  };
  const req = (window as unknown as { require?: (m: string) => unknown }).require;
  if (!req) throw new Error(t("export.pdfDesktopOnly"));
  const electron = req("electron") as { remote?: { BrowserWindow: new (o: Record<string, unknown>) => Win } };
  const remote = electron.remote ?? (req("@electron/remote") as { BrowserWindow: new (o: Record<string, unknown>) => Win });
  const fs = req("fs") as { promises: { writeFile(p: string, d: string): Promise<void>; mkdtemp(p: string): Promise<string>; rm(p: string, o: Record<string, unknown>): Promise<void> } };
  const os = req("os") as { tmpdir(): string };
  const path = req("path") as { join(...p: string[]): string };
  const html = pdfHtml(exp);
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "gogoga-mindmap-"));
  const file = path.join(dir, "map.html");
  await fs.promises.writeFile(file, html);
  const win = new remote.BrowserWindow({ show: false, webPreferences: { javascript: false } });
  try {
    await win.loadFile(file);
    const data = await win.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } });
    return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  } finally {
    win.destroy();
    void fs.promises.rm(dir, { recursive: true, force: true });
  }
}
