import { type App, editorLivePreviewField } from "obsidian";
import type { Extension, StateField } from "@codemirror/state";
import { type EditorView, runScopeHandlers } from "@codemirror/view";
import type { InlineEditorAddon } from "./inline-editor";
import { markdownLanguage } from "./live-note-editor";

/**
 * 节点编辑框接 Latex Suite（#67）：在 $…$ 里打 alp 变 \alpha、fr 变 \frac{}{}，和在笔记里一样。
 *
 * 节点、标注、概要的编辑框是脑图自己建的 CodeMirror（inline-editor.ts），Obsidian 不会把别的插件登记的编辑器扩展挂上来。
 * 这里只接 Latex Suite 一个（不接全部：Vim、Outliner 这些会抢走回车提交、Tab 加子节点）：
 * - 它的扩展：插件公开的 editorExtensions（api.d.ts 里标了 public）。它改设置时原地改这个数组，每次建编辑框现取
 * - Obsidian 的 Markdown 语言：它用语法树认出行内代码，和在笔记里判断得一样（认公式用它自己的解析器，不靠这个）
 * - Obsidian 的 editorLivePreviewField：它的公式预览浮窗读这个字段（不带「没有也行」），编辑框里没有就每次更新都报错、浮窗出不来。
 *   编辑时节点显示的是原文（和源码模式一样），给 false：块公式 $$…$$ 也出预览
 * - Tab：它的片段还有没跳完的填写位置（tabstop）时交给它跳；其余时候照旧是脑图的 Tab（加子节点）。回车、Esc 不给它
 */

const PLUGIN_ID = "obsidian-latex-suite";

interface LatexSuitePlugin {
  editorExtensions?: Extension[];
  api?: { fields?: { tabstopsStateField?: StateField<unknown> } };
}

/** Latex Suite 装着并且启用了才返回（plugins.plugins 里只有已加载的插件） */
function latexSuite(app: App): LatexSuitePlugin | null {
  const plugins = (app as unknown as { plugins?: { plugins?: Record<string, LatexSuitePlugin | undefined> } }).plugins?.plugins;
  const ls = plugins?.[PLUGIN_ID];
  if (!ls || !Array.isArray(ls.editorExtensions) || ls.editorExtensions.length === 0) return null;
  return ls;
}

/** 还有没跳到的填写位置：Latex Suite 的 tabstopsStateField 里还有组（跳完最后一个、光标离开时它会清掉） */
function hasTabstops(view: EditorView, field: StateField<unknown> | undefined): boolean {
  if (!field) return false;
  const value = view.state.field(field, false) as { tabstopGroups?: unknown[] } | undefined;
  return (value?.tabstopGroups?.length ?? 0) > 0;
}

export function latexSuiteAddon(app: App): InlineEditorAddon | null {
  const ls = latexSuite(app);
  if (!ls) return null;
  const lang = markdownLanguage(app);
  const field = ls.api?.fields?.tabstopsStateField;
  return {
    extensions: [...(lang ? [lang] : []), editorLivePreviewField.init(() => false), ...(ls.editorExtensions ?? [])],
    takeKey: (view, ev) => {
      if (ev.key !== "Tab" || ev.metaKey || ev.ctrlKey || ev.altKey || ev.isComposing) return false;
      if (!hasTabstops(view, field)) return false;
      // 和它在笔记里一样跑它的 Tab 绑定（latex-suite 作用域）：跳到下一个 / 上一个填写位置。它没处理（比如已经在最后一个）就还给脑图
      return runScopeHandlers(view, ev, "latex-suite");
    },
  };
}
