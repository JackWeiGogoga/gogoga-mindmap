/**
 * 表格里搜索、只显示匹配的行（#24）：只影响显示，不改表、不写进笔记。
 * - 任意一列包含搜索的字就留下这一行（不分大小写）；比的是看得见的文字，链接、格式标记不算
 * - 表头、合计行一直显示
 * - 上下合并的几行当一组：其中一行对上了，整组都显示（不然合并格会被切开）
 * - 加密的格子不参与搜索（里面是密文）
 * - 隐藏的列不参与搜索（对上了也看不到是哪里对上的）
 */

import { colCount, hasTotal, headRows, hiddenCols, merges, rowCount } from "./ops";
import type { Table } from "./table";

/** 格子里的 Markdown 换成看得见的字（只为搜索用，粗略就行） */
export function searchText(md: string): string {
  if (md.includes("%%🔐")) return "";
  return (
    md
      // 注释
      .replace(/%%[\s\S]*?%%/g, " ")
      // ![[图片]]、[[笔记|别名]]：别名和笔记名都算
      .replace(/!?\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g, (_, target: string, alias?: string) => ` ${alias ?? ""} ${target} `)
      // [文字](网址)、![说明](图片)：文字和网址都算
      .replace(/!?\[([^\]]*)\]\(([^)]*)\)/g, " $1 $2 ")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, "")
      .replace(/\\\|/g, "|")
      .replace(/(\*\*|__|~~|==|`)/g, "")
      .replace(/\s+/g, " ")
      .trim()
  );
}

/**
 * 搜 query：返回要显示的行号（含表头、合计行）；query 是空的返回 null（不筛选）
 */
export function filterRows(t: Table, query: string): Set<number> | null {
  const q = query.trim().toLocaleLowerCase();
  if (!q) return null;
  const rows = rowCount(t);
  const cols = colCount(t);
  const head = headRows(t);
  const total = hasTotal(t) && rows - 1 >= head ? rows - 1 : -1;
  // 上下合并连起来的行归成一组（并查集）
  const parent = Array.from({ length: rows }, (_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  const ms = merges(t);
  for (const m of ms) for (let r = m.r1 + 1; r <= m.r2; r++) parent[root(r)] = root(m.r1);
  const hit = new Set<number>();
  const hidden = new Set(hiddenCols(t));
  for (let r = head; r < rows; r++) {
    if (r === total) continue;
    for (let c = 0; c < cols; c++) {
      // 合并格只看左上角那一格的字（别的格子是空的或者旧字）
      const m = ms.find((x) => r >= x.r1 && r <= x.r2 && c >= x.c1 && c <= x.c2);
      if (m && (m.r1 !== r || m.c1 !== c)) continue;
      // 隐藏的列跳过；横跨到看得见的列的合并格照常算（它画在看得见的那几列上）
      if (hidden.has(c) && !(m && Array.from({ length: m.c2 - m.c1 + 1 }, (_, i) => m.c1 + i).some((x) => !hidden.has(x)))) continue;
      if (searchText(t.cells[r][c] ?? "").toLocaleLowerCase().includes(q)) {
        hit.add(root(r));
        break;
      }
    }
  }
  const shown = new Set<number>();
  for (let r = 0; r < rows; r++) if (r < head || r === total || hit.has(root(r))) shown.add(r);
  return shown;
}

/**
 * 筛选着的时候能不能写这张表：行数、列数不变，藏起来的行一个字都不改。
 * 不满足的（插删行列、排序、移动、填充、粘贴到了看不见的行）一律不写，免得改到看不见的内容
 */
export function safeWhileFiltered(prev: Table, next: Table, shown: ReadonlySet<number>): boolean {
  if (rowCount(prev) !== rowCount(next) || colCount(prev) !== colCount(next)) return false;
  for (let r = 0; r < rowCount(prev); r++) {
    if (shown.has(r)) continue;
    const a = prev.cells[r];
    const b = next.cells[r];
    if (a === b) continue;
    for (let c = 0; c < colCount(prev); c++) if ((a[c] ?? "") !== (b[c] ?? "")) return false;
  }
  return true;
}
