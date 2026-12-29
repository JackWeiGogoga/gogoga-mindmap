import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { MindMapCanvas } from "../../src/canvas";
import type { InlineFormat } from "../../src/format";
import { parseMarkdown } from "../../src/markdown";
import type { MindNode } from "../../src/model";
import { noteTable } from "../../src/node-table";
import { setCell } from "../../src/table/core/ops";
import type { Table } from "../../src/table/core/table";
import type { TableFormatKind } from "../../src/table-hotkeys";

function makeTableHarness(opts: {
  editable?: boolean;
  recite?: boolean;
  rebuilding?: boolean;
  fsOpen?: boolean;
  fsEditing?: boolean;
  edEditing?: boolean;
  fsDraft?: Table | null;
  edDraft?: Table | null;
  active?: "fs-root" | "fs-layer" | "node-table" | "note-table" | "outside";
  showTableFullscreenBtn?: () => boolean;
} = {}) {
  const doc = parseMarkdown("# 根\n\n## 水果 %%table%%\n\n| 名称 | 状态 |\n| --- | --- |\n| 苹果 | 进行中 |\n");
  const node = doc.root.children[0];
  const initialNote = node.note;
  const initialText = node.text;
  const baseTable = noteTable(node.note)!.table;
  const activeEl = {};
  const calls: string[] = [];
  const updates: Table[] = [];
  const fsFormatCalls: string[] = [];
  const nodeFormatCalls: string[] = [];
  const fsRunCalls: string[] = [];
  const classes = new Set<string>();
  const fsLayer = {};

  const makeEd = (name: "ed" | "fsTwin", isEditing: boolean, draftTable: Table | null, formatLog: string[]) => ({
    root: {
      contains: (el: unknown) => {
        if (name === "fsTwin") return opts.active === "fs-root" && el === activeEl;
        return opts.active === "node-table" && el === activeEl;
      },
      closest: (sel: string) => (name === "fsTwin" && sel === ".ggt-fs-layer" ? fsLayer : null),
      classList: {
        toggle: (cls: string, force?: boolean) => {
          const on = force === undefined ? !classes.has(cls) : force;
          if (on) classes.add(cls);
          else classes.delete(cls);
          return on;
        },
        contains: (cls: string) => classes.has(cls),
      },
      parentElement: null,
    },
    isEditing: () => isEditing,
    draft: () => draftTable,
    flush: () => calls.push(`flush:${name}`),
    update: (tb: Table) => {
      calls.push(`update:${name}`);
      updates.push(tb);
    },
    destroy: () => calls.push(`destroy:${name}`),
    isFullscreen: () => name === "ed" && !!opts.fsOpen,
    formatCommand: (kind: TableFormatKind) => {
      formatLog.push(`formatCommand:${kind}`);
      return true;
    },
    applyInlineFormat: (fmt: InlineFormat) => {
      formatLog.push(`applyInlineFormat:${fmt.kind}`);
      return true;
    },
    runCommand: (id: string) => {
      if (name === "fsTwin") fsRunCalls.push(id);
      return false;
    },
  });

  const ed = makeEd("ed", !!opts.edEditing, opts.edDraft ?? null, nodeFormatCalls);
  const fsTwin = opts.fsOpen || opts.fsEditing || opts.fsDraft || opts.active === "fs-root" || opts.active === "fs-layer"
    ? makeEd("fsTwin", !!opts.fsEditing, opts.fsDraft ?? null, fsFormatCalls)
    : null;
  const noteTableRoot = { contains: (el: unknown) => opts.active === "note-table" && el === activeEl };

  const tableEds = new Map<string, { ed: typeof ed; src: string; node: MindNode; releaseKeys?: () => void; fsTwin?: typeof fsTwin | null }>([
    [node.id, { ed, src: "", node, releaseKeys: () => calls.push("releaseKeys"), fsTwin }],
  ]);
  const noteTableEds = new Set<{ el: object; ed: { root: typeof noteTableRoot; isFullscreen(): boolean } }>([
    { el: noteTableRoot, ed: { root: noteTableRoot, isFullscreen: () => false } },
  ]);

  const canvas = Object.create(MindMapCanvas.prototype) as MindMapCanvas;
  Object.assign(canvas, {
    doc,
    focusRoot: null,
    primary: node,
    editing: null,
    selected: new Set<MindNode>([node]),
    liveFrame: null,
    search: null,
    present: null,
    mapReview: null,
    drag: null,
    widthHandleNode: null,
    peekCallout: null,
    editingCallout: null,
    linkNode: null,
    keepDom: new Set<string>(),
    popoverApply: null,
    noteFormat: null,
    calloutEditor: null,
    summaryEditing: null,
    els: new Map<string, object>([[node.id, {}]]),
    noteRo: null,
    rebuilding: !!opts.rebuilding,
    recite: !!opts.recite,
    tableEds,
    noteTableEds,
    closePopover: () => {},
    el: {
      ownerDocument: {
        activeElement: opts.active === "fs-layer" ? fsLayer : activeEl,
      },
    },
    opts: {
      editable: opts.editable ?? true,
      textColors: () => ["#e03e3e"],
      highlightColors: () => ["#ffd43b"],
      host: opts.showTableFullscreenBtn ? { showTableFullscreenBtn: opts.showTableFullscreenBtn } : undefined,
    },
    reflow: () => calls.push("reflow"),
    notify: () => calls.push("notify"),
    render: () => calls.push("render"),
  });

  return {
    canvas,
    node,
    initialNote,
    initialText,
    baseTable,
    ed,
    fsTwin,
    tableEds,
    calls,
    updates,
    fsFormatCalls,
    nodeFormatCalls,
    fsRunCalls,
    classes,
  };
}

test("onTableEdit 写回 node.note、更新 src 并调用 e.ed.update(next)，rebuild 中跳过 reflow", () => {
  const h = makeTableHarness();
  const next = setCell(h.baseTable, 1, 1, "已完成");
  (h.canvas as unknown as { onTableEdit: (n: MindNode, t: Table) => void }).onTableEdit(h.node, next);
  assert.match(h.node.note, /\| 苹果 \| 已完成 \|/);
  assert.equal(h.updates.length, 1);
  assert.equal(h.updates[0], next);
  assert.equal(h.tableEds.get(h.node.id)!.src.includes("已完成"), true);
  assert.deepEqual(h.calls, ["update:ed", "reflow", "notify"]);

  const hReb = makeTableHarness({ rebuilding: true });
  const next2 = setCell(hReb.baseTable, 1, 1, "归档");
  (hReb.canvas as unknown as { onTableEdit: (n: MindNode, t: Table) => void }).onTableEdit(hReb.node, next2);
  assert.deepEqual(hReb.calls, ["update:ed", "notify"]);
});

test("isBusy、syncPending、flush 覆盖全屏 twin 生命周期", () => {
  const hBusy = makeTableHarness({ fsEditing: true, edEditing: false });
  assert.equal(hBusy.canvas.isBusy(), true);

  const hIdle = makeTableHarness({ fsOpen: true, fsEditing: false, edEditing: false });
  assert.equal(hIdle.canvas.isBusy(), false);

  const fsDraft = setCell(makeTableHarness().baseTable, 1, 0, "香蕉");
  const edDraft = setCell(makeTableHarness().baseTable, 1, 0, "橙子");
  const hSync = makeTableHarness({ fsDraft, edDraft });
  assert.equal(hSync.canvas.syncPending(), true);
  assert.match(hSync.node.note, /\| 香蕉 \| 进行中 \|/);
  assert.deepEqual(hSync.calls, ["notify"]);

  const hFlush = makeTableHarness({ fsOpen: true });
  hFlush.canvas.flush();
  assert.deepEqual(hFlush.calls, ["flush:fsTwin", "flush:ed"]);
});

test("activeTableEditor 与 openSearch 在全屏 twin 及其外层焦点时正确路由与拦截", () => {
  const hRoot = makeTableHarness({ active: "fs-root" });
  hRoot.canvas.formatText({ kind: "underline" });
  hRoot.canvas.formatColor("color", 0);
  hRoot.canvas.formatText({ kind: "bold" });
  assert.deepEqual(hRoot.fsFormatCalls, ["applyInlineFormat:underline", "applyInlineFormat:color", "formatCommand:bold"]);
  assert.deepEqual(hRoot.nodeFormatCalls, []);
  assert.equal(hRoot.node.text, hRoot.initialText);

  // 全屏层刚打开、焦点还在 .ggt-fs-layer 上：按 ⌘F 不得穿透打开背后画布搜索栏
  const hLayer = makeTableHarness({ active: "fs-layer" });
  hLayer.canvas.openSearch();
  assert.deepEqual(hLayer.fsRunCalls, ["search-rows"]);
  assert.equal((hLayer.canvas as unknown as { search: unknown }).search, null);

  // 全屏下背诵态或只读态：拦截格式命令不改节点
  const hRo = makeTableHarness({ active: "fs-root", editable: false });
  hRo.canvas.formatText({ kind: "bold" });
  assert.deepEqual(hRo.fsFormatCalls, []);
  assert.equal(hRo.node.text, hRo.initialText);

  const hRecite = makeTableHarness({ active: "fs-root", recite: true });
  hRecite.canvas.formatText({ kind: "bold" });
  assert.deepEqual(hRecite.fsFormatCalls, []);
  assert.equal(hRecite.node.text, hRecite.initialText);

  // 全屏下 linkSelectedToNote 不误弹外层链接弹窗
  const hLink = makeTableHarness({ active: "fs-root" });
  void hLink.canvas.linkSelectedToNote();
  assert.deepEqual(hLink.fsFormatCalls, ["formatCommand:link"]);
  assert.equal(hLink.node.text, hLink.initialText);
});

test("pinnedIds、hasNoteTableFullscreen 与 dropTable 正确处理全屏节点表格", () => {
  const h = makeTableHarness({ fsOpen: true });
  // 去掉 primary 选中，确认仅凭全屏状态仍被 pinnedIds 保护
  Object.assign(h.canvas, { primary: null, selected: new Set<MindNode>() });
  const pinned = (h.canvas as unknown as { pinnedIds: () => Set<string> }).pinnedIds();
  assert.equal(pinned.has(h.node.id), true);
  assert.equal((h.canvas as unknown as { hasNoteTableFullscreen: () => boolean }).hasNoteTableFullscreen(), true);

  (h.canvas as unknown as { dropTable: (id: string) => void }).dropTable(h.node.id);
  assert.deepEqual(h.calls, ["flush:fsTwin", "flush:ed", "releaseKeys", "destroy:ed"]);

  const hReb = makeTableHarness({ fsOpen: true, rebuilding: true });
  (hReb.canvas as unknown as { dropTable: (id: string) => void }).dropTable(hReb.node.id);
  assert.deepEqual(hReb.calls, ["releaseKeys", "destroy:ed"]);
});

test("syncTableFullscreenBtn 默认显示，仅在回调返回 false 时添加 is-no-fs-btn", () => {
  const hDefault = makeTableHarness();
  (hDefault.canvas as unknown as { syncTableFullscreenBtn: (ed: typeof hDefault.ed) => void }).syncTableFullscreenBtn(hDefault.ed);
  assert.equal(hDefault.classes.has("is-no-fs-btn"), false);

  const hOff = makeTableHarness({ showTableFullscreenBtn: () => false });
  (hOff.canvas as unknown as { syncTableFullscreenBtn: (ed: typeof hOff.ed) => void }).syncTableFullscreenBtn(hOff.ed);
  assert.equal(hOff.classes.has("is-no-fs-btn"), true);

  const hOn = makeTableHarness({ showTableFullscreenBtn: () => true });
  hOn.classes.add("is-no-fs-btn");
  (hOn.canvas as unknown as { syncTableFullscreenBtn: (ed: typeof hOn.ed) => void }).syncTableFullscreenBtn(hOn.ed);
  assert.equal(hOn.classes.has("is-no-fs-btn"), false);
});

test("导出清理选择器包含 .ggt-fs-btn", () => {
  const src = readFileSync("src/export.ts", "utf8");
  const match = src.match(/clone\.querySelectorAll\("([^"]+\.ggt-corner[^"]+)"\)\.forEach/);
  assert.ok(match, "未找到导出清理选择器");
  assert.ok(match[1].split(",").map((s) => s.trim()).includes(".ggt-fs-btn"), "导出清理选择器缺少 .ggt-fs-btn");
});
