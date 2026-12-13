/**
 * 节点里图片和文字的相对位置（GitHub #84）。
 * 文件里还是先后顺序：图片写在文字前面 = 上 / 左，写在后面 = 下 / 右；左右另外记一个 %%img=side%%。
 * 只有「一张图片 + 文字」、图片在最前或最后的节点能选位置；几张图、图夹在文字中间、只有图片的节点不提供。
 */

export type ImagePos = "top" | "bottom" | "left" | "right";

/** 嵌入：`![[…]]` 或 `![…](…)` */
const EMBED_RE = /!\[\[[^\]\n]+?\]\]|!\[[^\]\n]*\]\([^)\n]+\)/g;
const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|svg|bmp|avif|ico|tiff?|heic)$/i;
/** 图片和文字之间的空白、换行（<br>）：调位置时去掉，按新位置重新接 */
const GAP_RE = /^(?:\s|<br\s*\/?>)+|(?:\s|<br\s*\/?>)+$/gi;

function isImage(token: string): boolean {
  const target = token.startsWith("![[") ? token.slice(3, -2).split("|")[0] : (/\]\(([^)\s]+)/.exec(token)?.[1] ?? "");
  const path = target.split("#")[0].trim();
  return IMAGE_EXT_RE.test(path) || /^https?:\/\//i.test(path);
}

export interface ImageEdge {
  /** 图片在文字前面（start）还是后面（end） */
  at: "start" | "end";
  token: string;
  /** 去掉图片后的文字 */
  rest: string;
}

/** 文字里恰好一张图片、在最前或最后、另外还有文字：返回它；否则 null */
export function imageEdge(text: string): ImageEdge | null {
  const all = text.match(EMBED_RE) ?? [];
  if (all.length !== 1 || !isImage(all[0])) return null;
  const token = all[0];
  const trimmed = text.replace(GAP_RE, "");
  let at: ImageEdge["at"];
  if (trimmed.startsWith(token)) at = "start";
  else if (trimmed.endsWith(token)) at = "end";
  else return null;
  const rest = (at === "start" ? trimmed.slice(token.length) : trimmed.slice(0, trimmed.length - token.length)).replace(GAP_RE, "");
  return rest ? { at, token, rest } : null;
}

/** 现在的位置 */
export function imagePosOf(text: string, side: boolean | undefined): ImagePos | null {
  const e = imageEdge(text);
  if (!e) return null;
  if (side) return e.at === "start" ? "left" : "right";
  return e.at === "start" ? "top" : "bottom";
}

/** 换到新位置：返回新文字和要不要 img=side；不能换（不是一图一文）返回 null */
export function withImagePos(text: string, pos: ImagePos): { text: string; side: boolean } | null {
  const e = imageEdge(text);
  if (!e) return null;
  const first = pos === "top" || pos === "left";
  return { text: first ? `${e.token} ${e.rest}` : `${e.rest} ${e.token}`, side: pos === "left" || pos === "right" };
}

/**
 * 左右排：label 里那张图片留在原地，其余内容收进一个 span（.mm-img-text），图片在前就在左、在后就在右；
 * 图片两边的空白、<br> 去掉。找不到放在开头 / 结尾的那张图（比如图片加载失败换成了文字）就不动，返回 false
 */
export function layoutImageSide(label: HTMLElement): boolean {
  // 按 nodeName 判断，不用 instanceof：弹出窗口里的元素属于另一个窗口
  const blank = (n: ChildNode) => (n.nodeType === 3 && !n.textContent?.trim()) || n.nodeName === "BR";
  const kids = [...label.childNodes].filter((n) => !blank(n));
  const first = kids[0];
  const last = kids[kids.length - 1];
  const isImg = (n: ChildNode | undefined): n is HTMLImageElement => n?.nodeName === "IMG" && (n as HTMLElement).classList.contains("mm-img");
  const img = isImg(first) ? first : isImg(last) ? last : null;
  if (!img || kids.length < 2) return false;
  const text = createSpan({ cls: "mm-img-text" });
  for (const n of [...label.childNodes]) if (n !== img) text.append(n);
  // 包进来的开头 / 结尾的空白、换行去掉
  const trim = (pick: () => ChildNode | null) => {
    for (let n = pick(); n && blank(n); n = pick()) n.remove();
  };
  trim(() => text.firstChild);
  trim(() => text.lastChild);
  if (img === first) label.append(text);
  else label.prepend(text);
  return true;
}
