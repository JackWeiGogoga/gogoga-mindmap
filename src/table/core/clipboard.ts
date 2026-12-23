/**
 * 和 Excel、飞书、Numbers 互相复制粘贴用的格式，以及整表导出 CSV（RFC 4180）。
 * 复制时同时给纯文本（制表符分隔，Excel 认）和 HTML 表格（飞书、Word、网页认）；
 * 粘贴时优先读 HTML 表格（在编辑器层用 DOMParser），没有再按制表符分隔的文字读。
 */

import { colCount, mergeAt, rowCount, shownText } from "./ops";
import { findSecrets, isSealed } from "./secret";
import type { Table } from "./table";

export const CSV_BOM = "\uFEFF";
export const CSV_SECRET_MASK = "••••••";

/** 一格写成 TSV：有制表符、换行、双引号的用双引号包起来，里面的双引号写两遍（和 Excel 一样） */
function tsvCell(s: string): string {
  return /[\t\n"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toTSV(grid: readonly (readonly string[])[]): string {
  return grid.map((row) => row.map(tsvCell).join("\t")).join("\n");
}

/** 一格写成 RFC 4180 CSV：含逗号、双引号、回车或换行时用双引号包起来，双引号写成 "" */
function csvCell(s: string): string {
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** 二维数组转 RFC 4180 CSV；bom 为真时在非空输出前加 UTF-8 BOM，方便 Excel 直接识别中文 */
export function toCSV(grid: readonly (readonly string[])[], bom = false): string {
  if (!grid.length) return "";
  const body = grid.map((row) => row.map(csvCell).join(",")).join("\r\n");
  return bom ? CSV_BOM + body : body;
}

/** 导出 CSV 时不接触 SecretBox，密文统一替换为遮罩，避免已解锁状态下泄露明文 */
function csvSafeCell(text: string): string {
  if (!text.includes("🔐") || !text.trim()) return text;
  if (isSealed(text)) return CSV_SECRET_MASK;
  let masked = text;
  for (const seg of findSecrets(text)) masked = masked.replace(seg, () => CSV_SECRET_MASK);
  return masked;
}

/** 整张表转成 CSV 二维数组：保留全部行列（含隐藏列、表头、合计、折叠行），合并格仅左上角导出内容，公式/合计导出显示值，密文脱敏 */
export function tableToCSVGrid(table: Table): string[][] {
  const rows = rowCount(table);
  const cols = colCount(table);
  const grid: string[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: string[] = [];
    for (let c = 0; c < cols; c++) {
      const m = mergeAt(table, r, c);
      if (m && (m.r1 !== r || m.c1 !== c)) row.push("");
      else row.push(csvSafeCell(shownText(table, r, c)));
    }
    grid.push(row);
  }
  return grid;
}

/** 整张表导出为 RFC 4180 CSV（默认带 UTF-8 BOM） */
export function tableToCSV(table: Table, bom = true): string {
  return toCSV(tableToCSVGrid(table), bom);
}

/** 从笔记路径拆出所在目录和无扩展名文件名；空路径用 fallback */
export function csvPathParts(sourcePath: string, fallback: string): { dir: string; base: string } {
  const clean = sourcePath.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  const slash = clean.lastIndexOf("/");
  const dir = slash >= 0 ? clean.slice(0, slash) : "";
  const file = slash >= 0 ? clean.slice(slash + 1) : clean;
  const base = file.replace(/\.md$/i, "").trim() || fallback;
  return { dir, base };
}

/**
 * 读制表符分隔的文字（Excel、飞书复制出来的纯文本）。带双引号的格子里可以有换行和制表符。
 * 末尾的空行去掉；只有一格时返回 1×1
 */
export function fromTSV(text: string): string[][] {
  const s = text.replace(/\r\n?/g, "\n");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let i = 0;
  let quoted = false;
  let atStart = true;
  while (i < s.length) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i += 2;
          continue;
        }
        quoted = false;
        i++;
        continue;
      }
      cell += ch;
      i++;
      continue;
    }
    if (ch === '"' && atStart) {
      quoted = true;
      atStart = false;
      i++;
      continue;
    }
    if (ch === "\t") {
      row.push(cell);
      cell = "";
      atStart = true;
      i++;
      continue;
    }
    if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      atStart = true;
      i++;
      continue;
    }
    cell += ch;
    atStart = false;
    i++;
  }
  row.push(cell);
  rows.push(row);
  while (rows.length > 1 && rows[rows.length - 1].every((c) => c === "")) rows.pop();
  return rows;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** HTML 表格：格子里的换行写成 <br>，第一行用 <th> */
export function toHTML(grid: readonly (readonly string[])[], headerRow: boolean): string {
  const rows = grid.map((row, i) => {
    const tag = headerRow && i === 0 ? "th" : "td";
    return `<tr>${row.map((c) => `<${tag}>${esc(c).replace(/\n/g, "<br>")}</${tag}>`).join("")}</tr>`;
  });
  return `<table>${rows.join("")}</table>`;
}

/**
 * 复制时把这片格子的 Markdown 原文（表格 + 下面那行设置注释）藏进 HTML 表格的一个属性里：
 * 粘到 Obsidian 正文时原样还原颜色、列宽、合并；Excel、Word 不认识这个属性，照常按 HTML 粘
 */
export const SOURCE_ATTR = "data-ggt-src";

export function sourceAttr(lines: readonly string[]): string {
  return ` ${SOURCE_ATTR}="${encodeURIComponent(lines.join("\n"))}"`;
}

/** 从剪贴板的 HTML 里取回藏着的原文；没有、或者坏了返回 null */
export function sourceFromHTML(html: string): string[] | null {
  const m = new RegExp(`${SOURCE_ATTR}="([^"]*)"`).exec(html);
  if (!m) return null;
  try {
    const text = decodeURIComponent(m[1]);
    return text ? text.split("\n") : null;
  } catch {
    return null;
  }
}
