/**
 * 备注渲染后保留连续的空格（zhiqiang 2026-12-09）：Obsidian 渲染 Markdown 时 HTML 会把几个空格并成一个，
 * 编辑器里却是原样，进出编辑对不齐。把连续两个以上的空格包进 white-space: pre-wrap 的 span：
 * 显示宽度和编辑时一样，文字本身不变（复制出来还是普通空格，双击定位回原文也照样对得上）。
 * 代码、公式里不动（代码本来就保留，公式不是文字）
 */

/** 把一段文字切成「普通文字 / 连续空格」几段；没有连续空格返回 null */
export function splitSpaceRuns(text: string): { text: string; run: boolean }[] | null {
  if (!/ {2}/.test(text)) return null;
  const out: { text: string; run: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(/ {2,}/g)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ text: text.slice(last, at), run: false });
    out.push({ text: m[0], run: true });
    last = at + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), run: false });
  return out;
}

const SKIP = "code, pre, .math, mjx-container, .mm-keep-ws, svg, textarea, .cm-editor, script, style";

export function keepSpaces(root: HTMLElement): void {
  const doc = root.ownerDocument;
  const walker = doc.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
  const hits: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n as Text;
    if (t.data.includes("  ") && !t.parentElement?.closest(SKIP)) hits.push(t);
  }
  for (const t of hits) {
    const parts = splitSpaceRuns(t.data);
    if (!parts) continue;
    const frag = doc.createDocumentFragment();
    for (const p of parts) {
      if (!p.run) frag.append(doc.createTextNode(p.text));
      else {
        const s = doc.createElement("span");
        s.className = "mm-keep-ws";
        s.textContent = p.text;
        frag.append(s);
      }
    }
    t.replaceWith(frag);
  }
}
