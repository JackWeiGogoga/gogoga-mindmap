import assert from "node:assert/strict";
import test from "node:test";
import { MindMapCanvas } from "../../src/canvas";
import type { InlineFormat } from "../../src/format";
import { parseMarkdown } from "../../src/markdown";
import type { MindNode } from "../../src/model";
import {
  bindFocusScope,
  collectTableHotkeys,
  dispatchTableHotkey,
  dispatchTableInlineFormat,
  mapInlineFormatToTable,
  type FocusScopeTarget,
  type TableEditorKeyLike,
  type TableFormatEditorLike,
  type TableFormatKind,
} from "../../src/table-hotkeys";

function makeTarget(initialActive: unknown = null) {
  const inside = new Set<unknown>();
  const listeners = new Map<string, Set<(ev: FocusEvent) => void>>();
  const doc = { activeElement: initialActive as Element | null };
  const target: FocusScopeTarget = {
    contains: (node) => inside.has(node),
    ownerDocument: doc,
    addEventListener: (type, fn) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener: (type, fn) => {
      listeners.get(type)?.delete(fn);
    },
  };
  const emit = (type: "focusin" | "focusout", relatedTarget: unknown = null) => {
    const ev = { relatedTarget } as unknown as FocusEvent;
    for (const fn of [...(listeners.get(type) ?? [])]) fn(ev);
  };
  return { target, inside, doc, emit, listeners };
}

test("collectTableHotkeys：缺省回退、跳过 undo/redo、包含表格自有键与搜索", () => {
  const list = collectTableHotkeys({});
  const keyOf = (b: { modifiers: string[]; key: string }) => `${[...b.modifiers].sort().join("+")}+${b.key.toLowerCase()}`;
  const ids = new Set(list.map(keyOf));
  for (const expected of ["Mod+b", "Mod+i", "Mod+k", "Mod+u", "Mod+Shift+x", "Mod+Shift+h", "Mod+f", "Mod+/", "Mod+l", "Mod+enter", "Mod+]", "Mod+["]) {
    assert.ok(ids.has(expected), `missing ${expected}`);
  }
  assert.equal(list.filter((b) => keyOf(b) === "Mod+k").length, 1);
  assert.equal(list.find((b) => keyOf(b) === "Mod+f")?.kind, "search");
});

test("collectTableHotkeys：保留用户改绑的格式与搜索命令并跳过 undo/redo", () => {
  const hotkeys: Record<string, { modifiers: string[]; key: string }[]> = {
    "editor:insert-link": [{ modifiers: ["Mod", "Alt"], key: "L" }],
    "editor:toggle-bold": [{ modifiers: ["Alt"], key: "B" }],
    "editor:open-search": [{ modifiers: ["Mod", "Shift"], key: "F" }],
    "editor:undo": [{ modifiers: ["Mod"], key: "Z" }],
    "editor:redo": [{ modifiers: ["Mod", "Shift"], key: "Z" }],
  };
  const list = collectTableHotkeys({
    hotkeyManager: {
      getHotkeys: (id) => hotkeys[id],
      getDefaultHotkeys: () => undefined,
    },
    commands: {
      commands: {
        "editor:insert-link": { id: "editor:insert-link", editorCallback: () => {} },
        "editor:toggle-bold": { id: "editor:toggle-bold", editorCheckCallback: () => true },
        "editor:undo": { id: "editor:undo", editorCallback: () => {} },
        "editor:redo": { id: "editor:redo", editorCallback: () => {} },
      },
    },
  });
  const byId = new Map(list.map((b) => [`${[...b.modifiers].sort().join("+")}+${b.key.toLowerCase()}`, b]));
  assert.equal(byId.get("Alt+Mod+l")?.format, "link");
  assert.equal(byId.get("Alt+b")?.format, "bold");
  assert.equal(byId.get("Mod+Shift+f")?.kind, "search");
  assert.equal(byId.get("Mod+k")?.kind, "format");
  assert.equal(byId.has("Mod+z"), false);
  assert.equal(byId.has("Mod+Shift+z"), false);
});

test("dispatchTableHotkey：优先 formatKey、改绑时回落 formatCommand、搜索调 search-rows", () => {
  const calls: string[] = [];
  const makeEditor = (formatKeyResult: boolean): TableEditorKeyLike => ({
    formatKey: () => {
      calls.push("formatKey");
      return formatKeyResult;
    },
    formatCommand: (kind: TableFormatKind) => {
      calls.push(`formatCommand:${kind}`);
      return true;
    },
    runCommand: (id: string) => {
      calls.push(`runCommand:${id}`);
      return true;
    },
  });
  const ev = {} as KeyboardEvent;

  // 非编辑态 Mod+K：formatKey 返回 true（吞掉且不调 formatCommand）
  assert.equal(dispatchTableHotkey({ modifiers: ["Mod"], key: "K", kind: "format", format: "link" }, makeEditor(true), ev), false);
  assert.deepEqual(calls, ["formatKey"]);

  // 用户改绑快捷键：formatKey 返回 false，回落到 formatCommand
  calls.length = 0;
  assert.equal(dispatchTableHotkey({ modifiers: ["Mod", "Alt"], key: "L", kind: "format", format: "link" }, makeEditor(false), ev), false);
  assert.deepEqual(calls, ["formatKey", "formatCommand:link"]);

  // 搜索命令：直接触发 search-rows
  calls.length = 0;
  assert.equal(dispatchTableHotkey({ modifiers: ["Mod"], key: "F", kind: "search" }, makeEditor(false), ev), false);
  assert.deepEqual(calls, ["runCommand:search-rows"]);
});

test("bindFocusScope：同表格内部切换不误弹、不重复 push/pop、销毁时可靠弹出", () => {
  const cellA = {};
  const cellB = {};
  const outside = {};
  const { target, inside, emit, listeners } = makeTarget();
  inside.add(cellA);
  inside.add(cellB);

  const ops: string[] = [];
  const dispose = bindFocusScope(
    target,
    () => ops.push("push"),
    () => ops.push("pop"),
  );

  emit("focusin");
  emit("focusin");
  assert.deepEqual(ops, ["push"]);

  // 焦点在同表格内部从 cellA 移到 cellB，不弹出也不重复压入
  emit("focusout", cellB);
  emit("focusin");
  assert.deepEqual(ops, ["push"]);

  // 焦点离开到表格外部，弹出一次
  emit("focusout", outside);
  emit("focusout", outside);
  assert.deepEqual(ops, ["push", "pop"]);

  // 再次进入后直接销毁：可靠弹出并移除监听
  emit("focusin");
  dispose();
  dispose();
  assert.deepEqual(ops, ["push", "pop", "push", "pop"]);
  assert.equal(listeners.get("focusin")?.size ?? 0, 0);
  assert.equal(listeners.get("focusout")?.size ?? 0, 0);
});

test("bindFocusScope：绑定时焦点已在内部则立即压入", () => {
  const cell = {};
  const { target, inside } = makeTarget(cell);
  inside.add(cell);
  const ops: string[] = [];
  const dispose = bindFocusScope(
    target,
    () => ops.push("push"),
    () => ops.push("pop"),
  );
  assert.deepEqual(ops, ["push"]);
  dispose();
  assert.deepEqual(ops, ["push", "pop"]);
});

function makeFormatEditor(opts: { commandResult?: boolean; inlineResult?: boolean } = {}) {
  const calls: ({ method: "formatCommand"; kind: TableFormatKind } | { method: "applyInlineFormat"; fmt: InlineFormat })[] = [];
  const ed: TableFormatEditorLike = {
    formatCommand: (kind) => {
      calls.push({ method: "formatCommand", kind });
      return opts.commandResult ?? true;
    },
    applyInlineFormat: (fmt) => {
      calls.push({ method: "applyInlineFormat", fmt });
      return opts.inlineResult ?? true;
    },
  };
  return { ed, calls };
}

function makeCanvasHarness(opts: {
  editable?: boolean;
  recite?: boolean;
  active?: "node-table" | "note-table" | "outside";
  commandResult?: boolean;
  inlineResult?: boolean;
  textColors?: string[];
  highlightColors?: string[];
  noteFormat?: (fmt: InlineFormat) => void;
  editing?: boolean;
  editorText?: string;
  editorSel?: { from: number; to: number };
}) {
  const doc = parseMarkdown("# 根\n\n## 节点标题\n");
  const node = doc.root.children[0];
  const initialText = node.text;
  const activeEl = {};
  const nodeTbl = makeFormatEditor({ commandResult: opts.commandResult, inlineResult: opts.inlineResult });
  const noteTbl = makeFormatEditor({ commandResult: opts.commandResult, inlineResult: opts.inlineResult });
  const nodeTableRoot = { contains: (el: unknown) => opts.active === "node-table" && el === activeEl };
  const noteTableRoot = { contains: (el: unknown) => opts.active === "note-table" && el === activeEl };
  const tableEds = new Map<string, { ed: TableFormatEditorLike & { root: { contains(el: unknown): boolean } }; src: string; node: MindNode }>([
    [node.id, { ed: Object.assign(nodeTbl.ed, { root: nodeTableRoot }), src: "", node }],
  ]);
  const noteTableEds = new Set<{ el: object; ed: TableFormatEditorLike & { root: { contains(el: unknown): boolean } } }>([
    { el: noteTableRoot, ed: Object.assign(noteTbl.ed, { root: noteTableRoot }) },
  ]);
  const events: string[] = [];
  const editorUpdates: { text: string; start: number; end: number }[] = [];
  const sel = opts.editorSel ?? { from: 0, to: (opts.editorText ?? "示例文字").length };
  const nodeEditor = opts.editing
    ? {
        text: opts.editorText ?? "示例文字",
        selection: sel,
        visibleSelection: sel,
        setText(text: string, start: number, end: number) {
          editorUpdates.push({ text, start, end });
          this.text = text;
        },
      }
    : null;
  const canvas = Object.create(MindMapCanvas.prototype) as MindMapCanvas;
  Object.assign(canvas, {
    doc,
    selected: new Set<MindNode>([node]),
    el: { ownerDocument: { activeElement: activeEl } },
    opts: {
      editable: opts.editable ?? true,
      textColors: () => opts.textColors ?? ["#e03e3e", "#2f80ed", "#27ae60"],
      highlightColors: () => opts.highlightColors ?? ["#ffd43b99", "🔴", "=="],
    },
    recite: opts.recite ?? false,
    tableEds,
    noteTableEds,
    noteFormat: opts.noteFormat ?? null,
    editing: opts.editing ? node : null,
    nodeEditor,
    calloutEditor: null,
    summaryEditing: null,
    render: () => events.push("render"),
    notify: () => events.push("notify"),
  });
  return { canvas, node, initialText, nodeTbl, noteTbl, events, editorUpdates };
}

test("mapInlineFormatToTable：只映射表格 formatCommand 支持的四种无色格式", () => {
  assert.equal(mapInlineFormatToTable({ kind: "bold" }), "bold");
  assert.equal(mapInlineFormatToTable({ kind: "italic" }), "italic");
  assert.equal(mapInlineFormatToTable({ kind: "strike" }), "strike");
  assert.equal(mapInlineFormatToTable({ kind: "highlight" }), "highlight");
  assert.equal(mapInlineFormatToTable({ kind: "highlight", color: "red" }), null);
  assert.equal(mapInlineFormatToTable({ kind: "highlight", color: "blue" }), null);
  assert.equal(mapInlineFormatToTable({ kind: "underline" }), null);
  assert.equal(mapInlineFormatToTable({ kind: "color", color: "#e03e3e" }), null);
  assert.equal(mapInlineFormatToTable({ kind: "bg", color: "#ffd43b" }), null);
  assert.equal(mapInlineFormatToTable({ kind: "clear" }), null);
  assert.equal(mapInlineFormatToTable({ kind: "nocolor" }), null);
  assert.equal(mapInlineFormatToTable({ kind: "nobg" }), null);
});

test("dispatchTableInlineFormat：按格式分流到 formatCommand / applyInlineFormat，只读全部拦截", () => {
  const commandCases: [InlineFormat, TableFormatKind][] = [
    [{ kind: "bold" }, "bold"],
    [{ kind: "italic" }, "italic"],
    [{ kind: "strike" }, "strike"],
    [{ kind: "highlight" }, "highlight"],
  ];
  for (const [fmt, kind] of commandCases) {
    const ok = makeFormatEditor({ commandResult: true });
    assert.equal(dispatchTableInlineFormat({ ed: ok.ed, readonly: false }, fmt), true);
    assert.deepEqual(ok.calls, [{ method: "formatCommand", kind }]);

    const fail = makeFormatEditor({ commandResult: false });
    assert.equal(dispatchTableInlineFormat({ ed: fail.ed, readonly: false }, fmt), false);
    assert.deepEqual(fail.calls, [{ method: "formatCommand", kind }]);
  }

  const inlineCases: InlineFormat[] = [
    { kind: "color", color: "#e03e3e" },
    { kind: "bg", color: "#ffd43b99" },
    { kind: "highlight", color: "red" },
    { kind: "underline" },
    { kind: "clear" },
    { kind: "nocolor" },
    { kind: "nobg" },
  ];
  for (const fmt of inlineCases) {
    const ok = makeFormatEditor({ inlineResult: true });
    assert.equal(dispatchTableInlineFormat({ ed: ok.ed, readonly: false }, fmt), true);
    assert.deepEqual(ok.calls, [{ method: "applyInlineFormat", fmt }]);

    const fail = makeFormatEditor({ inlineResult: false });
    assert.equal(dispatchTableInlineFormat({ ed: fail.ed, readonly: false }, fmt), false);
    assert.deepEqual(fail.calls, [{ method: "applyInlineFormat", fmt }]);
  }

  for (const fmt of [...commandCases.map(([f]) => f), ...inlineCases]) {
    const ro = makeFormatEditor();
    assert.equal(dispatchTableInlineFormat({ ed: ro.ed, readonly: true }, fmt), false);
    assert.deepEqual(ro.calls, []);
  }
});

test("canvas.formatText / formatColor：节点表格聚焦时完整分流且不穿透外层节点或备注", () => {
  const noteCalls: InlineFormat[] = [];
  const h = makeCanvasHarness({
    active: "node-table",
    noteFormat: (fmt) => noteCalls.push(fmt),
  });

  h.canvas.formatColor("color", 0);
  h.canvas.formatColor("color", 1);
  h.canvas.formatColor("color", 2);
  h.canvas.formatColor("bg", 0);
  h.canvas.formatColor("bg", 1);
  h.canvas.formatColor("bg", 2);
  h.canvas.formatText({ kind: "underline" });
  h.canvas.formatText({ kind: "clear" });
  h.canvas.formatText({ kind: "nocolor" });
  h.canvas.formatText({ kind: "nobg" });
  h.canvas.formatText({ kind: "bold" });
  h.canvas.formatText({ kind: "italic" });
  h.canvas.formatText({ kind: "strike" });
  h.canvas.formatText({ kind: "highlight" });

  assert.deepEqual(h.nodeTbl.calls, [
    { method: "applyInlineFormat", fmt: { kind: "color", color: "#e03e3e" } },
    { method: "applyInlineFormat", fmt: { kind: "color", color: "#2f80ed" } },
    { method: "applyInlineFormat", fmt: { kind: "color", color: "#27ae60" } },
    { method: "applyInlineFormat", fmt: { kind: "bg", color: "#ffd43b99" } },
    { method: "applyInlineFormat", fmt: { kind: "highlight", color: "red" } },
    { method: "formatCommand", kind: "highlight" },
    { method: "applyInlineFormat", fmt: { kind: "underline" } },
    { method: "applyInlineFormat", fmt: { kind: "clear" } },
    { method: "applyInlineFormat", fmt: { kind: "nocolor" } },
    { method: "applyInlineFormat", fmt: { kind: "nobg" } },
    { method: "formatCommand", kind: "bold" },
    { method: "formatCommand", kind: "italic" },
    { method: "formatCommand", kind: "strike" },
    { method: "formatCommand", kind: "highlight" },
  ]);
  assert.deepEqual(noteCalls, []);
  assert.equal(h.node.text, h.initialText);
  assert.deepEqual(h.events, []);

  // applyInlineFormat 返回 false（非编辑态 / 空选区）时不穿透外层节点、备注或重绘
  const emptyNoteCalls: InlineFormat[] = [];
  const emptySel = makeCanvasHarness({
    active: "node-table",
    inlineResult: false,
    noteFormat: (fmt) => emptyNoteCalls.push(fmt),
  });
  emptySel.canvas.formatColor("color", 0);
  emptySel.canvas.formatColor("bg", 1);
  emptySel.canvas.formatText({ kind: "underline" });
  emptySel.canvas.formatText({ kind: "clear" });
  assert.equal(emptySel.nodeTbl.calls.length, 4);
  assert.equal(emptySel.nodeTbl.calls.every((c) => c.method === "applyInlineFormat"), true);
  assert.deepEqual(emptyNoteCalls, []);
  assert.equal(emptySel.node.text, emptySel.initialText);
  assert.deepEqual(emptySel.events, []);
});

test("canvas.formatText：只读节点表格、背诵态、不可编辑画布、只读备注表格均拦截不穿透", () => {
  const cases = [
    makeCanvasHarness({ active: "node-table", recite: true }),
    makeCanvasHarness({ active: "node-table", editable: false }),
    makeCanvasHarness({ active: "note-table" }),
  ];
  for (const h of cases) {
    h.canvas.formatColor("color", 0);
    h.canvas.formatColor("bg", 1);
    h.canvas.formatText({ kind: "bold" });
    h.canvas.formatText({ kind: "underline" });
    h.canvas.formatText({ kind: "clear" });
    assert.deepEqual(h.nodeTbl.calls, []);
    assert.deepEqual(h.noteTbl.calls, []);
    assert.equal(h.node.text, h.initialText);
    assert.deepEqual(h.events, []);
  }
});

test("canvas.formatText：焦点不在表格内时保持备注、编辑框和普通节点原路径", () => {
  const noteCalls: InlineFormat[] = [];
  const noteH = makeCanvasHarness({ active: "outside", noteFormat: (fmt) => noteCalls.push(fmt) });
  noteH.canvas.formatText({ kind: "color", color: "#e03e3e" });
  assert.deepEqual(noteCalls, [{ kind: "color", color: "#e03e3e" }]);
  assert.deepEqual(noteH.nodeTbl.calls, []);
  assert.equal(noteH.node.text, noteH.initialText);
  assert.deepEqual(noteH.events, []);

  const editH = makeCanvasHarness({ active: "outside", editing: true, editorText: "示例文字", editorSel: { from: 0, to: 2 } });
  editH.canvas.formatText({ kind: "underline" });
  assert.deepEqual(editH.editorUpdates, [{ text: "<u>示例</u>文字", start: 3, end: 5 }]);
  assert.deepEqual(editH.nodeTbl.calls, []);
  assert.equal(editH.node.text, editH.initialText);

  const nodeH = makeCanvasHarness({ active: "outside" });
  nodeH.canvas.formatText({ kind: "color", color: "#e03e3e" });
  assert.equal(nodeH.node.text, '<span style="color:#e03e3e">节点标题</span>');
  assert.deepEqual(nodeH.events, ["render", "notify"]);
  assert.deepEqual(nodeH.nodeTbl.calls, []);
});
