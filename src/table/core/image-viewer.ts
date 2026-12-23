/**
 * 看大图（脑图、表格、图片插件共用；源头在 gogoga-mindmap/src/image-viewer.ts，表格经 sync-table.mjs、图片插件经 sync-shared.mjs 复制过去）。
 * 盖住整个窗口：普通图片完整显示；特别长、特别宽的先按能看清的大小显示，从开头看起（#63：长图缩成几十像素宽，什么都看不清）。
 * 滚轮、双指缩放，按住拖动，双击在「完整显示」和「原始大小」之间切换；点空白处、右上角的 × 或按 Esc 关闭。
 * 旋转按钮每点一次顺时针转 90°，只是看的时候转，不改图片文件；切到别的图、关掉以后恢复（gogoga-image#16）。
 * 给了 gallery（这篇笔记里的所有图）时能切换：←/→（↑/↓、PageUp/PageDown 也行）、箭头按钮（电脑在两边，手机在底部）、没放大时左右滑。
 * 样式在各自的 styles.css 里（外层的类名由调用方给）。
 */

/** 图片左上角的位置（窗口坐标，转过的图按转过以后的外框算）和缩放倍数（1 = 原始大小） */
export interface View {
  x: number;
  y: number;
  k: number;
}

export interface ViewSize {
  /** 图片原始宽高；转了 90°、270° 的是对调以后的（见 turnedSize） */
  iw: number;
  ih: number;
  /** 窗口宽高 */
  vw: number;
  vh: number;
  /** 窗口底部留给按钮的高度（手机上箭头在底部），图片不伸进去；不给 = 不留 */
  foot?: number;
}

/** 顺时针转了 turns 个 90° 以后的宽高 */
export function turnedSize(w: number, h: number, turns: number): { iw: number; ih: number } {
  return turns % 2 ? { iw: h, ih: w } : { iw: w, ih: h };
}

/** 完整显示时最多占窗口的多少，四周留一点空 */
const FILL = 0.92;
/** 长边是短边的多少倍以上，才算特别长 / 特别宽 */
const LONG_RATIO = 2.5;
/** 短边至少这么多像素才看得清字（图片本来就比这小的，按它自己的大小） */
const READABLE = 480;
/** 刚打开这么多毫秒内不关：触屏会在打开后补发一次点击，正好落在大图上 */
const OPEN_GUARD = 400;
/** 图片和底部的按钮之间空多少像素 */
const FOOT_GAP = 8;

/** 上下能放图片的范围：两头各留一点边，底部有按钮时让开按钮 */
function rows(s: ViewSize): { top: number; bottom: number; room: number } {
  const edge = (s.vh * (1 - FILL)) / 2;
  const bottom = s.vh - Math.max(edge, s.foot ?? 0);
  return { top: edge, bottom, room: bottom - edge };
}

/** 完整显示的倍数，不放大超过原始大小 */
export function fitScale(s: ViewSize): number {
  return Math.min(1, (s.vw * FILL) / s.iw, rows(s).room / s.ih);
}

/** 完整显示、居中 */
export function fitView(s: ViewSize): View {
  return clampView({ x: 0, y: 0, k: fitScale(s) }, s);
}

/** 放大到窗口放不下了吗（能拖） */
function overflow(v: View, s: ViewSize): { x: boolean; y: boolean } {
  return { x: s.iw * v.k > s.vw * FILL + 1, y: s.ih * v.k > rows(s).room + 1 };
}

/** 把位置收进范围：比窗口小就居中，比窗口大就不能拖出空白（两头留和完整显示时一样的边） */
export function clampView(v: View, s: ViewSize): View {
  // 放得下就在窗口里居中，碰到底部的按钮再往上挪
  const axis = (pos: number, size: number, win: number, from: number, to: number) =>
    size <= to - from ? Math.min((win - size) / 2, to - size) : Math.min(from, Math.max(to - size, pos));
  const edge = (s.vw * (1 - FILL)) / 2;
  const { top, bottom } = rows(s);
  return { k: v.k, x: axis(v.x, s.iw * v.k, s.vw, edge, s.vw - edge), y: axis(v.y, s.ih * v.k, s.vh, top, bottom) };
}

/** 打开时怎么显示：特别长、特别宽，完整显示又看不清的，把短边放大到看得清，从左上角看起 */
export function initialView(s: ViewSize): View {
  const fit = fitScale(s);
  const tall = s.ih >= s.iw;
  const short = tall ? s.iw : s.ih;
  const long = tall ? s.ih : s.iw;
  const room = tall ? s.vw * FILL : rows(s).room;
  const readable = Math.min(short, READABLE, room);
  if (long / short < LONG_RATIO || short * fit >= readable * 0.6) return fitView(s);
  // 位置往正方向给大，收进范围后就是从开头看起
  return clampView({ x: s.vw, y: s.vh, k: Math.min(1, room / short) }, s);
}

/** 视口坐标转成看大图外层容器内部坐标（Windows/Linux 自定义标题栏时容器从 --overlay-top 开始） */
export function toBoxPoint(x: number, y: number, rect: { left: number; top: number }): { x: number; y: number } {
  return { x: x - rect.left, y: y - rect.top };
}

/** 以窗口里的 (px, py) 为中心缩放：那一点下面的内容不动。最小到完整显示，最大到 4 倍（小图可以放到完整显示的 8 倍） */
export function zoomView(v: View, s: ViewSize, factor: number, px: number, py: number): View {
  const fit = fitScale(s);
  const k = Math.min(Math.max(4, fit * 8), Math.max(fit, v.k * factor));
  const f = k / v.k;
  return clampView({ k, x: px - (px - v.x) * f, y: py - (py - v.y) * f }, s);
}

/** 双击：完整显示和原始大小来回切（完整显示就是原始大小的小图，放大到 2 倍） */
export function toggleView(v: View, s: ViewSize, px: number, py: number): View {
  const fit = fitScale(s);
  const target = fit < 0.999 ? 1 : 2;
  return zoomView(v, s, (Math.abs(v.k - target) < 0.001 ? fit : target) / v.k, px, py);
}

/** 滚轮一次放大多少倍。触控板双指捏合带 ctrlKey，每次的数很小，要放大；鼠标滚一格约 1.2 倍 */
export function wheelFactor(deltaY: number, deltaMode: number, ctrl: boolean): number {
  const px = deltaMode === 1 ? deltaY * 33 : deltaMode === 2 ? deltaY * 100 : deltaY;
  const pinch = ctrl && Math.abs(px) < 40;
  return Math.exp(-Math.min(100, Math.max(-100, px)) * (pinch ? 0.01 : 0.0018));
}

/** 能切换的一组图：items 按笔记里的顺序，index 是打开的那张 */
export interface Gallery {
  items: { src: string; alt: string }[];
  index: number;
}

/** 按键要切到哪边：-1 上一张、1 下一张、0 不是切换键 */
export function navKey(key: string): -1 | 0 | 1 {
  if (key === "ArrowLeft" || key === "ArrowUp" || key === "PageUp") return -1;
  if (key === "ArrowRight" || key === "ArrowDown" || key === "PageDown") return 1;
  return 0;
}

/** 松手时算不算左右滑：横着走得够远、明显比竖着多 */
export function swipeDir(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return 0;
  return dx < 0 ? 1 : -1;
}

/** 按钮的提示文字 */
export interface ViewerLabels {
  close: string;
  rotate: string;
}

const SVG = "http://www.w3.org/2000/svg";

/** 顺时针旋转的图标（lucide 的 rotate-cw）。这份代码几个插件共用、不依赖 Obsidian 的 setIcon */
function rotateIcon(doc: Document): SVGElement {
  const svg = doc.createElementNS(SVG, "svg");
  for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", width: "20", height: "20", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) svg.setAttribute(k, v);
  for (const d of ["M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8", "M21 3v5h-5"]) svg.appendChild(doc.createElementNS(SVG, "path")).setAttribute("d", d);
  return svg;
}

export interface ImageViewer {
  readonly el: HTMLElement;
  close(): void;
}

/** 打开大图。cls 是外层的类名，labels 是按钮的提示，关掉后调 onClose */
export function openImageViewer(img: HTMLImageElement, cls: string, labels: ViewerLabels, onClose?: () => void, gallery?: Gallery): ImageViewer {
  const doc = img.ownerDocument;
  const win = doc.defaultView!;
  // 手机上正在输入时打开：收起键盘和 Obsidian 的编辑工具条，它们会盖住底部的箭头
  const focused = doc.activeElement as HTMLElement | null;
  if (doc.body.classList.contains("is-mobile") && focused?.matches("input, textarea, [contenteditable='true']")) focused.blur();
  const box = doc.createElement("div");
  box.className = cls;
  // Obsidian 的侧栏手势看到这个就不启动：在大图上左右拖不会拉出侧栏
  box.dataset.ignoreSwipe = "true";
  // Obsidian 1.16+ 手机原生顶/底栏：必须在插进 body 之前设上，MutationObserver 才会当帧隐藏原生栏
  box.dataset.coversNativeChrome = "true";
  doc.body.appendChild(box);
  const big = box.appendChild(doc.createElement("img"));
  big.alt = img.alt;
  big.draggable = false;
  // 普通图片几乎占满窗口，空白处很窄，手机上又没有 Esc：给一个看得见的关闭按钮
  const x = box.appendChild(doc.createElement("button"));
  x.type = "button";
  x.className = `${cls}-close`;
  x.textContent = "×";
  x.setAttribute("aria-label", labels.close);
  const turn = box.appendChild(doc.createElement("button"));
  turn.type = "button";
  turn.className = `${cls}-rotate`;
  turn.appendChild(rotateIcon(doc));
  turn.setAttribute("aria-label", labels.rotate);

  // 一组图里切换：箭头按钮（电脑在左右两边，手机在底部）、「3 / 7」
  const items = gallery && gallery.items.length > 1 ? gallery.items : null;
  let index = items ? Math.min(items.length - 1, Math.max(0, gallery!.index)) : 0;
  const navBtn = (dir: -1 | 1) => {
    const b = box.appendChild(doc.createElement("button"));
    b.type = "button";
    b.className = `${cls}-nav ${cls}-${dir < 0 ? "prev" : "next"}`;
    b.textContent = dir < 0 ? "‹" : "›";
    return b;
  };
  const prev = items ? navBtn(-1) : null;
  const next = items ? navBtn(1) : null;
  const count = items ? box.appendChild(doc.createElement("div")) : null;
  if (count) count.className = `${cls}-count`;
  const isButton = (t: EventTarget | null) => [x, turn, prev, next].some((b) => b && b.contains(t as Node));

  let view: View | null = null;
  /** 顺时针转了几个 90°（0～3） */
  let turns = 0;
  let closed = false;
  const opened = win.performance.now();
  /** 正按着的手指 / 鼠标 */
  const points = new Map<number, { x: number; y: number }>();
  /** 这次按下以后拖动过、或者用过两根手指：松手后的点击不算点击 */
  let moved = false;
  let start = { x: 0, y: 0 };
  /** 这次用过两根手指（捏合不算滑动） */
  let multi = false;
  let lastTap = { t: -Infinity, x: 0, y: 0 };

  const localPoint = (x: number, y: number) => toBoxPoint(x, y, box.getBoundingClientRect());
  /** 箭头在底部时（手机，样式里放的）它占了多高；在两边时不占 */
  const foot = (vh: number) => (prev && prev.offsetTop >= vh / 2 ? vh - prev.offsetTop + FOOT_GAP : 0);
  const size = (): ViewSize => {
    const vh = box.clientHeight || win.innerHeight;
    return { ...turnedSize(big.naturalWidth, big.naturalHeight, turns), vw: box.clientWidth || win.innerWidth, vh, foot: foot(vh) };
  };
  const show = (v: View) => {
    view = v;
    const s = size();
    const w = big.naturalWidth * v.k;
    const h = big.naturalHeight * v.k;
    // 图片绕自己的中心转：v 是转过以后外框的左上角，换算成没转时的左上角
    const x0 = v.x + (s.iw * v.k - w) / 2;
    const y0 = v.y + (s.ih * v.k - h) / 2;
    for (const [name, n] of [["--iv-x", x0], ["--iv-y", y0], ["--iv-w", w], ["--iv-h", h]] as const) box.style.setProperty(name, `${n}px`);
    const over = overflow(v, s);
    box.classList.toggle("is-pannable", over.x || over.y);
  };
  const ready = () => {
    // 没有尺寸的 SVG：读不到大小就不管，照样式里的默认样子完整显示
    if (closed || view || !big.naturalWidth || !big.naturalHeight) return;
    box.classList.add("is-ready");
    show(turns ? fitView(size()) : initialView(size()));
  };
  /** 转到第几个 90°。还没读到尺寸的（比如没写尺寸的 SVG）靠样式转、按 is-turned 换最大宽高 */
  const setTurns = (n: number) => {
    turns = n % 4;
    box.style.setProperty("--iv-r", `${turns * 90}deg`);
    box.classList.toggle("is-turned", turns % 2 === 1);
  };
  const rotate = () => {
    setTurns(turns + 1);
    if (view) show(fitView(size()));
  };

  const close = () => {
    if (closed) return;
    closed = true;
    box.remove();
    doc.removeEventListener("keydown", onKey, true);
    win.removeEventListener("resize", onResize);
    onClose?.();
  };
  const go = (dir: number) => {
    if (!items) return;
    const i = Math.min(items.length - 1, Math.max(0, index + dir));
    if (i === index) return;
    index = i;
    view = null;
    setTurns(0);
    box.classList.remove("is-ready", "is-pannable", "is-dragging");
    big.alt = items[i].alt;
    big.src = items[i].src;
    syncNav();
    if (big.complete) ready();
  };
  const syncNav = () => {
    if (!items) return;
    prev!.disabled = index === 0;
    next!.disabled = index === items.length - 1;
    count!.textContent = `${index + 1} / ${items.length}`;
  };
  const onKey = (ev: KeyboardEvent) => {
    const dir = navKey(ev.key);
    // 方向键一律拦下：不然会挪到后面编辑器里的光标
    if (dir && !ev.metaKey && !ev.ctrlKey && !ev.altKey) {
      ev.preventDefault();
      ev.stopPropagation();
      go(dir);
      return;
    }
    if (ev.key !== "Escape") return;
    ev.preventDefault();
    ev.stopPropagation();
    close();
  };
  const onResize = () => {
    if (!view) return;
    const s = size();
    show(clampView({ ...view, k: Math.max(fitScale(s), view.k) }, s));
  };

  box.addEventListener(
    "wheel",
    (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (view) {
        const p = localPoint(ev.clientX, ev.clientY);
        show(zoomView(view, size(), wheelFactor(ev.deltaY, ev.deltaMode, ev.ctrlKey), p.x, p.y));
      }
    },
    { passive: false },
  );
  box.addEventListener("pointerdown", (ev) => {
    ev.stopPropagation();
    if (ev.button !== 0) return;
    // 按在按钮上的不算拖动，也不捕获指针（捕获了点击就到不了按钮）。
    // 按下以后挪到按钮外面松手：浏览器把点击算在外层上，当成拖动过，免得当成点空白处关掉
    if (isButton(ev.target)) {
      moved = true;
      return;
    }
    if (ev.isPrimary) {
      points.clear();
      moved = false;
      multi = false;
      start = { x: ev.clientX, y: ev.clientY };
    } else {
      moved = true;
      multi = true;
    }
    points.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    box.setPointerCapture(ev.pointerId);
  });
  box.addEventListener("pointermove", (ev) => {
    ev.stopPropagation();
    const p = points.get(ev.pointerId);
    if (!p) return;
    const before = [...points.values()].map((q) => ({ ...q }));
    p.x = ev.clientX;
    p.y = ev.clientY;
    const after = [...points.values()];
    if (after.length >= 2) {
      const [a, b] = before;
      const [c, d] = after;
      const from = Math.hypot(a.x - b.x, a.y - b.y);
      const to = Math.hypot(c.x - d.x, c.y - d.y);
      if (!view || !from || !to) return;
      const mx = (c.x + d.x) / 2;
      const my = (c.y + d.y) / 2;
      const mid = localPoint(mx, my);
      const s = size();
      const z = zoomView(view, s, to / from, mid.x, mid.y);
      show(clampView({ ...z, x: z.x + mx - (a.x + b.x) / 2, y: z.y + my - (a.y + b.y) / 2 }, s));
      return;
    }
    // 手指按下会抖，挪开一点才算拖
    if (!moved) {
      if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < (ev.pointerType === "mouse" ? 4 : 10)) {
        p.x = before[0].x;
        p.y = before[0].y;
        return;
      }
      moved = true;
      box.classList.add("is-dragging");
    }
    if (view) show(clampView({ ...view, x: view.x + p.x - before[0].x, y: view.y + p.y - before[0].y }, size()));
  });
  const up = (ev: PointerEvent) => {
    ev.stopPropagation();
    points.delete(ev.pointerId);
    if (!points.size) box.classList.remove("is-dragging");
  };
  box.addEventListener("pointerup", (ev) => {
    const had = points.has(ev.pointerId);
    up(ev);
    // 一根手指（或鼠标）左右滑：没放大到横向能拖时才算切换，放大了就是拖动看图
    if (!items || !had || points.size || multi || !moved || !view) return;
    if (overflow(view, size()).x) return;
    const dir = swipeDir(ev.clientX - start.x, ev.clientY - start.y);
    if (dir) go(dir);
  });
  box.addEventListener("pointercancel", (ev) => {
    moved = true;
    up(ev);
  });
  box.addEventListener("click", (ev) => {
    ev.stopPropagation();
    const now = win.performance.now();
    if (now - opened < OPEN_GUARD) return;
    if (x.contains(ev.target as Node)) {
      close();
      return;
    }
    if (turn.contains(ev.target as Node)) {
      rotate();
      return;
    }
    if (prev?.contains(ev.target as Node) || next?.contains(ev.target as Node)) {
      go(prev!.contains(ev.target as Node) ? -1 : 1);
      return;
    }
    if (moved) return;
    // 指针捕获后点击都算在外层上，按位置判断点没点在图上
    const r = big.getBoundingClientRect();
    if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) {
      close();
      return;
    }
    if (now - lastTap.t < 350 && Math.hypot(ev.clientX - lastTap.x, ev.clientY - lastTap.y) < 30) {
      lastTap.t = -Infinity;
      if (view) {
        const p = localPoint(ev.clientX, ev.clientY);
        show(toggleView(view, size(), p.x, p.y));
      }
    } else lastTap = { t: now, x: ev.clientX, y: ev.clientY };
  });
  box.addEventListener("dblclick", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
  });
  doc.addEventListener("keydown", onKey, true);
  win.addEventListener("resize", onResize);
  big.addEventListener("load", ready);
  big.src = img.dataset.full || img.currentSrc || img.src;
  syncNav();
  if (big.complete) ready();
  return { el: box, close };
}
