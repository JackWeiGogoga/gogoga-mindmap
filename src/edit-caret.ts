/**
 * 进入编辑节点 / 大纲重命名时的初始光标位置规则（不依赖 obsidian 与 DOM，供画布、大纲、设置和单测共用）。
 */

export type EditCaretMode = "select" | "end" | "start" | "click";

export interface EditCaretPoint {
  x: number;
  y: number;
}

export type InitialEditCaret =
  | { kind: "select" }
  | { kind: "end" }
  | { kind: "start" }
  | { kind: "point"; point: EditCaretPoint };

/** 兼容旧配置与异常值：仅接受 select / end / start / click，其余一律退回 select */
export function normalizeEditCaret(value: unknown): EditCaretMode {
  return value === "end" || value === "start" || value === "click" ? value : "select";
}

/**
 * 计算进入编辑时的初始光标位置：
 * - explicit（方向键跨节点、光标处拆分、触屏单击已选中节点等显式入口）优先于设置；
 * - 新建且已有默认文字的节点（selectDefault）始终全选以便打字替换；
 * - mode 为 click 时，有坐标就定位到点击位置，无坐标（键盘 F2/空格、右键菜单等）退回末尾以免误替换整段文字。
 */
export function resolveInitialEditCaret(input: {
  mode: EditCaretMode;
  explicit?: "start" | "end" | "point";
  selectDefault?: boolean;
  point?: EditCaretPoint | null;
}): InitialEditCaret {
  if (input.explicit === "start" || input.explicit === "end") return { kind: input.explicit };
  if (input.explicit === "point") return input.point ? { kind: "point", point: input.point } : { kind: "end" };
  if (input.selectDefault) return { kind: "select" };
  if (input.mode === "click") return input.point ? { kind: "point", point: input.point } : { kind: "end" };
  return { kind: input.mode };
}

/**
 * 触屏单击已选中节点进编辑后，紧跟着的第二下（双击的后半下）要怎么处理：
 * click 模式下只拦掉系统双击选词手势，保留第一下放好的光标；其余模式按设置重设选区或光标。
 */
export function resolveSwallowSecondTap(mode: EditCaretMode): "select" | "end" | "start" | "keep" {
  return mode === "click" ? "keep" : mode;
}

/** 根据挂上编辑框前后文字起点的位移修正点击坐标，避免隐藏/显露标签或编号导致的偏移 */
export function adjustClickPoint(
  point: EditCaretPoint,
  before: { left: number; top: number } | null,
  after: { left: number; top: number } | null,
): EditCaretPoint {
  if (!before || !after) return point;
  const dx = after.left - before.left;
  const dy = after.top - before.top;
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return point;
  return { x: point.x + dx, y: point.y + dy };
}
