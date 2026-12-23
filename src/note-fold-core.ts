/**
 * 「在笔记里把折叠按钮放到右侧」（默认关）的纯逻辑（不依赖 Obsidian，单测直接跑）：
 * 识别标题与列表行（含无序、有序、任务列表）、计算缩进宽度、在 Obsidian/CM6 原生折叠信息
 * 不可用时兜底计算折叠范围，以及折叠覆盖当前光标时确定安全的光标回退位置。
 */

import type { Text } from "@codemirror/state";
import { headingRe } from "./heading-limit";

export type FoldableKind = "heading" | "list";

const LIST_LINE_RE = /^([ \t]*)(?:[-*+]|\d{1,9}[.)])(?:[ \t]+|$)/;
const OPEN_FENCE_RE = /^\s*(`{3,}|~{3,}|\$\$)/;
const SINGLE_LINE_MATH_RE = /^\s*\$\$.*\S.*\$\$\s*$/;

/** 识别这一行是不是可折叠的标题或列表项（不含代码块、表格、引用、分隔线、#标签） */
export function foldableLineKind(text: string): FoldableKind | null {
  if (headingRe("^ {0,3}#{H}(?:[ \\t]|$)").test(text)) return "heading";
  if (LIST_LINE_RE.test(text)) return "list";
  return null;
}

/** 计算行首缩进的显示列数（空格 +1，制表符对齐到 tabSize） */
export function indentColumns(text: string, tabSize = 4): number {
  let col = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === " ") col += 1;
    else if (ch === "\t") col += tabSize - (col % tabSize);
    else break;
  }
  return col;
}

/**
 * 兜底计算第 lineNumber 行（从 1 数）的折叠范围 [from, to]（从该行末尾到最后一个被折叠的非空行末尾）。
 * 当 CM6/Obsidian 原生 foldable() 返回 null（例如用户关掉了原生缩进/标题折叠）时使用；不可折叠返回 null。
 */
export function computeFoldRange(doc: Text, lineNumber: number, fenced: boolean[], tabSize = 4): { from: number; to: number } | null {
  if (lineNumber < 1 || lineNumber > doc.lines || fenced[lineNumber - 1]) return null;
  const line = doc.line(lineNumber);
  const kind = foldableLineKind(line.text);
  if (!kind) return null;

  if (kind === "heading") {
    const match = /^ {0,3}(#+)/.exec(line.text);
    if (!match) return null;
    const level = match[1].length;
    const hRe = headingRe("^ {0,3}(#{H})(?:[ \\t]|$)");
    let last = lineNumber;
    for (let k = lineNumber + 1; k <= doc.lines; k++) {
      const text = doc.line(k).text;
      if (!fenced[k - 1]) {
        const hm = hRe.exec(text);
        if (hm && hm[1].length <= level) break;
      }
      if (text.trim().length > 0) last = k;
    }
    return last > lineNumber ? { from: line.to, to: doc.line(last).to } : null;
  }

  const base = indentColumns(line.text, tabSize);
  const hRe = headingRe("^ {0,3}#{H}(?:[ \\t]|$)");
  let nestedFence: { ch: string; len: number } | null = null;
  let last = lineNumber;
  for (let k = lineNumber + 1; k <= doc.lines; k++) {
    const text = doc.line(k).text;
    if (nestedFence) {
      if (text.trim().length > 0) last = k;
      const fm = OPEN_FENCE_RE.exec(text);
      if (fm && fm[1][0] === nestedFence.ch && fm[1].length >= nestedFence.len) nestedFence = null;
      continue;
    }
    if (!text.trim()) continue;
    if (!fenced[k - 1] && hRe.test(text)) break;
    if (indentColumns(text, tabSize) > base) {
      last = k;
      if (fenced[k - 1]) {
        const fm = OPEN_FENCE_RE.exec(text);
        if (fm && !(fm[1].startsWith("$") && SINGLE_LINE_MATH_RE.test(text))) {
          nestedFence = { ch: fm[1][0], len: fm[1].length };
        }
      }
    } else {
      break;
    }
  }
  return last > lineNumber ? { from: line.to, to: doc.line(last).to } : null;
}

/** 折叠范围若盖住了当前选区/光标，把光标退回折叠起点（fold.from），防止 CM6 立刻自动展开 */
export function foldSelectionFallback(ranges: readonly { from: number; to: number }[], fold: { from: number; to: number }): number | null {
  return ranges.some((r) => r.to > fold.from && r.from <= fold.to) ? fold.from : null;
}
