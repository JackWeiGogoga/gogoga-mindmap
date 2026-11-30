/**
 * 看大图（脑图、表格共用；和 gogoga-table 的 src/core/image-viewer.ts 是同一份，表格插件那份由脑图同步过去）。
 * 盖住整个窗口：普通图片完整显示；特别长、特别宽的先按能看清的大小显示，从开头看起（#63：长图缩成几十像素宽，什么都看不清）。
 * 滚轮、双指缩放，按住拖动，双击在「完整显示」和「原始大小」之间切换；点空白处、右上角的 × 或按 Esc 关闭。
 * 样式在各自的 styles.css 里（外层的类名由调用方给）。
 */

/** 图片左上角的位置（窗口坐标）和缩放倍数（1 = 原始大小） */
export interface View {
  x: number;
  y: number;
  k: number;
}

export interface ViewSize {
  /** 图片原始宽高 */
  iw: number;
  ih: number;
  /** 窗口宽高 */
  vw: number;
  vh: number;
}

/** 完整显示时最多占窗口的多少，四周留一点空 */
const FILL = 0.92;
/** 长边是短边的多少倍以上，才算特别长 / 特别宽 */
const LONG_RATIO = 2.5;
/** 短边至少这么多像素才看得清字（图片本来就比这小的，按它自己的大小） */
const READABLE = 480;
/** 刚打开这么多毫秒内不关：触屏会在打开后补发一次点击，正好落在大图上 */
const OPEN_GUARD = 400;

/** 完整显示的倍数，不放大超过原始大小 */
export function fitScale(s: ViewSize): number {
  return Math.min(1, (s.vw * FILL) / s.iw, (s.vh * FILL) / s.ih);
}

/** 把位置收进范围：比窗口小就居中，比窗口大就不能拖出空白（两头留和完整显示时一样的边） */
export function clampView(v: View, s: ViewSize): View {
  const axis = (pos: number, size: number, win: number) => {
    const edge = (win * (1 - FILL)) / 2;
    return size <= win * FILL ? (win - size) / 2 : Math.min(edge, Math.max(win - edge - size, pos));
  };
  return { k: v.k, x: axis(v.x, s.iw * v.k, s.vw), y: axis(v.y, s.ih * v.k, s.vh) };
}

/** 打开时怎么显示：特别长、特别宽，完整显示又看不清的，把短边放大到看得清，从左上角看起 */
export function initialView(s: ViewSize): View {
  const fit = fitScale(s);
  const tall = s.ih >= s.iw;
  const short = tall ? s.iw : s.ih;
  const long = tall ? s.ih : s.iw;
  const room = (tall ? s.vw : s.vh) * FILL;
  const readable = Math.min(short, READABLE, room);
  if (long / short < LONG_RATIO || short * fit >= readable * 0.6) return clampView({ x: 0, y: 0, k: fit }, s);
  // 位置往正方向给大，收进范围后就是从开头看起
  return clampView({ x: s.vw, y: s.vh, k: Math.min(1, room / short) }, s);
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

export interface ImageViewer {
  readonly el: HTMLElement;
  close(): void;
}

/** 打开大图。cls 是外层的类名，closeLabel 是关闭按钮的提示，关掉后调 onClose */
export function openImageViewer(img: HTMLImageElement, cls: string, closeLabel: string, onClose?: () => void): ImageViewer {
  const doc = img.ownerDocument;
  const win = doc.defaultView!;
  const box = doc.body.appendChild(doc.createElement("div"));
  box.className = cls;
  // Obsidian 的侧栏手势看到这个就不启动：在大图上左右拖不会拉出侧栏
  box.dataset.ignoreSwipe = "true";
  const big = box.appendChild(doc.createElement("img"));
  big.alt = img.alt;
  big.draggable = false;
  // 普通图片几乎占满窗口，空白处很窄，手机上又没有 Esc：给一个看得见的关闭按钮
  const x = box.appendChild(doc.createElement("button"));
  x.type = "button";
  x.className = `${cls}-close`;
  x.textContent = "×";
  x.setAttribute("aria-label", closeLabel);

  let view: View | null = null;
  let closed = false;
  const opened = win.performance.now();
  /** 正按着的手指 / 鼠标 */
  const points = new Map<number, { x: number; y: number }>();
  /** 这次按下以后拖动过、或者用过两根手指：松手后的点击不算点击 */
  let moved = false;
  let start = { x: 0, y: 0 };
  let lastTap = { t: -Infinity, x: 0, y: 0 };

  const size = (): ViewSize => ({ iw: big.naturalWidth, ih: big.naturalHeight, vw: box.clientWidth || win.innerWidth, vh: box.clientHeight || win.innerHeight });
  const show = (v: View) => {
    view = v;
    const s = size();
    for (const [name, n] of [["--iv-x", v.x], ["--iv-y", v.y], ["--iv-w", s.iw * v.k], ["--iv-h", s.ih * v.k]] as const) box.style.setProperty(name, `${n}px`);
    box.classList.toggle("is-pannable", s.iw * v.k > s.vw * FILL + 1 || s.ih * v.k > s.vh * FILL + 1);
  };
  const ready = () => {
    // 没有尺寸的 SVG：读不到大小就不管，照样式里的默认样子完整显示
    if (closed || view || !big.naturalWidth || !big.naturalHeight) return;
    box.classList.add("is-ready");
    show(initialView(size()));
  };

  const close = () => {
    if (closed) return;
    closed = true;
    box.remove();
    doc.removeEventListener("keydown", onKey, true);
    win.removeEventListener("resize", onResize);
    onClose?.();
  };
  const onKey = (ev: KeyboardEvent) => {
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
      if (view) show(zoomView(view, size(), wheelFactor(ev.deltaY, ev.deltaMode, ev.ctrlKey), ev.clientX, ev.clientY));
    },
    { passive: false },
  );
  box.addEventListener("pointerdown", (ev) => {
    ev.stopPropagation();
    if (ev.button !== 0) return;
    // 按在关闭按钮上的不算拖动，也不捕获指针（捕获了点击就到不了按钮）
    if (x.contains(ev.target as Node)) return;
    if (ev.isPrimary) {
      points.clear();
      moved = false;
      start = { x: ev.clientX, y: ev.clientY };
    } else moved = true;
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
      const s = size();
      const z = zoomView(view, s, to / from, mx, my);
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
  box.addEventListener("pointerup", up);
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
    if (moved) return;
    // 指针捕获后点击都算在外层上，按位置判断点没点在图上
    const r = big.getBoundingClientRect();
    if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) {
      close();
      return;
    }
    if (now - lastTap.t < 350 && Math.hypot(ev.clientX - lastTap.x, ev.clientY - lastTap.y) < 30) {
      lastTap.t = -Infinity;
      if (view) show(toggleView(view, size(), ev.clientX, ev.clientY));
    } else lastTap = { t: now, x: ev.clientX, y: ev.clientY };
  });
  box.addEventListener("dblclick", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
  });
  doc.addEventListener("keydown", onKey, true);
  win.addEventListener("resize", onResize);
  big.addEventListener("load", ready);
  big.src = img.currentSrc || img.src;
  if (big.complete) ready();
  return { el: box, close };
}
