export interface Point {
  x: number;
  y: number;
}

export interface ClientPoint {
  clientX: number;
  clientY: number;
}

export interface HostRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ViewTransform {
  tx: number;
  ty: number;
  k: number;
}

export interface MarqueeBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface WorldBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PanBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const MARQUEE_THRESHOLD = 3;
export const MARQUEE_CLAMP_PAD = 2;

export function computeMarqueeGeometry(
  startWorld: Point,
  down: ClientPoint,
  at: ClientPoint,
  host: HostRect,
  view: ViewTransform,
  alreadyMoved: boolean,
  pad = MARQUEE_CLAMP_PAD,
): { active: boolean; box: MarqueeBox; world: WorldBox } {
  const x1 = view.tx + startWorld.x * view.k;
  const y1 = view.ty + startWorld.y * view.k;
  const x2 = at.clientX - host.left;
  const y2 = at.clientY - host.top;

  const active =
    alreadyMoved ||
    Math.hypot(at.clientX - down.clientX, at.clientY - down.clientY) >= MARQUEE_THRESHOLD ||
    Math.hypot(x2 - x1, y2 - y1) >= MARQUEE_THRESHOLD;

  const minX = -pad;
  const minY = -pad;
  const maxX = host.width + pad;
  const maxY = host.height + pad;
  const clampX = (v: number) => Math.max(minX, Math.min(maxX, v));
  const clampY = (v: number) => Math.max(minY, Math.min(maxY, v));

  const left = clampX(Math.min(x1, x2));
  const right = clampX(Math.max(x1, x2));
  const top = clampY(Math.min(y1, y2));
  const bottom = clampY(Math.max(y1, y2));

  const endX = (x2 - view.tx) / view.k;
  const endY = (y2 - view.ty) / view.k;

  return {
    active,
    box: {
      left,
      top,
      width: Math.max(0, right - left),
      height: Math.max(0, bottom - top),
    },
    world: {
      x1: Math.min(startWorld.x, endX),
      y1: Math.min(startWorld.y, endY),
      x2: Math.max(startWorld.x, endX),
      y2: Math.max(startWorld.y, endY),
    },
  };
}

export function intersectsWorldBox(x: number, y: number, w: number, h: number, world: WorldBox): boolean {
  return x < world.x2 && x + w > world.x1 && y < world.y2 && y + h > world.y1;
}

export function clampEmbeddedPan(
  prev: { tx: number; ty: number },
  next: { tx: number; ty: number },
  bounds: PanBounds,
  k: number,
  view: { width: number; height: number },
): { tx: number; ty: number } {
  const axis = (p: number, n: number, lo: number, size: number, v: number) => {
    const span = size * k;
    const m = Math.min(span, v) / 2;
    const min = m - (lo * k + span);
    const max = v - m - lo * k;
    if (n < min) return Math.max(n, Math.min(p, min));
    if (n > max) return Math.min(n, Math.max(p, max));
    return n;
  };
  return {
    tx: axis(prev.tx, next.tx, bounds.x, bounds.w, view.width),
    ty: axis(prev.ty, next.ty, bounds.y, bounds.h, view.height),
  };
}

export function pickPrimaryId(
  selectedIds: readonly string[],
  mountedIds: { has(id: string): boolean },
  isVisible?: (id: string) => boolean,
): string | null {
  if (!selectedIds.length) return null;
  let mountedFallback: string | null = null;
  for (let i = selectedIds.length - 1; i >= 0; i--) {
    const id = selectedIds[i];
    if (!mountedIds.has(id)) continue;
    if (!isVisible || isVisible(id)) return id;
    if (mountedFallback === null) mountedFallback = id;
  }
  return mountedFallback ?? selectedIds[selectedIds.length - 1];
}
