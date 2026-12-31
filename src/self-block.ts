/**
 * 给本笔记的块写 ^id 时，把改动落到画布正在用的那棵树上。
 * 画布上可能有还没写进笔记的节点（正在编辑的新节点、刚从概要转成的概要主题），两棵树按下标对会错位，
 * 后面同级节点的备注就串了；隐藏的节点、概要主题也不在 children 里。这里按文件顺序、按内容配对，只改真正变了的节点。
 */
import { fileChildren, type MindNode } from "./model";

const sameNode = (a: MindNode, b: MindNode) => a.kind === b.kind && a.text === b.text;

/** 笔记里的节点（parsed）→ 画布上对应的节点。skip：正在编辑的新节点，笔记里还没有。配不上的不收 */
export function pairWithParsed(live: MindNode, parsed: MindNode, skip: MindNode | null = null): Map<MindNode, MindNode> {
  const out = new Map<MindNode, MindNode>();
  const visit = (l: MindNode, p: MindNode) => {
    out.set(p, l);
    const ls = fileChildren(l).filter((n) => n !== skip);
    const ps = fileChildren(p);
    if (ls.length === ps.length) return ps.forEach((c, i) => visit(ls[i], c));
    // 数目对不上：最长公共子序列，中间多出来的那几个跳过
    const dp = Array.from({ length: ps.length + 1 }, () => new Array<number>(ls.length + 1).fill(0));
    for (let i = ps.length - 1; i >= 0; i--)
      for (let j = ls.length - 1; j >= 0; j--) dp[i][j] = sameNode(ps[i], ls[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    for (let i = 0, j = 0; i < ps.length && j < ls.length; ) {
      if (sameNode(ps[i], ls[j])) visit(ls[j++], ps[i++]);
      else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
      else j++;
    }
  };
  visit(live, parsed);
  return out;
}

/**
 * before、after 是写 id 前后的笔记各解析一遍的结果（结构一样，只差那个 id）：把差别搬到画布的树上。
 * 有一处配不上就一处都不改，返回 false（调用方不写笔记）
 */
export function carryNoteChange(live: MindNode, before: MindNode, after: MindNode, skip: MindNode | null = null): boolean {
  const pairs = pairWithParsed(live, before, skip);
  const edits: { to: MindNode; from: MindNode }[] = [];
  const visit = (b: MindNode, a: MindNode): boolean => {
    if (b.note !== a.note || b.lead !== a.lead || b.tail !== a.tail || b.blockId !== a.blockId) {
      const to = pairs.get(b);
      if (!to) return false;
      edits.push({ to, from: a });
    }
    const bs = fileChildren(b);
    const as = fileChildren(a);
    return bs.length === as.length && bs.every((c, i) => visit(c, as[i]));
  };
  if (!visit(before, after)) return false;
  for (const { to, from } of edits) {
    to.note = from.note;
    to.lead = from.lead;
    to.tail = from.tail;
    to.blockId = from.blockId;
  }
  return true;
}

/** Enhancing Mindmap 的文件里，小写的行尾 ^id 表示折叠（见 MindNode.foldId）：给列表项、标题写引用用的 id 时带一个大写字母 */
export function plainBlockId(id: string, enhancing: boolean): string {
  return enhancing ? `B${id.slice(1)}` : id;
}
