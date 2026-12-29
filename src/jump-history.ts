/**
 * 脑图节点跳转历史（返回 / 前进）：无 DOM / Obsidian 依赖的纯逻辑模块，便于单元测试。
 * 按视图实例各自维护内存栈，切文件时清空。
 */

export interface JumpSpot {
  nodeId: string | null;
  path: string | null;
  tx: number;
  ty: number;
  k: number;
  focusPath: string | null;
}

export const JUMP_HISTORY_LIMIT = 50;

const POS_EPS = 10;
const ZOOM_EPS = 0.01;

export function isValidJumpSpot(spot: JumpSpot): boolean {
  return (
    Number.isFinite(spot.tx) &&
    Number.isFinite(spot.ty) &&
    Number.isFinite(spot.k) &&
    spot.k > 0
  );
}

export function sameJumpSpot(a: JumpSpot, b: JumpSpot): boolean {
  const sameNode =
    a.nodeId !== null && b.nodeId !== null
      ? a.nodeId === b.nodeId
      : a.nodeId === b.nodeId && a.path === b.path;
  return (
    sameNode &&
    a.focusPath === b.focusPath &&
    Math.hypot(a.tx - b.tx, a.ty - b.ty) < POS_EPS &&
    Math.abs(a.k - b.k) < ZOOM_EPS
  );
}

export interface JumpNodeLike {
  id: string;
  parent: JumpNodeLike | null;
  folded?: boolean;
}

export interface ResolvedJumpTarget<T extends JumpNodeLike> {
  node: T | null;
  visibleNode: T | null;
}

/**
 * 恢复跳转目标：优先按 nodeId 查找，失败时回退到 findByPath。
 * 若原节点在折叠分支内，不改动折叠状态，退到最近的可见祖先；若已删除则返回 null。
 */
export function resolveJumpTarget<T extends JumpNodeLike>(
  spot: JumpSpot,
  lookup: {
    findById: (id: string) => T | null;
    findByPath: (path: string) => T | null;
  },
): ResolvedJumpTarget<T> {
  let node: T | null = spot.nodeId ? lookup.findById(spot.nodeId) : null;
  if (!node && spot.path !== null) {
    node = lookup.findByPath(spot.path);
  }
  if (!node) return { node: null, visibleNode: null };
  let visible: T = node;
  for (let a = node.parent; a; a = a.parent) {
    if (a.folded) visible = a as T;
  }
  return { node, visibleNode: visible };
}

export class JumpHistory {
  private backStack: JumpSpot[] = [];
  private forwardStack: JumpSpot[] = [];
  private restoring = false;
  private activeGroup: string | null = null;

  constructor(private limit = JUMP_HISTORY_LIMIT) {}

  get isRestoring(): boolean {
    return this.restoring;
  }

  get backCount(): number {
    return this.backStack.length;
  }

  get forwardCount(): number {
    return this.forwardStack.length;
  }

  canBack(): boolean {
    return this.backStack.length > 0;
  }

  canForward(): boolean {
    return this.forwardStack.length > 0;
  }

  clear(): void {
    this.backStack.length = 0;
    this.forwardStack.length = 0;
    this.activeGroup = null;
  }

  endGroup(group?: string | null): void {
    if (!group || this.activeGroup === group) {
      this.activeGroup = null;
    }
  }

  record(origin: JumpSpot, group?: string | null): boolean {
    if (this.restoring || !isValidJumpSpot(origin)) return false;
    if (group && this.activeGroup === group && this.backStack.length > 0) {
      return false;
    }
    const top = this.backStack[this.backStack.length - 1];
    if (top && sameJumpSpot(top, origin)) {
      this.activeGroup = group ?? null;
      return false;
    }
    this.backStack.push({ ...origin });
    while (this.backStack.length > this.limit) this.backStack.shift();
    this.forwardStack.length = 0;
    this.activeGroup = group ?? null;
    return true;
  }

  back(current: JumpSpot): JumpSpot | null {
    if (!this.backStack.length) return null;
    this.activeGroup = null;
    const target = this.backStack.pop()!;
    if (isValidJumpSpot(current)) {
      const fTop = this.forwardStack[this.forwardStack.length - 1];
      if (!fTop || !sameJumpSpot(fTop, current)) {
        this.forwardStack.push({ ...current });
        while (this.forwardStack.length > this.limit) this.forwardStack.shift();
      }
    }
    return { ...target };
  }

  forward(current: JumpSpot): JumpSpot | null {
    if (!this.forwardStack.length) return null;
    this.activeGroup = null;
    const target = this.forwardStack.pop()!;
    if (isValidJumpSpot(current)) {
      const bTop = this.backStack[this.backStack.length - 1];
      if (!bTop || !sameJumpSpot(bTop, current)) {
        this.backStack.push({ ...current });
        while (this.backStack.length > this.limit) this.backStack.shift();
      }
    }
    return { ...target };
  }

  withRestoring<T>(fn: () => T): T {
    const prev = this.restoring;
    this.restoring = true;
    try {
      return fn();
    } finally {
      this.restoring = prev;
    }
  }
}
