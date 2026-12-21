import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import type { App, Plugin } from "obsidian";
import type { Diag } from "../../src/diag";

// obsidian 只有类型声明。单独打包宿主层，替换运行时需要的两个类。
class TFile {
  path = "test.md";
}
const { buildSync } = createRequire(process.cwd() + "/package.json")("esbuild") as typeof import("esbuild");
const bundle = buildSync({ entryPoints: ["src/diag-host.ts"], bundle: true, write: false, platform: "node", external: ["obsidian"] });
const { watchMarkdown } = runInNewContext(bundle.outputFiles[0].text + "\nmodule.exports", {
  module: {}, require: () => ({ TFile, Modal: class {} }),
}) as typeof import("../../src/diag-host");

async function originAfterSave(editor: string, disk: string) {
  const file = new TFile();
  let text = "before";
  let origin: string | undefined;
  const listeners: Array<(f: TFile) => void> = [];
  const leaves = [
    { view: { file: { path: "other.md" }, editor: { getValue: () => "" } } },
    { view: { file, editor: { getValue: () => "before" } } },
    { view: { file, editor: { getValue: () => editor } } },
  ];
  // 已有 MarkdownView 先注册，读盘后先把新内容载入编辑器。
  listeners.push(() => { void Promise.resolve(text).then((value) => { editor = value; }); });
  const app = {
    plugins: { plugins: {} },
    workspace: { on() {}, getLeavesOfType: () => leaves, onLayoutReady: (fn: () => void) => fn() },
    metadataCache: { on() {}, getCache: () => ({ frontmatter: { mindmap: true } }) },
    vault: {
      getAbstractFileByPath: () => file,
      read: async () => text,
      on(name: string, fn: (f: TFile) => void) { if (name === "modify") listeners.push(fn); },
    },
  };
  const diag = {
    on: true, detailed: () => false, events: () => [],
    change: (_path: string, before: string, after: string, source: string) => {
      assert.equal(before, "before");
      assert.equal(after, disk);
      origin = source;
    },
  };
  watchMarkdown(app as unknown as App, { registerEvent() {} } as unknown as Plugin, diag as unknown as Diag, () => true);
  await Promise.resolve();
  text = disk;
  for (const fn of listeners) fn(file);
  await Promise.resolve();
  return origin;
}

test("重载后同一笔记任一编辑器保存（包括主动清空）仍是 editor", async () => {
  assert.equal(await originAfterSave("edited", "edited"), "editor");
  assert.equal(await originAfterSave("", ""), "editor");
});

test("重载后 MarkdownView 抢先载入外部清空或改写，仍是 external", async () => {
  assert.equal(await originAfterSave("before", ""), "external");
  assert.equal(await originAfterSave("before", "new"), "external");
});
