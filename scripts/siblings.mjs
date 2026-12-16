/**
 * 兄弟仓库（gogoga-table、gogoga-image、../gogoga-theme…）在哪。
 * 平时脚本在 plugins/gogoga-mindmap 里跑，兄弟仓库就在 `..`；在 git worktree（Orca、Claude 开的隔离副本）里跑时，
 * worktree 不在 plugins/ 下面，`..` 找不到它们，所以按主仓库（git common dir 所在的那个 checkout）的位置找。
 */
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import path from "node:path";

function git(args) {
  try {
    return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}

const real = (p) => {
  try {
    return realpathSync(p);
  } catch {
    return path.resolve(p);
  }
};

const top = real(git(["rev-parse", "--show-toplevel"]) || process.cwd());
const common = git(["rev-parse", "--path-format=absolute", "--git-common-dir"]);

/** 主仓库的目录（不在 worktree 里时就是当前仓库） */
export const MAIN = common ? real(path.dirname(common)) : top;
/** 是否在 worktree 里（不是主仓库本身） */
export const IN_WORKTREE = MAIN !== top;
/** 兄弟仓库所在的目录，相当于主仓库的 `..`（plugins/） */
export const PLUGINS_DIR = path.dirname(MAIN);

/** 要改别的仓库时调用：在 worktree 里拒绝，免得把改动写进别的仓库的主目录、绕开隔离 */
export function refuseInWorktree(what) {
  if (!IN_WORKTREE) return;
  console.error(
    `现在在 worktree 里（${top}），${what}会改到别的仓库的主目录，不做。\n` +
      `共用代码的同步要在主仓库 ${MAIN} 里跑（Orca 的 obsidian-projects 总项目），改完一起提交各仓库。`,
  );
  process.exit(1);
}
