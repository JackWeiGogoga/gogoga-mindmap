import assert from "node:assert/strict";
import test from "node:test";
import { tagScraps } from "../../src/format";
import { balancedSlice, formatSpans, mergePaste } from "../../src/live-preview";
import { TOKEN_RE } from "../../src/tokens";

const R = '<span style="color:#e03e3e">';
const B = '<span style="color:#1971c2">';
const Y = '<mark style="background:#ffd43b">';
const G = '<mark style="background:#8ce99a">';

/** 去掉藏起来的标记，编辑框里看得见的文字 */
function visible(text: string): string {
  return looks(text).map((x) => x.ch).join("");
}
/** 每个看得见的字和它的样子（颜色、底色由最里层决定） */
function looks(text: string): { ch: string; look: string; i: number }[] {
  const spans = formatSpans(text);
  const hidden = new Uint8Array(text.length);
  for (const s of spans) {
    hidden.fill(1, s.from, s.innerFrom);
    hidden.fill(1, s.innerTo, s.to);
  }
  const out: { ch: string; look: string; i: number }[] = [];
  for (let i = 0; i < text.length; i++) {
    if (hidden[i]) continue;
    const on = spans.filter((s) => s.innerFrom <= i && i < s.innerTo);
    const color = on.filter((s) => s.kind === "color").pop()?.color ?? "";
    const bg = on.filter((s) => s.kind === "bg").pop()?.color ?? "";
    const rest = [...new Set(on.filter((s) => s.kind !== "color" && s.kind !== "bg").map((s) => s.kind))].sort().join("+");
    out.push({ ch: text[i], look: `${color}|${bg}|${rest}`, i });
  }
  return out;
}
function paste(text: string, at: number, insert: string): string {
  const m = mergePaste(text, at, insert);
  if (!m) return text.slice(0, at) + insert + text.slice(at);
  const next = text.slice(0, m.from) + m.insert + text.slice(m.to);
  assert.ok(m.caret >= 0 && m.caret <= next.length);
  return next;
}
const into = (text: string, insert: string) => paste(text.replace("^", ""), text.indexOf("^"), insert);

test("红字粘进红字：只剩一层，不露标签（群友反馈）", () => {
  assert.equal(into(`${R}前^后</span>`, `${R}★★★</span>`), `${R}前★★★后</span>`);
  assert.equal(into(`${R}^前</span>`, `${R}★</span>`), `${R}★前</span>`);
  assert.equal(into(`${R}前^</span>`, `${R}★</span>`), `${R}前★</span>`);
  // 颜色大小写不同也算一样
  assert.equal(into(`${R}前^后</span>`, `<span style="color:#E03E3E">★</span>`), `${R}前★后</span>`);
  // 粘进来的前后还有普通文字
  assert.equal(into(`${R}前^后</span>`, `甲${R}★</span>乙`), `${R}前甲★乙后</span>`);
});

test("粘到普通文字里、或里面没有同类格式：照原样", () => {
  for (const [t, p] of [["前^后", `${R}★</span>`], [`${R}前^后</span>`, "★"], [`${Y}前^后</mark>`, `${R}★</span>`], [`${R}前^后</span>`, "**粗**"], ["`前^后`", `${R}★</span>`], [`\`${R}前^后</span>\``, `${R}★</span>`]]) {
    assert.equal(mergePaste(t.replace("^", ""), t.indexOf("^"), p), null, t);
  }
});

test("颜色不一样：外层在粘贴处断开，各是各的颜色，不留空标签", () => {
  assert.equal(into(`${R}前^后</span>`, `${B}★</span>`), `${R}前</span>${B}★</span>${R}后</span>`);
  assert.equal(into(`${R}^后</span>`, `${B}★</span>`), `${B}★</span>${R}后</span>`);
  assert.equal(into(`${R}前^</span>`, `${B}★</span>`), `${R}前</span>${B}★</span>`);
  assert.equal(into(`${Y}前^后</mark>`, `${G}★</mark>`), `${Y}前</mark>${G}★</mark>${Y}后</mark>`);
  assert.equal(into(`${R}前^后</span>`, `甲${B}★</span>${B}☆</span>乙${R}红</span>`), `${R}前甲</span>${B}★</span>${B}☆</span>${R}乙红后</span>`);
  // 拆开后光标在粘进来的字后面，不在重新接上的标签里
  const m = mergePaste(`${R}前后</span>`, R.length + 1, `${B}★</span>`)!;
  assert.equal(m.insert.slice(0, m.caret - m.from), `</span>${B}★</span>`);
});

test("外层里头还有别的格式：不拆，套着也认得", () => {
  const t = into(`${R}**前^后**</span>`, `${B}★</span>`);
  assert.equal(t, `${R}**前${B}★</span>后**</span>`);
  assert.equal(visible(t), "前★后");
  assert.deepEqual(looks(t).map((x) => x.look), ["#e03e3e||strong", "#1971c2||strong", "#e03e3e||strong"]);
});

test("粗体、斜体、高亮、删除线、下划线粘进同类里：保持原来的格式，不断开、不露 🔴", () => {
  for (const [o, c] of [["**", "**"], ["*", "*"], ["==", "=="], ["~~", "~~"], ["<u>", "</u>"], ["<mark>", "</mark>"]]) {
    assert.equal(into(`${o}前^后${c}`, `${o}★${c}`), `${o}前★后${c}`, o);
  }
  assert.equal(into("==前^后==", "==🔴★=="), "==前★后==");
  assert.equal(into("**前^后**", "__★__"), "**前★后**");
  // 一起带着别的格式：只去掉重复的那层
  assert.equal(into("**前^后**", `**${R}★</span>**`), `**前${R}★</span>后**`);
  assert.equal(into(`${R}前^后</span>`, `${R}**★**</span>`), `${R}前**★**后</span>`);
});

test("已经套了几层的旧笔记：标签都藏好，里层用里层的颜色", () => {
  for (const [t, v, l] of [
    [`${R}前${R}★</span>后</span>`, "前★后", "rrr"],
    [`${R}前${B}★</span>后</span>尾`, "前★后尾", "rbr-"],
    [`${R}a${B}b${R}c</span>d</span>e</span>`, "abcde", "rbrbr"],
    [`${R}${R}★</span></span>`, "★", "r"],
    [`${R}a${B}b</span>c${B}d</span>e</span>${B}f</span>`, "abcdef", "rbrbrb"],
  ]) {
    assert.equal(visible(t), v, t);
    assert.equal(looks(t).map((x) => (x.look.startsWith("#e03") ? "r" : x.look.startsWith("#197") ? "b" : "-")).join(""), l, t);
  }
  assert.equal(visible(`${Y}前${G}★</mark>后</mark>`), "前★后");
  assert.equal(visible(`${Y}前<mark>★</mark>后</mark>`), "前★后");
  assert.equal(visible("<u>前<u>★</u>后</u>"), "前★后");
  // 跨行的也一样
  assert.equal(visible(`${R}前${B}★</span>\n后</span>`), "前★\n后");
  assert.equal(visible(`${R}前${B}★\n☆</span>后</span>`), "前★\n☆后");
});

test("标签不成对：和以前一样，到最近的收尾为止", () => {
  const spans = (t: string) => formatSpans(t).map((s) => t.slice(s.innerFrom, s.innerTo));
  assert.deepEqual(spans(`${R}a${B}b</span>c`), [`a${B}b`]);
  assert.deepEqual(spans(`${R}a</span>b</span>`), ["a"]);
  assert.deepEqual(spans(`${R}用 \`<span>\` 标签</span>完`), ["用 `<span>` 标签", "<span>"]);
  assert.deepEqual(spans(`<u>a<ul>b</u>`), ["a<ul>b"]);
});

test("很长、很乱的标签不会卡住", () => {
  const t0 = performance.now();
  for (const t of [R.repeat(400) + "x", (R + "x").repeat(300) + "</span>".repeat(150), "</span>".repeat(2000), `${R}${"字".repeat(20000)}</span>`, `${R}${"字".repeat(20000)}`, "<u>".repeat(1500), '<font color=" #125db3 ">'.repeat(400) + "x", ('<font color=" #125db3 ">' + "x").repeat(200) + "</font>".repeat(100), "</font>".repeat(2000)]) {
    [...t.matchAll(TOKEN_RE)];
  }
  const ms = performance.now() - t0;
  assert.ok(ms < 3000, `${Math.round(ms)}ms`);
});

test("从套着的文字里复制：只带最里层的，复制多少次都不会越套越多", () => {
  const t = `${R}前${R}★★</span>后</span>`;
  const at = t.indexOf("★");
  assert.equal(balancedSlice(t, at, at + 1), `${R}★</span>`);
  const u = `${R}前${B}★★</span>后</span>`;
  const bt = u.indexOf("★");
  assert.equal(balancedSlice(u, bt, bt + 2), `${B}★★</span>`);
  let s = `${R}甲乙丙</span>`;
  for (let i = 0; i < 30; i++) {
    const p = s.indexOf("乙");
    s = paste(s, p, balancedSlice(s, p, p + 1));
  }
  assert.equal(s, `${R}甲${"乙".repeat(31)}丙</span>`);
});

test("随机复制粘贴：不露标签、标签成对，每个字都还是原来的样子", () => {
  let seed = 20261201;
  const rnd = (n: number) => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    return (seed >>> 8) % n;
  };
  const wraps: [string, string][] = [[R, "</span>"], [B, "</span>"], [Y, "</mark>"], [G, "</mark>"], ["<u>", "</u>"]];
  let code = 0x4e00;
  // 同类标签最多套两层，和真实笔记差不多
  const make = (depth: number): string => {
    let s = "";
    for (let i = 1 + rnd(3); i > 0; i--) {
      if (depth && rnd(2)) {
        const [o, c] = wraps[rnd(wraps.length)];
        s += o + make(depth - 1) + c;
      } else s += String.fromCharCode(code++);
      if (code > 0x9000) code = 0x4e00;
    }
    return s;
  };
  let merged = 0;
  for (let n = 0; n < 20000; n++) {
    const src = make(2);
    const dst = make(2);
    const a = looks(src);
    const x = rnd(a.length);
    const y = x + rnd(a.length - x);
    // 选区两头随机落在字边上（可能带上一点看不见的标签）
    const from = x && rnd(2) ? a[x - 1].i + 1 : a[x].i;
    const clip = balancedSlice(src, from, a[y].i + 1);
    const picked = a.slice(x, y + 1);
    assert.equal(visible(clip), picked.map((c) => c.ch).join(""), `复制：${src} → ${clip}`);
    assert.deepEqual(looks(clip).map((c) => c.look), picked.map((c) => c.look), `复制后的样子：${src} → ${clip}`);
    const d = looks(dst);
    const k = rnd(d.length + 1);
    const pos = k < d.length ? d[k].i : d[k - 1].i + 1;
    const next = paste(dst, pos, clip);
    if (next !== dst.slice(0, pos) + clip + dst.slice(pos)) merged++;
    const now = looks(next);
    const info = `${dst} @${pos} + ${clip} → ${next}`;
    assert.equal(now.map((c) => c.ch).join(""), [...d.slice(0, k), ...picked, ...d.slice(k)].map((c) => c.ch).join(""), info);
    assert.equal(tagScraps(next), 0, info);
    // 原来的字样子不变
    assert.deepEqual([...now.slice(0, k), ...now.slice(k + picked.length)].map((c) => c.look), d.map((c) => c.look), info);
    // 粘进来的字：自己带着的颜色、底色、下划线都还在
    now.slice(k, k + picked.length).forEach((c, i) => {
      const [c0, b0, r0] = picked[i].look.split("|");
      const [c1, b1, r1] = c.look.split("|");
      assert.ok((!c0 || c0 === c1) && (!b0 || b0 === b1) && (!r0 || r1 === r0), `${picked[i].look} → ${c.look}：${info}`);
    });
  }
  assert.ok(merged > 1000, String(merged));
});

test("font 颜色标签粘贴合并：同色去重，异色拆开不留空标签", () => {
  const F = '<font color=" #125db3 ">';
  const F2 = '<font color="#125db3">';
  assert.equal(into(`${F}前^后</font>`, `${F2}★</font>`), `${F}前★后</font>`);
  assert.equal(into(`${F}前^后</font>`, `${B}★</span>`), `${F}前</font>${B}★</span>${F}后</font>`);
});
