/**
 * 拖动工具栏：主工具栏拖到四条边，浮动工具栏拖到画布上任意位置。
 * 鼠标按住拖一段就开始；触屏要先按住一会儿（竖着的工具栏手指一划是滚动，不能抢）。
 * 按住没拖：鼠标照常算点击；触屏算「长按」，相当于右键
 */

export type Edge = "top" | "bottom" | "left" | "right";
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 触屏按住多久开始拖：比系统长按弹菜单（约 500ms）早一点 */
export const HOLD_MS = 350;
/** 鼠标挪这么远才算拖（按钮上手抖不算） */
const MOUSE_SLOP = 6;
/** 触屏在等长按时挪这么远就不是长按，是滚动 */
const TOUCH_SLOP = 8;

/** 主工具栏放手时停在哪条边：离指针最近的那条 */
export function nearestEdge(x: number, y: number, w: number, h: number): Edge {
  const d: [Edge, number][] = [
    ["bottom", h - y],
    ["top", y],
    ["left", x],
    ["right", w - x],
  ];
  return d.reduce((a, b) => (b[1] < a[1] ? b : a))[0];
}

/** 浮动工具栏的位置存成比例（0 靠左 / 靠上，1 靠右 / 靠下）：换窗口大小、按钮变多变少都不会跑出画布 */
export function toFraction(left: number, top: number, barW: number, barH: number, w: number, h: number): { x: number; y: number } {
  const f = (v: number, room: number) => (room > 0 ? Math.round(Math.max(0, Math.min(1, (v - BAR_MARGIN) / room)) * 10000) / 10000 : 0);
  return { x: f(left, w - barW - 2 * BAR_MARGIN), y: f(top, h - barH - 2 * BAR_MARGIN) };
}

export function fromFraction(p: { x: number; y: number }, barW: number, barH: number, w: number, h: number): { left: number; top: number } {
  const at = (f: number, room: number) => BAR_MARGIN + f * Math.max(0, room);
  return { left: at(p.x, w - barW - 2 * BAR_MARGIN), top: at(p.y, h - barH - 2 * BAR_MARGIN) };
}

export const BAR_MARGIN = 4;

/** 存的位置是不是好的（手改设置文件、旧数据） */
export function validFraction(p: unknown): { x: number; y: number } | null {
  const v = p as { x?: unknown; y?: unknown } | null | undefined;
  const ok = (n: unknown): n is number => typeof n === "number" && n >= 0 && n <= 1;
  return v && ok(v.x) && ok(v.y) ? { x: v.x, y: v.y } : null;
}

/**
 * 自动收起的工具栏什么时候出来、什么时候留着。坐标都相对画布。
 * 收着时：只有工具栏外侧贴着画布边的那一条、小把手附近才算，免得点工具栏底下的节点时它跑出来挡住；
 * 出来以后：工具栏四周一圈、一直到画布边都算在里面
 */
export function inBarZone(p: { x: number; y: number }, bar: Box, handle: Box | null, w: number, h: number, pos: Edge, shown: boolean): boolean {
  const inside = (b: Box, pad: number) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;
  if (p.x < 0 || p.y < 0 || p.x > w || p.y > h) return false;
  // 伸进工具栏多少：收着时一点点，出来以后整条都算
  const into = shown ? (pos === "top" || pos === "bottom" ? bar.h : bar.w) + 12 : 4;
  const along = pos === "top" || pos === "bottom" ? p.x >= bar.x - 12 && p.x <= bar.x + bar.w + 12 : p.y >= bar.y - 12 && p.y <= bar.y + bar.h + 12;
  const near =
    pos === "bottom" ? p.y >= bar.y + bar.h - into : pos === "top" ? p.y <= bar.y + into : pos === "left" ? p.x <= bar.x + into : p.x >= bar.x + bar.w - into;
  return (along && near) || (!!handle && handle.w > 0 && inside(handle, 8));
}

export interface BarDragHooks {
  start(): void;
  /** 从按下的地方挪了多少、指针现在在哪（屏幕坐标） */
  move(dx: number, dy: number, x: number, y: number): void;
  /** 放手；commit 为 false 是取消（Esc、系统打断），收回去 */
  end(commit: boolean): void;
  /** 触屏按住没挪就松手（相当于右键） */
  hold(target: HTMLElement): void;
  /** 触屏碰到这里直接拖，不用先按住（拖动柄） */
  grip?(target: HTMLElement): boolean;
}

/** 给一条工具栏装上拖动；返回的函数在工具栏拿掉时调用，正拖着就取消 */
export function dragBar(bar: HTMLElement, hooks: BarDragHooks): () => void {
  let stop: ((commit: boolean) => void) | null = null;
  // 触屏长按时系统会再发 contextmenu，自己处理过的那一次吞掉
  let touching = false;
  let quietUntil = 0;

  const onDown = (ev: PointerEvent) => {
    touching = ev.pointerType !== "mouse";
    if (stop || ev.button !== 0 || !ev.isPrimary) return;
    const target = ev.target as HTMLElement;
    const doc = bar.ownerDocument;
    const win = doc.defaultView ?? window;
    const x0 = ev.clientX;
    const y0 = ev.clientY;
    const mouse = ev.pointerType === "mouse";
    const id = ev.pointerId;
    const grip = !!hooks.grip?.(target);
    let active = false;
    let moved = false;
    const begin = () => {
      active = true;
      doc.body.classList.add("gg-mm-bar-dragging");
      hooks.start();
    };
    const timer = mouse || grip ? null : win.setTimeout(begin, HOLD_MS);
    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - x0;
      const dy = e.clientY - y0;
      const far = Math.hypot(dx, dy);
      if (!active) {
        if (mouse || grip) {
          if (far < MOUSE_SLOP) return;
          begin();
        } else {
          if (far > TOUCH_SLOP) finish(false);
          return;
        }
      }
      if (!moved && far < MOUSE_SLOP) return;
      moved = true;
      e.preventDefault();
      e.stopPropagation();
      hooks.move(dx, dy, e.clientX, e.clientY);
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerId === id) finish(true);
    };
    const onCancel = (e: PointerEvent) => {
      if (e.pointerId === id) finish(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (!active || e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      finish(false);
    };
    // 拖完松手那一下不算点击按钮
    const swallow = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };
    const finish = (commit: boolean) => {
      if (!stop) return;
      stop = null;
      if (timer !== null) win.clearTimeout(timer);
      doc.removeEventListener("pointermove", onMove, true);
      doc.removeEventListener("pointerup", onUp, true);
      doc.removeEventListener("pointercancel", onCancel, true);
      doc.removeEventListener("keydown", onKey, true);
      bar.removeEventListener("touchmove", onTouchMove);
      if (!active) return;
      doc.body.classList.remove("gg-mm-bar-dragging");
      doc.addEventListener("click", swallow, true);
      win.setTimeout(() => doc.removeEventListener("click", swallow, true), 60);
      quietUntil = win.performance.now() + 400;
      hooks.end(commit && moved);
      if (commit && !moved && !mouse) hooks.hold(target);
    };
    // 开始拖以后不让系统把手指的移动当成滚动（当成滚动就收不到后面的移动了）
    const onTouchMove = (e: TouchEvent) => {
      if (active || grip) e.preventDefault();
    };
    stop = finish;
    doc.addEventListener("pointermove", onMove, true);
    doc.addEventListener("pointerup", onUp, true);
    doc.addEventListener("pointercancel", onCancel, true);
    doc.addEventListener("keydown", onKey, true);
    bar.addEventListener("touchmove", onTouchMove, { passive: false });
  };
  const onMenu = (ev: MouseEvent) => {
    const now = (bar.ownerDocument.defaultView ?? window).performance.now();
    if (!touching || (!stop && now > quietUntil)) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
  };
  bar.addEventListener("pointerdown", onDown, true);
  bar.addEventListener("contextmenu", onMenu, true);
  return () => {
    stop?.(false);
    bar.removeEventListener("pointerdown", onDown, true);
    bar.removeEventListener("contextmenu", onMenu, true);
  };
}
