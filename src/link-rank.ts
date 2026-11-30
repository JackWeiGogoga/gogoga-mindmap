/**
 * [[ 补全的候选排序。脑图节点、脑图里的表格、gogoga Table 的格子共用（随 scripts/sync-table.mjs 复制到表格）。
 * 不依赖 Obsidian：调用方传进来按最近修改排好的文件列表。
 */

export interface LinkCandidate {
  /** 笔记是不带 .md 的名字，附件是带扩展名的文件名 */
  name: string;
  /** 所在文件夹（库根目录是空串） */
  folder: string;
  isNote: boolean;
}

const NAME_COLLATOR = new Intl.Collator("zh-Hans-u-co-pinyin", { numeric: true, sensitivity: "base" });

/**
 * 完全同名 → 以输入开头 → 包含输入 → 路径里包含；同一档里笔记排在图片等附件前面（B 站 FORMORE：表格里图片排在前面）。
 * 没输入时按传进来的顺序（最近修改）、笔记在前；有输入时同档按名称，中文按拼音
 */
export function rankLinkTargets<T extends LinkCandidate>(list: Iterable<T>, query: string, max: number): T[] {
  const q = query.trim().toLowerCase();
  const scored: { t: T; s: number }[] = [];
  let notes = 0;
  for (const t of list) {
    const name = t.name.toLowerCase();
    const m = !q ? 0 : name === q ? 0 : name.startsWith(q) ? 1 : name.includes(q) ? 2 : `${t.folder}/${name}`.toLowerCase().includes(q) ? 3 : -1;
    if (m < 0) continue;
    scored.push({ t, s: m + (t.isNote ? 0 : 0.5) });
    if (t.isNote) notes++;
    // 没输入时候选是全库：凑够 max 条笔记就不用再往下看了
    if (!q && notes >= max) break;
  }
  // sort 是稳定的：同分的保持传进来的顺序
  return scored
    .sort((a, b) => a.s - b.s || (q ? NAME_COLLATOR.compare(a.t.name, b.t.name) : 0))
    .slice(0, max)
    .map((x) => x.t);
}

/** 光标前正在写的 [[链接]]。start 是 [[ 后面那个位置 */
export type LinkInput =
  | { kind: "file"; start: number; query: string }
  /** 写到了 #：path 是 # 前的笔记名，空串是当前笔记 */
  | { kind: "heading"; start: number; path: string; query: string }
  /** 在没写完的链接里，但没有补全：别名（|）、块（^）、多级标题（#甲#乙） */
  | { kind: "other" };

/** 看光标前是不是没写完的 [[链接]]；不是就返回 null。在链接里时 # 不是标签，不能弹标签列表 */
export function linkInput(before: string): LinkInput | null {
  const m = /\[\[([^[\]\n]*)$/.exec(before);
  if (!m) return null;
  const body = m[1];
  const start = before.length - body.length;
  if (/[|^]/.test(body)) return { kind: "other" };
  const hash = body.indexOf("#");
  if (hash < 0) return { kind: "file", start, query: body };
  const query = body.slice(hash + 1);
  return query.includes("#") ? { kind: "other" } : { kind: "heading", start, path: body.slice(0, hash).trim(), query };
}

export interface HeadingCandidate {
  /** 列表里显示的标题：去掉 %%注释%%（脑图的标记也写在里面） */
  name: string;
  level: number;
  /** 写在 # 后面的文字，和 Obsidian 自己补全的一样 */
  link: string;
}

/**
 * Obsidian 缓存里的标题 → 候选。toLink 是 Obsidian 的 stripHeadingForLink：链接要从标题原文来，
 * 注释、看不见的字符（U+2060）都得留着，少了 Obsidian 就找不到这个标题（#25）
 */
export function headingCandidates(headings: Iterable<{ heading: string; level: number }>, toLink: (heading: string) => string): HeadingCandidate[] {
  const out: HeadingCandidate[] = [];
  for (const h of headings) {
    const link = toLink(h.heading);
    if (link.trim()) out.push({ name: h.heading.replace(/%%.*?%%/g, "").trim() || h.heading, level: h.level, link });
  }
  return out;
}

/** 按打的字筛标题：以它开头的在前，同档按在笔记里的先后。看不见的字符打不出来，比较时去掉 */
export function rankHeadings(list: HeadingCandidate[], query: string, max: number): HeadingCandidate[] {
  const norm = (s: string) =>
    s
      .replace(/\u200b|\u200c|\u200d|\u2060|\ufeff/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  const q = norm(query);
  const starts: HeadingCandidate[] = [];
  const has: HeadingCandidate[] = [];
  for (const h of list) {
    const texts = [norm(h.name), norm(h.link)];
    if (texts.some((x) => x.startsWith(q))) starts.push(h);
    else if (texts.some((x) => x.includes(q))) has.push(h);
  }
  return [...starts, ...has].slice(0, max);
}
