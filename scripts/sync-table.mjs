/**
 * 把 gogoga-table 的表格核心和编辑器复制进脑图（脑图节点里的表格用它，不依赖表格插件是否安装）。
 * 源头在 gogoga-table（主仓库旁边，见 siblings.mjs）：src/core、src/editor 原样复制到 src/table/ 下，styles.css 换掉本文件里
 * 「gogoga-table 同步开始 / 结束」两行注释之间的部分。改表格功能去 gogoga-table 改，改完在这里跑
 * `node scripts/sync-table.mjs`；scripts/tests/table-sync.test.ts 在两个仓库都在时检查是否同步了。
 */
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { IN_WORKTREE, PLUGINS_DIR } from "./siblings.mjs";

export const TABLE_SRC = path.join(PLUGINS_DIR, "gogoga-table");
export const PARTS = ["core", "editor"];
/** 两个插件共用、源头在脑图的文件：先从脑图 src/ 复制到表格的 src/core/，再随表格同步回 src/table/core/ */
export const SHARED = ["format.ts", "format-apply.ts", "tokens.ts", "live-preview.ts", "cm-format.ts", "color-palette.ts", "diag.ts", "diag-host.ts", "whatsnew.ts", "whatsnew-core.ts", "paste-link.ts", "link-rank.ts", "image-viewer.ts", "format-bar.ts"];
export const CSS_BEGIN = "/* ==== gogoga-table 同步开始（scripts/sync-table.mjs 生成，别直接改） ==== */";
export const CSS_END = "/* ==== gogoga-table 同步结束 ==== */";

/** 表格插件的 styles.css → 要放进脑图 styles.css 的那一段 */
export function tableCss(src) {
  return `${CSS_BEGIN}\n${src.trim()}\n${CSS_END}`;
}

/** 在脑图的 styles.css 里换掉同步段（没有就接在末尾） */
export function withTableCss(styles, css) {
  const a = styles.indexOf(CSS_BEGIN);
  const b = styles.indexOf(CSS_END);
  if (a >= 0 && b > a) return styles.slice(0, a) + css + styles.slice(b + CSS_END.length);
  return `${styles.trimEnd()}\n\n${css}\n`;
}

function main() {
  // 在 worktree 里不往表格仓库写（那是它的主目录，绕开隔离）：共用文件直接放进自己的 src/table/core，再提示要回主仓库同步
  if (!IN_WORKTREE) for (const f of SHARED) copyFileSync(path.join("src", f), path.join(TABLE_SRC, "src", "core", f));
  for (const part of PARTS) {
    const from = path.join(TABLE_SRC, "src", part);
    const to = path.join("src/table", part);
    rmSync(to, { recursive: true, force: true });
    mkdirSync(to, { recursive: true });
    for (const f of readdirSync(from).filter((x) => x.endsWith(".ts"))) copyFileSync(path.join(from, f), path.join(to, f));
  }
  if (IN_WORKTREE) {
    for (const f of SHARED) copyFileSync(path.join("src", f), path.join("src/table/core", f));
    const stale = SHARED.filter((f) => readFileSync(path.join("src", f), "utf8") !== readFileSync(path.join(TABLE_SRC, "src", "core", f), "utf8"));
    if (stale.length) console.warn(`在 worktree 里，没改表格仓库：${stale.join(", ")} 和 gogoga-table 的不一样，合并后要在主仓库再跑一次 sync-table`);
  }
  const css = tableCss(readFileSync(path.join(TABLE_SRC, "styles.css"), "utf8"));
  writeFileSync("styles.css", withTableCss(readFileSync("styles.css", "utf8"), css));
  console.log(`${IN_WORKTREE ? "（worktree，没改表格仓库）" : `shared ${SHARED.join(", ")} → gogoga-table/src/core; `}synced gogoga-table → src/table, styles.css`);
}

// 只在 `node scripts/sync-table.mjs` 直接运行时同步（测试会把本文件打包进去，那时不能动文件）
if (path.basename(process.argv[1] ?? "") === "sync-table.mjs") main();
