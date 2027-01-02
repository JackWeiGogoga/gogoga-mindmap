/**
 * 「在笔记里隐藏格式标签」（设置，默认关）：Markdown 笔记的实时预览里，把脑图写进文字的格式标签
 * （文字颜色 <span style="color:…">、荧光笔 <mark style="background:…">、<mark>、下划线 <u>、<strong> 这些）藏起来，
 * 直接显示成效果，和脑图节点编辑框里一样。认标签的规则和节点渲染共用（formatSpans），脑图里能显示的这里都能藏。
 * 源码模式、代码块、行内代码、公式、frontmatter 里不动（行内代码、公式由 formatSpans 的分词自然跳过）。藏起来的标签是原子范围，删字、打字只动看得见的字，标签保持成对
 *
 * 光标不在这段标签里时：Obsidian 自己会把整段行内 HTML 换成一块原样显示的 HTML（cm-html-embed），里面的 **加粗**、==高亮== 不解析，
 * 星号原样露出来。这里用最高优先级、和它同一范围的部件盖过去，按脑图节点的渲染（renderInline）画出来，标签里的 Markdown 也显示成效果。
 * 光标碰到这段（和 Obsidian 一样）就不画部件，露出源码，标签照旧藏着、只显示文字
 *
 * <br>（脑图节点里的换行存成它）：光标一进到这一行，Obsidian 就露出源码，几行连成一行。这里不管光标在不在都显示成换行，
 * 整个当成一个字（群友反馈）
 */

import { EditorSelection, EditorState, type Extension, Prec, type Range, Transaction, findClusterBreak } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate, WidgetType } from "@codemirror/view";
import { editorLivePreviewField, finishRenderMath, renderMath } from "obsidian";
import { renderInline } from "./inline";
import { fencedLines } from "./fence";
import { formatSpans, guardHiddenMarks, type FormatSpan, type TextEdit } from "./live-preview";
import { noteBreaks } from "./note-breaks";

const HIDE = Decoration.replace({});
const U = Decoration.mark({ class: "mm-note-u" });
const MARK = Decoration.mark({ class: "mm-note-mark" });
const FORMAT = {
  strong: Decoration.mark({ class: "mm-note-strong" }),
  em: Decoration.mark({ class: "mm-note-em" }),
  del: Decoration.mark({ class: "mm-note-del" }),
};

const livePreview = (state: EditorState) => state.field(editorLivePreviewField, false) ?? false;

/** 第 1～n 行里哪几行在代码块、公式块、frontmatter 里（下标是行号 - 1） */
function fenced(state: EditorState, upToLine: number): boolean[] {
  const doc = state.doc;
  return fencedLines((i) => doc.line(i + 1).text, Math.min(upToLine, doc.lines));
}

/** 这一行里藏着标签的几段（只要 HTML 标签那几种；** == 这些 Markdown 标记交给 Obsidian 自己） */
function lineSpans(lineFrom: number, text: string): FormatSpan[] {
  if (!text.includes("<")) return [];
  return formatSpans(text)
    .filter((s) => s.html)
    .map((s) => ({ ...s, from: s.from + lineFrom, to: s.to + lineFrom, innerFrom: s.innerFrom + lineFrom, innerTo: s.innerTo + lineFrom }));
}

/** 颜色值来自 COLOR_OPEN_SRC 的匹配（十六进制、颜色名、rgba(数字)），放进 style 是安全的 */
function contentMark(span: FormatSpan): Decoration {
  if (span.kind === "color") return Decoration.mark({ attributes: { style: `color: ${span.color}` } });
  if (span.kind === "bg") return Decoration.mark({ class: "mm-note-mark", attributes: { style: `background: ${span.color}` } });
  // 带别的样式的标签：style 已经过 safeStyle
  if (span.kind === "styled" || span.kind === "styledMark") return Decoration.mark({ class: span.kind === "styledMark" ? "mm-note-mark" : undefined, attributes: { style: span.style ?? "" } });
  if (span.kind === "strong" || span.kind === "em" || span.kind === "del") return FORMAT[span.kind];
  return span.kind === "u" ? U : MARK;
}

/** 光标不在里面的一整段标签：按脑图节点的样子画出来（颜色、荧光笔、下划线连同里面的加粗、高亮、链接） */
class TagsWidget extends WidgetType {
  constructor(readonly src: string) {
    super();
  }
  eq(other: TagsWidget): boolean {
    return other.src === this.src;
  }
  toDOM(): HTMLElement {
    const el = createSpan({ cls: "mm-note-tags" });
    renderInline(el, this.src, {
      renderMath: (tex) => {
        const m = renderMath(tex, false);
        void finishRenderMath();
        return m;
      },
    });
    return el;
  }
  /** 点它：交给编辑器放光标，光标进到这段后露出源码 */
  ignoreEvent(): boolean {
    return false;
  }
}

/** <br>：显示成真的换行 */
class BreakWidget extends WidgetType {
  eq(): boolean {
    return true;
  }
  toDOM(): HTMLElement {
    const el = createSpan({ cls: "mm-note-br" });
    el.createEl("br");
    // 零宽空格占住下一行的开头：光标在换行后面时要画在那里；换行后面没有字时，那一行也有高度
    el.appendText("\u200b");
    return el;
  }
  /** 光标画在哪：换行前面是上一行末尾，后面是下一行开头。不管的话，按 → 过来光标还画在上一行末尾 */
  coordsAt(dom: HTMLElement, pos: number): { left: number; right: number; top: number; bottom: number } | null {
    const range = dom.ownerDocument.createRange();
    const text = dom.lastChild;
    if (pos > 0 && text) {
      range.selectNodeContents(text);
      const r = range.getClientRects();
      const at = r[r.length - 1];
      return at ? { left: at.right, right: at.right, top: at.top, bottom: at.bottom } : null;
    }
    const at = dom.getClientRects()[0];
    return at ? { left: at.left, right: at.left, top: at.top, bottom: at.bottom } : null;
  }
  ignoreEvent(): boolean {
    return false;
  }
}

const BREAK = Decoration.replace({ widget: new BreakWidget() });

/** 选区碰到 [from, to]（含两头）：和 Obsidian 露出行内 HTML 源码的条件一样 */
function touched(view: EditorView, from: number, to: number): boolean {
  return view.state.selection.ranges.some((r) => r.from <= to && r.to >= from);
}

/**
 * Obsidian 是不是正把这一整段画成一块（它的部件在状态里，不是函数）。编辑器没有焦点时（在脑图里选节点，光标跟到这一行），
 * 光标就算贴着这段它也照样画；只藏标签的话，剩下的字会被它那一块盖掉，整段消失（用户 2027-01-02 遇到）
 */
function drawnByObsidian(view: EditorView, from: number, to: number): boolean {
  let hit = false;
  for (const set of view.state.facet(EditorView.decorations)) {
    if (typeof set === "function") continue;
    set.between(from, to, (a, b, v) => {
      if (a <= from && b >= to && (v.spec as { widget?: unknown }).widget) hit = true;
    });
    if (hit) break;
  }
  return hit;
}

function build(view: EditorView): { deco: DecorationSet; atomic: DecorationSet } {
  const deco: Range<Decoration>[] = [];
  const atomic: Range<Decoration>[] = [];
  if (livePreview(view.state)) {
    const doc = view.state.doc;
    const ranges = view.visibleRanges;
    const skip = ranges.length ? fenced(view.state, doc.lineAt(ranges[ranges.length - 1].to).number) : [];
    for (const { from, to } of ranges) {
      for (let pos = from; pos <= to; ) {
        const line = doc.lineAt(pos);
        if (skip[line.number - 1]) {
          pos = line.to + 1;
          continue;
        }
        const spans = lineSpans(line.from, line.text);
        // 最外层的标签段（不在别的标签段里面）：光标不在里面就整段画成部件，里面套着的标签一起交给它
        const drawn: FormatSpan[] = [];
        for (const span of spans) {
          if (spans.some((o) => o !== span && o.from <= span.from && o.to >= span.to && (o.from < span.from || o.to > span.to))) continue;
          if (touched(view, span.from, span.to) && !drawnByObsidian(view, span.from, span.to)) continue;
          drawn.push(span);
          deco.push(Decoration.replace({ widget: new TagsWidget(view.state.sliceDoc(span.from, span.to)) }).range(span.from, span.to));
        }
        for (const span of spans) {
          if (drawn.some((d) => d.from <= span.from && d.to >= span.to)) continue;
          deco.push(contentMark(span).range(span.innerFrom, span.innerTo));
          const marks = [HIDE.range(span.from, span.innerFrom), HIDE.range(span.innerTo, span.to)];
          deco.push(...marks);
          atomic.push(...marks);
        }
        for (const b of noteBreaks(line.text)) {
          const at = BREAK.range(line.from + b.from, line.from + b.to);
          // 整段画成部件的，里面的换行已经画好了
          if (drawn.some((d) => d.from <= at.from && d.to >= at.to)) continue;
          deco.push(at);
          atomic.push(at);
        }
        pos = line.to + 1;
      }
    }
  }
  return { deco: Decoration.set(deco, true), atomic: Decoration.set(atomic, true) };
}

const tagsPlugin = ViewPlugin.fromClass(
  class {
    deco: DecorationSet;
    atomic: DecorationSet;
    constructor(view: EditorView) {
      ({ deco: this.deco, atomic: this.atomic } = build(view));
    }
    update(u: ViewUpdate) {
      // 得到、失去焦点时 Obsidian 会重新决定画不画它那一块（状态里的装饰跟着变），这里也要重算
      const redrawn = u.startState.facet(EditorView.decorations) !== u.state.facet(EditorView.decorations);
      if (u.docChanged || u.viewportChanged || u.selectionSet || redrawn || livePreview(u.state) !== livePreview(u.startState)) {
        ({ deco: this.deco, atomic: this.atomic } = build(u.view));
      }
    }
  },
  {
    decorations: (v) => v.deco,
    provide: (plugin) => EditorView.atomicRanges.of((view) => view.plugin(plugin)?.atomic ?? Decoration.none),
  },
);

/** 删字、打字碰到藏着的标签时只动看得见的字（规则见 guardHiddenMarks）；只管改动都在同一行里的情况 */
const keepTagsPaired = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged || !(tr.isUserEvent("delete") || tr.isUserEvent("input.type") || tr.isUserEvent("input.paste"))) return tr;
  const st = tr.startState;
  if (st.selection.ranges.length > 1 || !livePreview(st)) return tr;
  const edits: TextEdit[] = [];
  tr.changes.iterChanges((from, to, _a, _b, ins) => edits.push({ from, to, insert: ins.toString() }));
  const line = st.doc.lineAt(edits[0].from);
  if (edits.some((e) => e.from < line.from || e.to > line.to)) return tr;
  const hidden = lineSpans(line.from, line.text);
  if (!hidden.length || fenced(st, line.number)[line.number - 1]) return tr;
  const off = line.from;
  const local = (s: FormatSpan): FormatSpan => ({ ...s, from: s.from - off, to: s.to - off, innerFrom: s.innerFrom - off, innerTo: s.innerTo - off });
  const text = line.text;
  const backward = tr.isUserEvent("delete.backward") ? true : tr.isUserEvent("delete.forward") ? false : null;
  const fixed = guardHiddenMarks(
    text,
    hidden.map(local),
    edits.map((e) => ({ from: e.from - off, to: e.to - off, insert: e.insert })),
    backward,
    (p) => findClusterBreak(text, p, false),
    (p) => findClusterBreak(text, p, true),
  );
  if (!fixed) return tr;
  if (!fixed.length) return [];
  const changes = st.changes(fixed.map((e) => ({ from: e.from + off, to: e.to + off, insert: e.insert })));
  const first = fixed[0];
  return {
    changes,
    selection: EditorSelection.cursor(changes.mapPos(first.from + off, -1) + first.insert.length),
    userEvent: tr.annotation(Transaction.userEvent),
    scrollIntoView: tr.scrollIntoView,
  };
});

/**
 * 回车（列表里接着出「- 」也算）落在藏着的标签里：光标看着在字后面，其实在 </span> 前面，直接换行会把开始、结束标签拆到两行，
 * 两行都露出标签碎片。改成：在文字末尾就挪到结束标签后面换行，在开头就挪到开始标签前面；在中间就前一行补上结束标签、
 * 新的一行开头补上同样的开始标签（嵌套的一层层成对），两行各自完整，后半段保持原来的格式
 */
const splitTagsOnNewline = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged || !tr.isUserEvent("input") || tr.isUserEvent("input.paste")) return tr;
  const st = tr.startState;
  const sel = st.selection;
  if (sel.ranges.length > 1 || !sel.main.empty || !livePreview(st)) return tr;
  const edits: TextEdit[] = [];
  tr.changes.iterChanges((from, to, _a, _b, ins) => edits.push({ from, to, insert: ins.toString() }));
  if (edits.length !== 1 || !edits[0].insert.includes("\n")) return tr;
  // 真实按回车时 Obsidian 交来的常是「把前一个字换成 那个字 + 换行 + 列表符号」（input.type），先去掉两头相同的部分，还原成纯插入
  let { from: at, to: end, insert } = edits[0];
  const old = st.doc.sliceString(at, end);
  let k = 0;
  while (k < old.length && k < insert.length && old[k] === insert[k]) k++;
  let j = 0;
  while (j < old.length - k && j < insert.length - k && old[old.length - 1 - j] === insert[insert.length - 1 - j]) j++;
  at += k;
  end -= j;
  insert = insert.slice(k, insert.length - j);
  if (at !== end || at !== sel.main.head || !insert.includes("\n")) return tr;
  const line = st.doc.lineAt(at);
  if (fenced(st, line.number)[line.number - 1]) return tr;
  const spans = lineSpans(line.from, line.text).filter((s) => s.from < at && at < s.to);
  if (!spans.length) return tr;
  // 落在文字的头尾：挪到标签外面（从里往外一层层看）
  let pos = at;
  for (let moved = true; moved; ) {
    moved = false;
    for (const s of spans) {
      if (pos === s.innerTo && pos < s.to) {
        pos = s.to;
        moved = true;
      } else if (pos === s.innerFrom && pos > s.from) {
        pos = s.from;
        moved = true;
      }
    }
  }
  // 还在里面的：在中间断开，补成两段完整的
  const inside = spans.filter((s) => s.innerFrom < pos && pos < s.innerTo).sort((a, b) => a.from - b.from);
  const text = (a: number, b: number) => st.doc.sliceString(a, b);
  const close = [...inside].reverse().map((s) => text(s.innerTo, s.to)).join("");
  const open = inside.map((s) => text(s.from, s.innerFrom)).join("");
  const out = close + insert + open;
  if (pos === at && !inside.length) return tr;
  return {
    changes: { from: pos, insert: out },
    selection: EditorSelection.cursor(pos + out.length),
    userEvent: tr.annotation(Transaction.userEvent),
    scrollIntoView: true,
  };
});

export function noteTagsExtension(): Extension {
  // 最高优先级：和 Obsidian 的行内 HTML 部件同一范围时，画的是我们的
  return [Prec.highest(tagsPlugin), keepTagsPaired, splitTagsOnNewline];
}
