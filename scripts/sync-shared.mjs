/**
 * 几个 gogoga 仓库共用的代码，源头都在脑图仓库：改共用的东西只改这里，然后跑 `node scripts/sync-shared.mjs`
 * 复制到各仓库（每个仓库仍然自带一份，单独构建、发版、过插件市场审核都不依赖别的仓库）。
 * scripts/tests/shared-sync.test.ts 在各仓库并排放着时检查是否同步了。
 * 表格另有 sync-table.mjs（表格核心、编辑器整个复制进脑图，外加 SHARED 那几个文件）。
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PLUGINS_DIR, refuseInWorktree } from "./siblings.mjs";

/** 兄弟仓库所在的目录（在 worktree 里也指向主仓库旁边，见 siblings.mjs） */
export const ROOT = PLUGINS_DIR;

/** 共用的源码：src/<名字> → 目标仓库的 src/shared/<名字> */
const VIEWER = ["image-viewer.ts"];
const PALETTE = ["color-palette.ts", "format.ts"];
const WHATSNEW = ["whatsnew.ts", "whatsnew-core.ts"];
/** 共用的脚本：scripts/<名字> → 目标仓库的 scripts/<名字> */
const RELEASE = ["release-notes.mjs"];
const GEN = ["gen-whatsnew.mjs"];

/** 共用的样式：src/<名字> 整段放进目标仓库 styles.css 的标记之间（没有标记就接在最后） */
const WHATSNEW_CSS = ["whatsnew.css"];

/** 仓库目录（相对 plugins/）→ 要拿的文件 */
export const TARGETS = {
  "gogoga-image": { src: [...VIEWER, ...PALETTE, ...WHATSNEW], scripts: [...RELEASE, ...GEN], css: WHATSNEW_CSS },
  "gogoga-fav-sync": { src: WHATSNEW, scripts: [...RELEASE, ...GEN], css: WHATSNEW_CSS },
  "gogoga-invoice-sync": { src: WHATSNEW, scripts: [...RELEASE, ...GEN], css: WHATSNEW_CSS },
  "gogoga-ui-shelf": { src: WHATSNEW, scripts: [...RELEASE, ...GEN], css: WHATSNEW_CSS },
  "gogoga-table": { src: [], scripts: [...RELEASE, ...GEN] },
  "gogoga-codeblock": { src: WHATSNEW, scripts: [...RELEASE, ...GEN], css: WHATSNEW_CSS },
  "gogoga-icons": { src: [], scripts: RELEASE },
  "gogoga-outline": { src: [], scripts: RELEASE },
  "gogoga-youtube": { src: [], scripts: RELEASE },
  "../gogoga-theme": { src: [], scripts: RELEASE },
};

/** 每个要同步的文件：[源, 目标]（目标仓库不在旁边就跳过） */
export function pairs() {
  const out = [];
  for (const [repo, t] of Object.entries(TARGETS)) {
    const dir = path.join(ROOT, repo);
    if (!existsSync(dir)) continue;
    for (const f of t.src) out.push([path.join("src", f), path.join(dir, "src", "shared", f)]);
    for (const f of t.scripts) out.push([path.join("scripts", f), path.join(dir, "scripts", f)]);
  }
  return out;
}

const mark = (name, end) => `/* ---- ${end ? "end " : ""}shared ${name}（源头在 gogoga-mindmap/src/${name}，别在这里改，跑 sync-shared.mjs） ---- */`;

/** 一段共用样式放进标记之间的样子 */
export function cssBlock(name) {
  return `${mark(name, false)}\n${readFileSync(path.join("src", name), "utf8").trimEnd()}\n${mark(name, true)}`;
}

/** 每段共用样式：[源文件名, 目标 styles.css] */
export function cssPairs() {
  const out = [];
  for (const [repo, t] of Object.entries(TARGETS)) {
    const dir = path.join(ROOT, repo);
    if (existsSync(dir)) for (const f of t.css ?? []) out.push([f, path.join(dir, "styles.css")]);
  }
  return out;
}

/** 把一段共用样式写进 css：有标记就换掉中间，没有就接在最后 */
export function putCss(css, name) {
  const block = cssBlock(name);
  const a = css.indexOf(mark(name, false));
  const b = css.indexOf(mark(name, true));
  if (a >= 0 && b > a) return css.slice(0, a) + block + css.slice(b + mark(name, true).length);
  return `${css.trimEnd()}\n\n${block}\n`;
}

function main() {
  refuseInWorktree("同步共用代码");
  const list = pairs();
  for (const [from, to] of list) {
    mkdirSync(path.dirname(to), { recursive: true });
    copyFileSync(from, to);
  }
  for (const [name, file] of cssPairs()) {
    const css = existsSync(file) ? readFileSync(file, "utf8") : "";
    const next = putCss(css, name);
    if (next !== css) writeFileSync(file, next);
  }
  console.log(`synced ${list.length} files to ${Object.keys(TARGETS).filter((r) => existsSync(path.join(ROOT, r))).length} repos`);
}

if (path.basename(process.argv[1] ?? "") === "sync-shared.mjs") main();
