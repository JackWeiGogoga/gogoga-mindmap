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

/** 只拆行内文字，块、换行和不可拆的内容都隔开前后两段。 */
const SKIP = [
  ".mm-pb, .katex, .math, mjx-container, svg, table, img, .mm-task, .mm-quiz-tag",
  ".mm-img-wrap, .mm-map-preview, [contenteditable='true']",
  "br, div, p, ul, ol, li, blockquote, pre, hr, section, article, h1, h2, h3, h4, h5, h6",
].join(", ");

export function wrapPunct(root: HTMLElement): void {
  if (root.isContentEditable) return;
  const doc = root.ownerDocument;
  let groupId = 0;
  for (const pb of root.querySelectorAll<HTMLElement>(".mm-pb[data-pb-group]")) {
    groupId = Math.max(groupId, Number(pb.dataset.pbGroup) + 1);
  }
  let inSeg = false;
  function cut() {
    if (inSeg) groupId++;
    inSeg = false;
  }
  function walk(parent: Element) {
    // 替换文本时不能遍历实时变化的 childNodes。
    for (const child of Array.from(parent.childNodes)) {
      if (child.nodeType === 1) {
        const el = child as Element;
        if (el.matches(SKIP)) cut();
        else walk(el);
        continue;
      }
      if (child.nodeType !== 3 || !child.textContent) continue;
      if (PUNCT_ONLY.test(child.textContent)) {
        cut();
        continue;
      }
      const frag = doc.createDocumentFragment();
      for (const part of splitPunct(child.textContent)) {
        if (!part.blank) {
          cut();
          frag.append(doc.createTextNode(part.text));
        } else {
          const span = doc.createElement("span");
          span.className = "mm-pb";
          span.dataset.pbGroup = String(groupId);
          span.textContent = part.text;
          frag.append(span);
          inSeg = true;
        }
      }
      child.replaceWith(frag);
    }
  }
  walk(root);
}

// 只在退出时还原由本模式揭开的高亮、加粗。
const revealedClozes = new WeakSet<Element>();

function revealCloze(el: Element, open: boolean): void {
  el.classList.toggle("is-revealed", open);
  if (open) revealedClozes.add(el);
  else {
    revealedClozes.delete(el);
    if (!el.classList.length) el.removeAttribute("class");
  }
}

/** 点文字切换这一段；点遮住的高亮或加粗本身时，切换它覆盖的所有段。 */
export function togglePunct(target: Element, selector: string): boolean {
  const label = target.closest(".mm-label");
  if (!label) return false;
  const hit = target.closest(".mm-pb") ?? target.closest(selector);
  if (!hit || !label.contains(hit)) return false;
  const seeds = hit.matches(".mm-pb") ? [hit] : hit.querySelectorAll(".mm-pb");
  const groups = new Set(Array.from(seeds, (pb) => pb.getAttribute("data-pb-group")));
  if (!groups.size) return false;

  const parts = Array.from(label.querySelectorAll(".mm-pb")).filter((pb) => groups.has(pb.getAttribute("data-pb-group")));
  const open = parts.some((pb) => !pb.classList.contains("is-revealed"));
  const ancestors = new Set<Element>();
  for (const pb of parts) {
    pb.classList.toggle("is-revealed", open);
    for (let el = pb.parentElement; el && el !== label; el = el.parentElement) {
      if (el.matches(selector)) ancestors.add(el);
    }
  }
  for (const el of ancestors) revealCloze(el, !!el.querySelector(".mm-pb.is-revealed"));
  return true;
}

/** 退出「只留标点」：拆掉 .mm-pb，文字原样合回去 */
export function unwrapPunct(root: HTMLElement): void {
  const parents = new Set<Node>();
  for (const s of Array.from(root.querySelectorAll(".mm-pb"))) {
    if (s.parentNode) parents.add(s.parentNode);
    for (let el = s.parentElement; el && el !== root; el = el.parentElement) {
      if (revealedClozes.has(el)) revealCloze(el, false);
      if (el.matches(".mm-label")) break;
    }
    s.replaceWith(root.ownerDocument.createTextNode(s.textContent ?? ""));
  }
  for (const p of parents) p.normalize();
}
