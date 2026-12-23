/**
 * 「在笔记里把折叠按钮放到右侧」（设置，默认关）：脑图笔记在实时预览模式下，
 * 在标题和有子级的列表行最右侧常显折叠/展开按钮，复用 CM6 / Obsidian 原生折叠状态（foldState、
 * foldEffect、unfoldEffect），不改写笔记原文。
 */

import { EditorSelection, type EditorState, type Extension, type Line, type Range, StateEffect } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate, WidgetType } from "@codemirror/view";
import { codeFolding, foldable, foldedRanges, foldEffect, foldState, unfoldEffect } from "@codemirror/language";
import { editorLivePreviewField, setIcon } from "obsidian";
import { fencedLines } from "./fence";
import { t } from "./i18n";
import { computeFoldRange, foldableLineKind, foldSelectionFallback } from "./note-fold-core";

function foldOnLine(state: EditorState, line: Line): { from: number; to: number } | null {
  let found: { from: number; to: number } | null = null;
  foldedRanges(state).between(line.from, line.to, (from, to) => {
    if (!found && from >= line.from && from <= line.to && to > line.to) found = { from, to };
  });
  return found;
}

function resolveFoldRange(state: EditorState, line: Line, getFenced: () => boolean[]): { from: number; to: number } | null {
  const native = foldable(state, line.from, line.to);
  if (native && native.to > line.to) {
    if (!state.doc.sliceString(native.from, native.to).trim()) return null;
    return native;
  }
  return computeFoldRange(state.doc, line.number, getFenced(), state.tabSize);
}

function toggleFoldAtDOM(view: EditorView, el: HTMLElement): void {
  if (!el.isConnected) return;
  let pos: number;
  try {
    pos = view.posAtDOM(el);
  } catch {
    return;
  }
  const state = view.state;
  const line = state.doc.lineAt(Math.max(0, Math.min(pos, state.doc.length)));
  const existing = foldOnLine(state, line);
  if (existing) {
    view.dispatch({ effects: [unfoldEffect.of(existing)] });
    return;
  }
  const range = resolveFoldRange(state, line, () => fencedLines((i) => state.doc.line(i + 1).text, state.doc.lines));
  if (!range) return;
  const effects: StateEffect<unknown>[] = [foldEffect.of(range)];
  if (!state.field(foldState, false)) effects.push(StateEffect.appendConfig.of(codeFolding()));
  const fallback = foldSelectionFallback(state.selection.ranges, range);
  view.dispatch({
    effects,
    ...(fallback !== null ? { selection: EditorSelection.cursor(fallback) } : {}),
  });
}

class FoldButtonWidget extends WidgetType {
  constructor(readonly folded: boolean) {
    super();
  }
  eq(other: FoldButtonWidget): boolean {
    return other.folded === this.folded;
  }
  toDOM(view: EditorView): HTMLElement {
    const el = createSpan({
      cls: this.folded ? "mm-note-fold-btn is-folded" : "mm-note-fold-btn",
    });
    el.setAttribute("role", "button");
    el.setAttribute("aria-expanded", String(!this.folded));
    el.setAttribute("aria-label", t(this.folded ? "noteFold.unfold" : "noteFold.fold"));
    el.dataset.folded = String(this.folded);
    setIcon(el, "chevron-right");
    el.addEventListener("mousedown", (ev) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      ev.stopPropagation();
    });
    el.addEventListener("dblclick", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    el.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      toggleFoldAtDOM(view, el);
    });
    return el;
  }
  ignoreEvent(): boolean {
    return true;
  }
}

export function noteFoldRightExtension(active: (view: EditorView) => boolean): Extension {
  const editorAttr = EditorView.editorAttributes.of((view) => (active(view) ? { class: "mm-note-fold-on" } : null));
  const plugin = ViewPlugin.fromClass(
    class {
      on: boolean;
      decorations: DecorationSet;

      constructor(readonly view: EditorView) {
        this.on = active(view);
        this.decorations = this.build(view);
      }

      update(u: ViewUpdate): void {
        const next = active(u.view);
        const toggled = next !== this.on;
        if (toggled) this.on = next;
        if (
          toggled ||
          u.docChanged ||
          u.viewportChanged ||
          u.startState.field(foldState, false) !== u.state.field(foldState, false) ||
          u.startState.field(editorLivePreviewField, false) !== u.state.field(editorLivePreviewField, false) ||
          u.transactions.some((tr) => tr.reconfigured)
        ) {
          this.decorations = this.build(u.view);
        }
      }

      build(view: EditorView): DecorationSet {
        if (!this.on || !view.visibleRanges.length) return Decoration.none;
        const doc = view.state.doc;
        const lastVisible = doc.lineAt(view.visibleRanges[view.visibleRanges.length - 1].to).number;
        const fencedVisible = fencedLines((i) => doc.line(i + 1).text, lastVisible);
        let fullFenced: boolean[] | null = null;
        const decos: Range<Decoration>[] = [];
        const seen = new Set<number>();

        for (const { from, to } of view.visibleRanges) {
          for (let pos = from; pos <= to; ) {
            const line = doc.lineAt(pos);
            if (!seen.has(line.number)) {
              seen.add(line.number);
              if (!fencedVisible[line.number - 1] && foldableLineKind(line.text)) {
                const existing = foldOnLine(view.state, line);
                const range = existing ?? resolveFoldRange(view.state, line, () => (fullFenced ??= fencedLines((i) => doc.line(i + 1).text, doc.lines)));
                if (range) {
                  const folded = !!existing;
                  decos.push(Decoration.line({ attributes: { class: folded ? "mm-note-fold-line is-folded" : "mm-note-fold-line" } }).range(line.from));
                  decos.push(Decoration.widget({ widget: new FoldButtonWidget(folded), side: -1 }).range(line.from));
                }
              }
            }
            if (line.to >= doc.length) break;
            pos = line.to + 1;
          }
        }
        return Decoration.set(decos, true);
      }
    },
    { decorations: (v) => v.decorations },
  );
  return [editorAttr, plugin];
}
