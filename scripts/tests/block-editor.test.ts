import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { parseHTML } from "linkedom";

const { buildSync } = createRequire(process.cwd() + "/package.json")("esbuild") as typeof import("esbuild");
const bundle = buildSync({
  entryPoints: ["src/block-editor.ts"],
  bundle: true,
  write: false,
  platform: "node",
  external: ["obsidian"],
});

function decorateEl(el: HTMLElement): HTMLElement {
  Object.assign(el, {
    addClass: (cls: string) => el.classList.add(cls),
    setText: (text: string) => {
      el.textContent = text;
    },
    createDiv: (opts?: { cls?: string }) => {
      const child = el.ownerDocument.createElement("div");
      if (opts?.cls) child.className = opts.cls;
      el.appendChild(child);
      return decorateEl(child);
    },
    empty: () => {
      el.innerHTML = "";
    },
  });
  return el;
}

function loadBlockEditor(html: string) {
  const { document } = parseHTML(html);
  const events: string[] = [];

  class Component {
    loaded = false;
    load() {
      this.loaded = true;
    }
    unload() {
      this.loaded = false;
    }
  }
  class Scope {}
  class Modal {
    app: unknown;
    scope: unknown;
    containerEl: HTMLElement;
    modalEl: HTMLElement;
    titleEl: HTMLElement;
    contentEl: HTMLElement;
    constructor(app: unknown) {
      this.app = app;
      this.containerEl = decorateEl(document.createElement("div"));
      this.containerEl.className = "modal-container";
      this.modalEl = decorateEl(document.createElement("div"));
      this.modalEl.className = "modal";
      this.titleEl = decorateEl(document.createElement("div"));
      this.titleEl.className = "modal-title";
      this.contentEl = decorateEl(document.createElement("div"));
      this.contentEl.className = "modal-content";
      this.modalEl.appendChild(this.titleEl);
      this.modalEl.appendChild(this.contentEl);
      this.containerEl.appendChild(this.modalEl);
      document.body.appendChild(this.containerEl);
    }
  }

  const mod: { exports: Record<string, unknown> } = { exports: {} };
  runInNewContext(bundle.outputFiles[0].text, {
    exports: mod.exports,
    module: mod,
    require: (id: string) => {
      if (id === "obsidian") return { App: class {}, Component, Modal, Scope };
      throw new Error(`unexpected require: ${id}`);
    },
  });
  const BlockEditorModal = mod.exports.BlockEditorModal as new (
    app: unknown,
    title: string,
    mount: (host: HTMLElement, component: Component) => () => void,
    onClosed: () => void,
  ) => {
    containerEl: HTMLElement;
    modalEl: HTMLElement;
    titleEl: HTMLElement;
    contentEl: HTMLElement;
    onOpen(): void;
    onClose(): void;
  };
  return { document, events, BlockEditorModal };
}

function setActiveWithBlurSpy(doc: Document, el: HTMLElement, events: string[]) {
  el.blur = () => {
    events.push(`blur:${el.tagName.toLowerCase()}`);
  };
  Object.defineProperty(doc, "activeElement", {
    configurable: true,
    get: () => el,
  });
}

test("BlockEditorModal.onOpen 设置 ignoreSwipe 且不覆盖原生 coversNativeChrome", () => {
  const { BlockEditorModal } = loadBlockEditor("<html><body></body></html>");
  const modal = new BlockEditorModal({}, "编辑脑图 · 测试", () => () => {}, () => {});
  modal.onOpen();
  assert.equal(modal.containerEl.dataset.ignoreSwipe, "true");
  assert.equal(modal.containerEl.dataset.coversNativeChrome, undefined);
  assert.equal(modal.modalEl.classList.contains("mm-block-editor"), true);
  assert.equal(modal.titleEl.textContent, "编辑脑图 · 测试");
});

for (const [label, html] of [
  ["input", "<html><body class='is-mobile'><input type='text'></body></html>"],
  ["textarea", "<html><body class='is-mobile'><textarea></textarea></body></html>"],
  ["contenteditable", "<html><body class='is-mobile'><div contenteditable='true'></div></body></html>"],
] as const) {
  test(`BlockEditorModal.onOpen 移动端在 mount 之前 blur 活跃的 ${label}`, () => {
    const { document, events, BlockEditorModal } = loadBlockEditor(html);
    const active = document.body.firstElementChild as HTMLElement;
    setActiveWithBlurSpy(document, active, events);
    const modal = new BlockEditorModal(
      {},
      "标题",
      () => {
        events.push("mount");
        return () => {};
      },
      () => {},
    );
    modal.onOpen();
    assert.deepEqual(events, [`blur:${active.tagName.toLowerCase()}`, "mount"]);
  });
}

test("BlockEditorModal.onOpen 非移动端不 blur 活跃输入框", () => {
  const { document, events, BlockEditorModal } = loadBlockEditor("<html><body><input type='text'></body></html>");
  const active = document.body.firstElementChild as HTMLElement;
  setActiveWithBlurSpy(document, active, events);
  const modal = new BlockEditorModal(
    {},
    "标题",
    () => {
      events.push("mount");
      return () => {};
    },
    () => {},
  );
  modal.onOpen();
  assert.deepEqual(events, ["mount"]);
});

test("BlockEditorModal.onOpen 移动端非可编辑焦点不调用 blur", () => {
  const { document, events, BlockEditorModal } = loadBlockEditor("<html><body class='is-mobile'><button type='button'>点我</button></body></html>");
  const active = document.body.firstElementChild as HTMLElement;
  setActiveWithBlurSpy(document, active, events);
  const modal = new BlockEditorModal(
    {},
    "标题",
    () => {
      events.push("mount");
      return () => {};
    },
    () => {},
  );
  modal.onOpen();
  assert.deepEqual(events, ["mount"]);
});

test("styles.css 大窗口编辑避让 Obsidian 1.16+ 桌面标题栏与移动端安全区且无双重 padding", () => {
  const css = readFileSync("styles.css", "utf8");

  const desktopRule = css.match(/\.modal\.mm-block-editor\s*\{([^}]*)\}/)?.[1] ?? "";
  assert.match(desktopRule, /--overlay-controls-top/);
  assert.match(desktopRule, /--overlay-top/);
  assert.match(desktopRule, /height:\s*calc\(100vh - 2 \* var\(--mm-be-y\)\)/);
  assert.match(desktopRule, /max-height:\s*calc\(100% - 2 \* var\(--mm-be-top\)\)/);
  assert.doesNotMatch(desktopRule, /max-height:\s*none/);

  const nestedTitleRule = css.match(/\.modal\.mm-block-editor > \.modal-header > \.modal-title\s*\{([^}]*)\}/)?.[1] ?? "";
  assert.match(nestedTitleRule, /padding:\s*0\s*;/);

  assert.match(css, /\.modal\.mm-block-editor > \.modal-header-button,\s*\.modal\.mm-block-editor > \.modal-close-button\s*\{/);
  assert.match(css, /\.is-mobile \.modal\.mm-block-editor > \.modal-header-button,\s*\.is-mobile \.modal\.mm-block-editor > \.modal-close-button\s*\{/);

  const mobileRule = css.match(/\.is-mobile \.modal\.mm-block-editor\s*\{([^}]*)\}/)?.[1] ?? "";
  assert.match(mobileRule, /width:\s*100%\s*;/);
  assert.match(mobileRule, /max-width:\s*100%\s*;/);
  assert.doesNotMatch(mobileRule, /100vw/);
  assert.match(mobileRule, /safe-area-inset-top/);
  assert.match(mobileRule, /safe-area-inset-left/);
  assert.match(mobileRule, /safe-area-inset-right/);

  const tabletRailRule = css.match(/\.is-tablet\.has-trailing-rail \.modal\.mm-block-editor\s*\{([^}]*)\}/)?.[1] ?? "";
  assert.match(tabletRailRule, /--mm-be-safe-right:\s*0px\s*;/);
});
