/**
 * 编辑节点文字时粘贴网址：选中了文字就包成 [文字](网址)，和 Obsidian 编辑器里一样；
 * 本地文件、文件夹的绝对路径也照此处理，转成 file:// 地址。
 * 另外可选在没选中文字时抓网页标题，粘成 [标题](网址)（设置里开，默认关）。
 */

// 带 :// 的都算（https、file、zotero://…）；不带的只认这几个常见的，免得「备注:内容」被当成网址
const URL_RE = /^(?:[a-z][a-z0-9+.-]*:\/\/\S+|(?:mailto|tel|obsidian):\S+)$/i;
// 本地绝对路径：至少两段的 /a/b、Windows 的 C:\a、网络路径 \\server\share。路径里可以有空格
const POSIX_PATH_RE = /^\/[^/\s][^\n]*\/[^\n]*[^/\s]$/;
const WIN_PATH_RE = /^[a-z]:[\\/][^\n]*$/i;
const UNC_PATH_RE = /^\\\\[^\\\s]+\\[^\n]+$/;

/** 渲染时地址只认到第一个空白或右括号为止（见 inline.ts 的 [文字](url)），这几个字符要转义 */
function escapeDest(s: string): string {
  return s.replace(/[\s()<>]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0"));
}

/** 剪贴板文字是一个网址或本地路径时，返回放进 (…) 的地址；否则 null */
export function linkDestination(clip: string): string | null {
  const s = clip.trim();
  if (!s || s.includes("\n")) return null;
  if (URL_RE.test(s)) return escapeDest(s);
  let path: string | null = null;
  if (POSIX_PATH_RE.test(s)) path = s;
  else if (WIN_PATH_RE.test(s)) path = "/" + s.replace(/\\/g, "/");
  else if (UNC_PATH_RE.test(s)) path = s.replace(/\\/g, "/").replace(/^\/\//, "");
  if (path === null) return null;
  // /Users/a → file:///Users/a，C:\a → file:///C:/a，\\server\share → file://server/share。
  // % 先转，后面的 %20 才不会被当成原文里的百分号
  return "file://" + escapeDest(path.replace(/%/g, "%25"));
}

export interface ParsedWikilink {
  target: string;
  alias?: string;
}

export type ClipboardLink =
  | { kind: "wiki"; target: string; alias?: string }
  | { kind: "url"; url: string; display: string };

/** 解析单个无嵌入前缀的 [[...]] 双链；包含多段链接、换行、空目标或纯 #/^ 时返回 null */
export function parseWikilink(clip: string): ParsedWikilink | null {
  const s = clip.trim();
  if (!s || /[\r\n]/.test(s)) return null;
  const m = /^\[\[([^[\]\r\n]+)\]\]$/.exec(s);
  if (!m) return null;
  const inner = m[1];
  const bar = inner.indexOf("|");
  const target = (bar >= 0 ? inner.slice(0, bar) : inner).trim();
  if (!target || /^#?\^?$/.test(target)) return null;
  if (bar >= 0) return { target, alias: inner.slice(bar + 1).trim() };
  return { target };
}

/** 选中的文字能不能当双链别名：一行、不含 [ ] | */
export function wikilinkLabelable(selected: string): boolean {
  return linkableLabel(selected) && !selected.includes("|");
}

/** 解析剪贴板里的单个链接（双链优先，保留可选 alias；其次 URL / 本地路径） */
export function parseClipboardLink(clip: string): ClipboardLink | null {
  const wiki = parseWikilink(clip);
  if (wiki) return { kind: "wiki", target: wiki.target, ...(wiki.alias !== undefined ? { alias: wiki.alias } : {}) };
  const url = linkDestination(clip);
  if (url) return { kind: "url", url, display: clip.trim() };
  return null;
}

/** 选中的文字能不能当链接文字：一行、不含方括号（会把 [文字] 截断） */
export function linkableLabel(selected: string): boolean {
  return !!selected.trim() && !/[\n[\]]/.test(selected);
}

/** 选中文字 + 粘贴的网址或无别名双链 → [文字](网址) 或 [[目标|文字]]；不适用返回 null，照常粘贴 */
export function pastedLink(selected: string, clip: string): string | null {
  if (!linkableLabel(selected)) return null;
  const dest = linkDestination(clip);
  if (dest) return `[${selected}](${dest})`;
  const wiki = parseWikilink(clip);
  if (!wiki || wiki.alias !== undefined || selected.includes("|")) return null;
  return selected === wiki.target ? `[[${wiki.target}]]` : `[[${wiki.target}|${selected}]]`;
}

/** 只有网页地址才去抓标题 */
export function isWebUrl(clip: string): boolean {
  return /^https?:\/\/\S+$/i.test(clip.trim());
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
    }
    return ENTITIES[e.toLowerCase()] ?? all;
  });
}

/** 网页的标题：先看 og:title，没有再用 <title>；整理成能放进 [ ] 的一行 */
export function titleFromHtml(html: string): string | null {
  const og =
    /<meta[^>]+property\s*=\s*["']og:title["'][^>]*content\s*=\s*["']([^"']*)["']/i.exec(html)?.[1] ??
    /<meta[^>]+content\s*=\s*["']([^"']*)["'][^>]*property\s*=\s*["']og:title["']/i.exec(html)?.[1];
  const raw = og || /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] || "";
  const title = decodeEntities(raw)
    .replace(/[[\]]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return title || null;
}

/** 网页声明的编码：响应头里的 charset 优先，其次 <meta charset> */
export function htmlCharset(contentType: string | undefined, head: string): string {
  const fromHeader = /charset\s*=\s*["']?([\w-]+)/i.exec(contentType ?? "")?.[1];
  const fromMeta = /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(head)?.[1];
  return (fromHeader || fromMeta || "utf-8").toLowerCase();
}

/**
 * 剪贴板里各种「换行」统一成 \n：Word 的软回车（\u000b）、苹果 / PDF 等的行分隔符、段分隔符（\u2028、\u2029）、
 * 老 Mac 的 \r、\u0085。编辑框和 Markdown 只认 \n，别的当成普通字符，显示成空格或者干脆看不见，分好的行挤成一行（B 站反馈）
 */
// eslint-disable-next-line no-control-regex -- 要认的就是这几个控制字符
const ODD_BREAKS = /\r\n?|[\u000b\u000c\u0085\u2028\u2029]/g;
export function normalizeBreaks(text: string): string {
  return text.replace(ODD_BREAKS, "\n");
}
export function hasOddBreaks(text: string): boolean {
  // eslint-disable-next-line no-control-regex -- 同上
  return /[\r\u000b\u000c\u0085\u2028\u2029]/.test(text);
}
