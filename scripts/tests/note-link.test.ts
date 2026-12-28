import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseHTML } from "linkedom";
import { bindNoteBodyInteractions, runOpenLinkIfNonEmpty } from "../../src/note-link";

function createBody(html: string) {
  const { document } = parseHTML(`<html><body><div id="outer"><div id="body">${html}</div></div></body></html>`);
  const outer = document.getElementById("outer")!;
  const body = document.getElementById("body")!;
  const EventCtor = (document.defaultView as { Event?: typeof Event } | null)?.Event ?? Event;
  const opened: string[] = [];
  const lightboxes: HTMLImageElement[] = [];
  const hovered: string[] = [];
  const bubbled: { type: string; defaultPrevented: boolean }[] = [];

  outer.addEventListener("click", (ev) => {
    bubbled.push({ type: "click", defaultPrevented: ev.defaultPrevented });
  });
  bindNoteBodyInteractions(body, {
    openLink: (href) => opened.push(href),
    openLightbox: (img) => lightboxes.push(img),
    hoverLink: (_ev, href) => hovered.push(href),
  });

  const dispatch = (el: Element, type: "click" | "mouseover") => {
    const ev = new EventCtor(type, { bubbles: true, cancelable: true });
    el.dispatchEvent(ev);
    return ev;
  };

  return { body, opened, lightboxes, hovered, bubbled, dispatch };
}

test("bindNoteBodyInteractions：空/空白 href 与无 href 内部链接放行且不落入图片灯箱", () => {
  const cases = [
    { name: "无 href/data-href（含子 span）", html: `<a class="internal-link"><span>Task backlink</span></a>`, sel: "span" },
    { name: "空 href 属性", html: `<a class="internal-link" href="">Empty</a>`, sel: "a" },
    { name: "空白 href 属性", html: `<a class="internal-link" href="   \t">Blank</a>`, sel: "a" },
    { name: "空白 data-href 属性", html: `<a class="internal-link" data-href="  " href="Target">Blank data-href</a>`, sel: "a" },
    { name: "无 href 内部链接包裹图片", html: `<a class="internal-link"><img src="a.png"></a>`, sel: "img" },
  ];

  for (const c of cases) {
    const ctx = createBody(c.html);
    const target = ctx.body.querySelector(c.sel)!;
    const ev = ctx.dispatch(target, "click");
    assert.equal(ev.defaultPrevented, false, `${c.name}: should not preventDefault`);
    assert.deepEqual(ctx.opened, [], `${c.name}: should not call openLink`);
    assert.deepEqual(ctx.lightboxes, [], `${c.name}: should not fall through to lightbox`);
    assert.deepEqual(ctx.bubbled, [{ type: "click", defaultPrevented: false }], `${c.name}: should bubble to outer`);
  }
});

test("bindNoteBodyInteractions：合法双链与锚点照常拦截，独立图片仍进灯箱", () => {
  {
    const ctx = createBody(`<a class="internal-link" data-href="  TargetNote  ">Link</a>`);
    const ev = ctx.dispatch(ctx.body.querySelector("a")!, "click");
    assert.equal(ev.defaultPrevented, true);
    assert.deepEqual(ctx.opened, ["TargetNote"]);
    assert.deepEqual(ctx.bubbled, []);
  }
  {
    const ctx = createBody(`<a class="internal-link" href="#Section">Anchor</a>`);
    const ev = ctx.dispatch(ctx.body.querySelector("a")!, "click");
    assert.equal(ev.defaultPrevented, true);
    assert.deepEqual(ctx.opened, ["#Section"]);
    assert.deepEqual(ctx.bubbled, []);
  }
  {
    const ctx = createBody(`<img src="b.png">`);
    const img = ctx.body.querySelector("img")!;
    const ev = ctx.dispatch(img, "click");
    assert.equal(ev.defaultPrevented, true);
    assert.deepEqual(ctx.lightboxes, [img]);
    assert.deepEqual(ctx.opened, []);
    assert.deepEqual(ctx.bubbled, []);
  }
});

test("bindNoteBodyInteractions：mouseover 对空/空白 href 不触发 hoverLink，合法链接传去空白值", () => {
  const emptyCases = [
    `<a class="internal-link"><span>None</span></a>`,
    `<a class="internal-link" href="">Empty</a>`,
    `<a class="internal-link" href="   ">Blank</a>`,
    `<a class="internal-link" data-href="  ">BlankData</a>`,
  ];
  for (const html of emptyCases) {
    const ctx = createBody(html);
    ctx.dispatch(ctx.body.querySelector("a")!, "mouseover");
    assert.deepEqual(ctx.hovered, [], html);
  }
  {
    const ctx = createBody(`<a class="internal-link" data-href="  NoteA  ">A</a>`);
    ctx.dispatch(ctx.body.querySelector("a")!, "mouseover");
    assert.deepEqual(ctx.hovered, ["NoteA"]);
  }
  {
    const ctx = createBody(`<a class="internal-link" href="#Sec">S</a>`);
    ctx.dispatch(ctx.body.querySelector("a")!, "mouseover");
    assert.deepEqual(ctx.hovered, ["#Sec"]);
  }
});

test("runOpenLinkIfNonEmpty：空/空白跳过，非空传去空白目标", () => {
  const skipped: string[] = [];
  for (const empty of ["", "   ", "\t\n"]) {
    assert.equal(runOpenLinkIfNonEmpty(empty, (t) => skipped.push(t)), false);
  }
  assert.deepEqual(skipped, []);
  const seen: string[] = [];
  for (const [input, expected] of [
    ["NoteA", "NoteA"],
    ["  #heading  ", "#heading"],
    ["https://example.com", "https://example.com"],
  ] as const) {
    assert.equal(runOpenLinkIfNonEmpty(input, (t) => seen.push(t)), true);
    assert.equal(seen[seen.length - 1], expected);
  }
});

test("源码接线：canvas.ts wireNoteBody 与 main.ts openLink 均已接入空 href 保护", () => {
  const canvasSrc = readFileSync("src/canvas.ts", "utf8");
  const mainSrc = readFileSync("src/main.ts", "utf8");
  assert.match(canvasSrc, /private wireNoteBody\(body: HTMLElement\): void \{\s*bindNoteBodyInteractions\(body,/);
  assert.match(mainSrc, /openLink:\s*\(href,\s*internal,\s*ev\)\s*=>\s*\{\s*runOpenLinkIfNonEmpty\(href,/);
});
