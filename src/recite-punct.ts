/**
 * 背诵模式「只留标点」（B 站重返seven 的建议）：节点文字按标点、空白切开，标点和空白照常显示，
 * 其余每一段包成 .mm-pb 遮成横线，点一段揭开一段。只改显示，不写进文件。
 */

/** 标点、符号（emoji 也算，标记照常显示）和空白 */
const PUNCT_RUN = /([\s\p{P}\p{S}]+)/u;
const PUNCT_ONLY = /^[\s\p{P}\p{S}]+$/u;

/** 切成一段段：blank 为 true 的是要遮的文字，false 的是标点和空白 */
export function splitPunct(text: string): { text: string; blank: boolean }[] {
  return text
    .split(PUNCT_RUN)
    .filter((p) => p !== "")
    .map((p) => ({ text: p, blank: !PUNCT_ONLY.test(p) }));
}

/** 这些里面的文字不拆：公式、图片和表格、勾选框、选择题标签、已经包过的 */
const SKIP = ".mm-pb, .katex, .math, mjx-container, svg, table, img, .mm-task, .mm-quiz-tag, [contenteditable='true']";

/** 把 root 里的文字按标点拆开，要遮的包成 .mm-pb；包过的跳过，重复调用没关系 */
export function wrapPunct(root: HTMLElement): void {
  if (root.isContentEditable) return;
  const doc = root.ownerDocument;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n as Text;
    const p = t.parentElement;
    if (!p) continue;
    const skip = p.closest(SKIP);
    if (skip && root.contains(skip)) continue;
    if (!t.data || PUNCT_ONLY.test(t.data)) continue;
    texts.push(t);
  }
  for (const t of texts) {
    const frag = doc.createDocumentFragment();
    for (const part of splitPunct(t.data)) {
      if (!part.blank) frag.append(doc.createTextNode(part.text));
      else {
        const span = doc.createElement("span");
        span.className = "mm-pb";
        span.textContent = part.text;
        frag.append(span);
      }
    }
    t.replaceWith(frag);
  }
}

/** 退出「只留标点」：拆掉 .mm-pb，文字原样合回去 */
export function unwrapPunct(root: HTMLElement): void {
  const parents = new Set<Node>();
  for (const s of Array.from(root.querySelectorAll(".mm-pb"))) {
    if (s.parentNode) parents.add(s.parentNode);
    s.replaceWith(root.ownerDocument.createTextNode(s.textContent ?? ""));
  }
  for (const p of parents) p.normalize();
}
