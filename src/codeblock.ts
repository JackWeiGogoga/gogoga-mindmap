/**
 * 嵌入脑图的写回：在宿主笔记文本里找到 ```mindmap（或 ```gogoga-mindmap）代码块并替换其内容。
 * 优先按文档里的代码块序号与内容核对，其次按渲染时拿到的行号与内容核对，再退回全文唯一内容匹配。
 */

const FENCE_OPEN_RE = /^\s{0,3}(`{3,}|~{3,})(.*)$/;
const MINDMAP_INFO_RE = /^\s*(?:gogoga-)?mindmap(?![\w-])/;
const CLOSE_RE = /^\s*(`{3,}|~{3,})\s*$/;
/** 列表项那一行直接开的围栏：「- ```bash」「1. ```js」，可以套好几层 */
const LIST_FENCE_RE = /^(\s*(?:(?:[-*+]|\d{1,9}[.)])\s+)+)(`{3,}|~{3,})(.*)$/;
const indentOf = (s: string) => s.length - s.trimStart().length;

export interface BlockRange {
  /** 开围栏所在行（0 起） */
  lineStart: number;
  /** 闭围栏所在行 */
  lineEnd: number;
}

export interface BlockHint {
  /** 渲染时的开围栏行（0 起，前文增删行后可能过期） */
  lineStart?: number;
  /** 渲染时的闭围栏行（可能过期） */
  lineEnd?: number;
  /** 文档里第几个 mindmap 代码块（0 起）；前文增删行后保持不变 */
  index?: number;
}

export interface BlockSlot<T> {
  index: number;
  lastSource: string;
  state: T;
}

function normalizeInner(s: string): string {
  return s.replace(/\r\n/g, "\n").replace(/\n$/, "");
}

/** 列出文本里所有 mindmap 代码块（跳过其他代码围栏里嵌套的 ```mindmap） */
export function findMindmapBlocks(text: string): (BlockRange & { inner: string })[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: (BlockRange & { inner: string })[] = [];
  /** indent：围栏里的内容至少缩进多少（列表项里的围栏），少于它的非空行说明列表项结束了，围栏跟着结束 */
  let open: { line: number; fence: string; mindmap: boolean; indent: number } | null = null;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (open) {
      const m = CLOSE_RE.exec(l);
      if (m && indentOf(l) <= open.indent + 3 && m[1][0] === open.fence[0] && m[1].length >= open.fence.length) {
        if (open.mindmap) blocks.push({ lineStart: open.line, lineEnd: i, inner: lines.slice(open.line + 1, i).join("\n") });
        open = null;
        continue;
      }
      if (!l.trim() || indentOf(l) >= open.indent) continue;
      open = null;
    }
    const m = FENCE_OPEN_RE.exec(l);
    if (m && (m[1][0] !== "`" || !m[2].includes("`"))) {
      open = { line: i, fence: m[1], mindmap: MINDMAP_INFO_RE.test(m[2]), indent: 0 };
      continue;
    }
    // 列表项里的脑图块不收（写回时补不出缩进），只为了不把它的闭围栏当成开围栏
    const li = LIST_FENCE_RE.exec(l);
    if (li && (li[2][0] !== "`" || !li[3].includes("`"))) open = { line: i, fence: li[2], mindmap: false, indent: li[1].length };
  }
  return blocks;
}

/** 根据渲染时拿到的围栏行号找出该块在全文 mindmap 代码块里的序号（0 起），找不到返回 -1 */
export function findBlockIndex(text: string, range: BlockRange, expectedInner?: string): number {
  const blocks = findMindmapBlocks(text);
  const exact = blocks.findIndex((b) => b.lineStart === range.lineStart && b.lineEnd === range.lineEnd);
  if (exact >= 0) return exact;
  const byStart = blocks.findIndex((b) => b.lineStart === range.lineStart);
  if (byStart >= 0 && (expectedInner === undefined || normalizeInner(blocks[byStart].inner) === normalizeInner(expectedInner))) return byStart;
  return -1;
}

/**
 * 定位要写回的块：
 * 1. 有序号时优先按序号核对内容；
 * 2. 没有序号时按行号核对内容；
 * 3. 都对不上时在全文里找内容相同的块，唯一才算数；
 * 4. 不再在内容对不上时盲接受行号处的任意代码块，避免重复内容或过期行号写错块。
 */
export function locateBlock(text: string, hint: BlockHint | null, expectedInner: string): BlockRange | null {
  const expected = normalizeInner(expectedInner);
  const blocks = findMindmapBlocks(text);
  const matches = (b: BlockRange & { inner: string }) => normalizeInner(b.inner) === expected;
  if (hint?.index !== undefined && hint.index >= 0 && hint.index < blocks.length) {
    const byIdx = blocks[hint.index];
    if (matches(byIdx)) return { lineStart: byIdx.lineStart, lineEnd: byIdx.lineEnd };
  } else if (hint?.lineStart !== undefined && hint?.lineEnd !== undefined) {
    const byLine = blocks.find((b) => b.lineStart === hint.lineStart && b.lineEnd === hint.lineEnd);
    if (byLine && matches(byLine)) return { lineStart: byLine.lineStart, lineEnd: byLine.lineEnd };
  }
  const same = blocks.filter(matches);
  if (same.length === 1) return { lineStart: same[0].lineStart, lineEnd: same[0].lineEnd };
  return null;
}

/** 按内容对齐已有的代码块状态槽位到新文档里的代码块序号，应对前插、删块、重排与原地改字 */
export function reconcileBlockSlots<T>(existing: BlockSlot<T>[], nextInners: string[]): Map<number, T> {
  const norm = nextInners.map(normalizeInner);
  const used = new Set<number>();
  const out = new Map<number, T>();
  const sorted = [...existing].sort((a, b) => a.index - b.index);
  const n = norm.length;
  if (sorted.every((slot) => slot.index >= 0 && slot.index < n && normalizeInner(slot.lastSource) === norm[slot.index])) {
    for (const slot of sorted) out.set(slot.index, slot.state);
    return out;
  }
  const m = sorted.length;
  const srcList = sorted.map((s) => normalizeInner(s.lastSource));
  // Pass 1: 用最长公共子序列保住相对顺序（前插同内容新块时不会把后两个重复块的状态对调），并在长度相同时优先留在原序号
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (srcList[i] === norm[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const matched = new Set<BlockSlot<T>>();
  for (let i = 0, j = 0; i < m && j < n; ) {
    if (srcList[i] === norm[j]) {
      if (j === sorted[i].index || dp[i][j + 1] < dp[i][j]) {
        out.set(j, sorted[i].state);
        used.add(j);
        matched.add(sorted[i]);
        i++;
      }
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }
  // Pass 2: 剩下仍能按内容对上的槽位（例如两块互换顺序）
  const unmatched = sorted.filter((s) => !matched.has(s));
  const stillUnmatched: BlockSlot<T>[] = [];
  for (const slot of unmatched) {
    const src = normalizeInner(slot.lastSource);
    const hit = norm.findIndex((text, i) => !used.has(i) && text === src);
    if (hit >= 0) {
      used.add(hit);
      out.set(hit, slot.state);
    } else {
      stillUnmatched.push(slot);
    }
  }
  // Pass 3: 内容被原地改动的槽位，原序号未被占用时留在原位
  for (const slot of stillUnmatched) {
    if (slot.index >= 0 && slot.index < n && !used.has(slot.index)) {
      used.add(slot.index);
      out.set(slot.index, slot.state);
    }
  }
  return out;
}

/** 用 nextInner 替换 range 里的块内容，返回新文本 */
export function replaceBlock(text: string, range: BlockRange, nextInner: string): string {
  const lines = text.split("\n");
  const inner = normalizeInner(nextInner);
  const body = inner === "" ? [] : inner.split("\n");
  return [...lines.slice(0, range.lineStart + 1), ...body, ...lines.slice(range.lineEnd)].join("\n");
}
