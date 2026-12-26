import assert from "node:assert/strict";
import test from "node:test";
import {
  bindFocusScope,
  collectTableHotkeys,
  dispatchTableHotkey,
  mapInlineFormatToTable,
  type FocusScopeTarget,
  type TableEditorKeyLike,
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

test("mapInlineFormatToTable：只映射表格支持的四种格式", () => {
  assert.equal(mapInlineFormatToTable({ kind: "bold" }), "bold");
  assert.equal(mapInlineFormatToTable({ kind: "italic" }), "italic");
  assert.equal(mapInlineFormatToTable({ kind: "strike" }), "strike");
  assert.equal(mapInlineFormatToTable({ kind: "highlight" }), "highlight");
  assert.equal(mapInlineFormatToTable({ kind: "underline" }), null);
  assert.equal(mapInlineFormatToTable({ kind: "color", color: "#e03e3e" }), null);
  assert.equal(mapInlineFormatToTable({ kind: "bg", color: "#ffd43b" }), null);
  assert.equal(mapInlineFormatToTable({ kind: "clear" }), null);
});
