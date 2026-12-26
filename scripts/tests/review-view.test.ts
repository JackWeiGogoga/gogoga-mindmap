import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { parseHTML } from "linkedom";
import { DEFAULT_REVIEW_PREFS, makeScheduler } from "../../src/review/core/schedule";
import { emptyDeck } from "../../src/review/core/store";

// 同 diag-host.test，单独打包宿主层。使用真实 Session，只替换 Obsidian 和浏览器时钟。
const { buildSync } = createRequire(process.cwd() + "/package.json")("esbuild") as typeof import("esbuild");
const bundle = buildSync({ entryPoints: ["src/review/view.ts"], bundle: true, write: false, platform: "node", external: ["obsidian"] });

class Component {
  callbacks: (() => void)[] = [];
  unloaded = false;
  register(fn: () => void) { this.callbacks.push(fn); }
  unload() {
    this.unloaded = true;
    for (const fn of this.callbacks) fn();
  }
}

interface Study {
  contentEl: HTMLElement;
  startStudy(scope: object): Promise<void>;
  reveal(): void;
  grade(g: number): Promise<void>;
  setAside(how: string): Promise<void>;
  undo(): Promise<void>;
  show(screen: object): Promise<void>;
  onClose(): Promise<void>;
}

function setup() {
  const { document } = parseHTML("<html><body></body></html>");
  type Options = { cls?: string; text?: string };
  function element(tag: string, opts?: Options, parent?: HTMLElement): HTMLElement {
    const el = document.createElement(tag);
    el.className = opts?.cls ?? "";
    el.textContent = opts?.text ?? "";
    parent?.append(el);
    return Object.assign(el, {
      createEl: (name: string, o?: Options) => element(name, o, el),
      createDiv: (o?: Options) => element("div", o, el),
      createSpan: (o?: Options) => element("span", o, el),
      setText: (text: string) => { el.textContent = text; },
      appendText: (text: string) => el.append(text),
      empty: () => el.replaceChildren(),
    });
  }
  const children = new Set<Component>();
  class ItemView {
    app = {};
    leaf = {};
    contentEl = element("div");
    addChild(c: Component) { children.add(c); return c; }
    removeChild(c: Component) { assert.ok(children.delete(c)); c.unload(); }
  }
  const intervals = new Set<number>();
  let next = 0;
  const window = {
    setInterval() {
      assert.equal(intervals.size, 0);
      intervals.add(++next);
      return next;
    },
    clearInterval: (id: number) => intervals.delete(id),
    clearTimeout() {}, requestAnimationFrame() { return 1; }, cancelAnimationFrame() {},
  };
  const pending = { render: null as Promise<void> | null, save: null as Promise<void> | null };
  const calls: string[] = [];
  const MarkdownRenderer = {
    async render(_: unknown, text: string, el: HTMLElement, path: string, c: Component) {
      assert.ok(children.has(c) && !c.unloaded);
      assert.equal(path, "test.md");
      calls.push(text);
      const wait = pending.render;
      pending.render = null;
      if (wait) await wait;
      el.textContent = text;
    },
  };
  const { ReviewView } = runInNewContext(bundle.outputFiles[0].text + "\nmodule.exports", {
    module: {}, window, createDiv: (o?: Options) => element("div", o),
    require: () => ({ ItemView, Component, MarkdownRenderer, Notice: class {}, Scope: class { register() {} }, Platform: {}, setTooltip() {} }),
  }) as { ReviewView: new (leaf: object, host: object) => Study };
  const file = { path: "test.md" };
  const scope = { files: [file], title: "test" };
  const settings = { reviewTimer: true, reviewCrumb: false };
  const cards = Array.from({ length: 5 }, (_, order) => ({ deckId: "a", id: String(order), order }));
  const decks = [{ deckId: "a", cards, data: emptyDeck(file.path) }];
  const service = {
    ensureIds() {}, changed() {}, deckFiles: () => [], counts: () => ({ new: 5, learn: 0, review: 0 }),
    prefs: () => DEFAULT_REVIEW_PREFS, scheduler: () => makeScheduler(DEFAULT_REVIEW_PREFS),
    scopeDecks: () => ({ decks, byKey: new Map(cards.map(({ id }) => ["a|" + id,
      { file, card: { kind: "cloze", node: { text: "题" + id, note: "备注" + id } } }])) }),
    store: { save: () => pending.save },
  };
  const view = new ReviewView({}, { service, settings: () => settings });
  function active(n: number, components = n) {
    assert.equal(intervals.size, n);
    assert.equal(children.size, components);
  }
  return { view, scope, settings, pending, active, calls, child: () => [...children][0] };
}

test("连续评分、撤销、搁置、暂停、完成与退出都释放上一张卡的资源", async () => {
  const { view, scope, settings, active, child } = setup();
  await view.startStudy(scope);
  for (let i = 0; i < 3; i++) {
    active(1);
    const front = child();
    view.reveal();
    assert.ok(front.unloaded);
    const back = child();
    await view.grade(4);
    assert.ok(back.unloaded);
  }
  active(1);
  await view.undo();
  active(1);
  await view.setAside("bury");
  active(1);
  await view.setAside("suspend");
  active(1);
  view.reveal();
  await view.grade(4);
  active(0);
  assert.ok(view.contentEl.querySelector(".ggmm-rv-done"));
  await view.undo();
  active(1);
  settings.reviewTimer = false;
  await view.undo();
  active(0, 1);
  settings.reviewTimer = true;
  await view.undo();
  active(1);
  const last = child();
  await view.show({ kind: "overview", scope });
  assert.ok(last.unloaded);
  active(0);
  await view.show({ kind: "home" });
  active(0);
});

test("翻面未完成就撤销或关闭，旧渲染不能继续绘制备注或替换卡片", async () => {
  const { view, scope, pending, active, calls, child } = setup();
  await view.startStudy(scope);
  await view.setAside("bury");
  for (const close of [false, true]) {
    let release!: () => void;
    pending.render = new Promise<void>((resolve) => { release = resolve; });
    const card = view.contentEl.querySelector(".ggmm-rv-card")!;
    const body = card.firstChild;
    view.reveal();
    const previous = child();
    if (close) await view.onClose();
    else await view.undo();
    assert.ok(previous.unloaded);
    release();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(card.firstChild, body);
    assert.equal(view.contentEl.querySelector(".ggmm-rv-card")?.textContent, "题0");
    assert.ok(!calls.some((text) => text.startsWith("备注")));
    active(close ? 0 : 1);
  }
});

test("评分写盘中关页，写完不能重建计时器", async () => {
  const { view, scope, pending, active } = setup();
  await view.startStudy(scope);
  view.reveal();
  let release!: () => void;
  pending.save = new Promise<void>((resolve) => { release = resolve; });
  const saving = view.grade(4);
  active(0);
  await view.onClose();
  release();
  await saving;
  active(0);
});

test("正面还没渲染完就翻面，迟到的正面不能覆盖答案", async () => {
  const { view, scope, pending, active, child } = setup();
  let release!: () => void;
  pending.render = new Promise<void>((resolve) => { release = resolve; });
  const starting = view.startStudy(scope);
  await new Promise((resolve) => setImmediate(resolve));
  const front = child();
  view.reveal();
  assert.ok(front.unloaded);
  await new Promise((resolve) => setImmediate(resolve));
  release();
  await starting;
  assert.equal(view.contentEl.querySelector(".ggmm-rv-extra")?.textContent, "备注0");
  active(1);
  await view.onClose();
  active(0);
});
