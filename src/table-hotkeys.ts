/**
 * 脑图内表格（节点表格与备注表格）的快捷键作用域守卫与格式映射。
 * 保持纯逻辑不依赖 obsidian 运行时，便于 Node 单测直接验证。
 */
import type { InlineFormat } from "./format";

export type TableFormatKind = "bold" | "italic" | "strike" | "highlight" | "link";

export interface TableHotkey {
  modifiers: string[];
  key: string;
  command?: string;
}

export interface TableKeyBinding {
  modifiers: string[];
  key: string;
  kind: "format" | "search";
  format?: TableFormatKind;
}

export interface HotkeyAppLike {
  hotkeyManager?: {
    getHotkeys(id: string): TableHotkey[] | undefined;
    getDefaultHotkeys(id: string): TableHotkey[] | undefined;
  };
  commands?: {
    commands?: Record<string, { id: string; editorCallback?: unknown; editorCheckCallback?: unknown }>;
  };
}

export interface TableEditorKeyLike {
  formatKey(ev: KeyboardEvent): boolean;
  formatCommand(kind: TableFormatKind): boolean;
  runCommand(id: string): boolean;
}

export interface FocusScopeTarget {
  contains(node: Node | null): boolean;
  ownerDocument?: { activeElement: Element | null } | null;
  addEventListener(type: "focusin" | "focusout", listener: (ev: FocusEvent) => void): void;
  removeEventListener(type: "focusin" | "focusout", listener: (ev: FocusEvent) => void): void;
}

/** Obsidian 编辑器格式命令 → 表格内部格式命令 */
export const TABLE_FORMAT_COMMANDS: Record<string, TableFormatKind> = {
  "editor:toggle-bold": "bold",
  "editor:toggle-italics": "italic",
  "editor:toggle-strikethrough": "strike",
  "editor:toggle-highlight": "highlight",
  "editor:insert-link": "link",
};

/** 表格自带的格式快捷键（即使宿主改绑了对应命令也保持可用） */
export const TABLE_OWN_HOTKEYS: TableHotkey[] = [
  { modifiers: ["Mod"], key: "B" },
  { modifiers: ["Mod"], key: "I" },
  { modifiers: ["Mod"], key: "K" },
  { modifiers: ["Mod"], key: "U" },
  { modifiers: ["Mod", "Shift"], key: "X" },
  { modifiers: ["Mod", "Shift"], key: "H" },
];

/** 拿不到 Obsidian 快捷键表时的兜底编辑器快捷键 */
export const TABLE_FALLBACK_HOTKEYS: TableHotkey[] = ["B", "I", "K", "U", "/", "L", "Enter", "]", "["].map((key) => ({
  modifiers: ["Mod"],
  key,
}));

/** 撤销 / 重做放行给表格自身按键监听或外层撤销栈 */
const SKIP_EDITOR_COMMANDS = new Set(["editor:undo", "editor:redo"]);

function hotkeyId(hk: TableHotkey): string {
  return [...hk.modifiers].sort().join("+") + "+" + hk.key.toLowerCase();
}

/** 收集焦点落在脑图表格内时需要压入 Scope 的快捷键绑定 */
export function collectTableHotkeys(app: HotkeyAppLike): TableKeyBinding[] {
  const hm = app.hotkeyManager;
  const cmds = Object.values(app.commands?.commands ?? {});
  const editorList: TableHotkey[] = [];
  for (const c of cmds) {
    if ((!c.editorCallback && !c.editorCheckCallback) || SKIP_EDITOR_COMMANDS.has(c.id)) continue;
    const keys = hm?.getHotkeys(c.id) ?? hm?.getDefaultHotkeys(c.id) ?? [];
    for (const k of keys) editorList.push({ ...k, command: c.id });
  }
  const searchKeys = hm?.getHotkeys("editor:open-search") ?? hm?.getDefaultHotkeys("editor:open-search");
  const searchList: TableHotkey[] = searchKeys?.length ? searchKeys : [{ modifiers: ["Mod"], key: "F" }];

  const out: TableKeyBinding[] = [];
  const seen = new Set<string>();
  for (const hk of [...(editorList.length ? editorList : TABLE_FALLBACK_HOTKEYS), ...TABLE_OWN_HOTKEYS]) {
    const id = hotkeyId(hk);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      modifiers: hk.modifiers,
      key: hk.key,
      kind: "format",
      format: hk.command ? TABLE_FORMAT_COMMANDS[hk.command] : undefined,
    });
  }
  for (const hk of searchList) {
    const id = hotkeyId(hk);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ modifiers: hk.modifiers, key: hk.key, kind: "search" });
  }
  return out;
}

/** 在 Scope 中分发表格快捷键，统一返回 false 拦截冒泡到宿主或外层画布 */
export function dispatchTableHotkey(binding: TableKeyBinding, editor: TableEditorKeyLike, ev: KeyboardEvent): false {
  if (binding.kind === "search") {
    editor.runCommand("search-rows");
    return false;
  }
  if (!editor.formatKey(ev) && binding.format) editor.formatCommand(binding.format);
  return false;
}

/** 将脑图行内格式命令映射到表格支持的格式类型 */
export function mapInlineFormatToTable(fmt: InlineFormat): TableFormatKind | null {
  switch (fmt.kind) {
    case "bold":
    case "italic":
    case "strike":
    case "highlight":
      return fmt.kind;
    default:
      return null;
  }
}

/**
 * 焦点进入 root 时压入作用域、真正离开 root（不含同表格内部切换）或销毁时弹出。
 * 防止重复 push/pop。
 */
export function bindFocusScope(root: FocusScopeTarget, onPush: () => void, onPop: () => void): () => void {
  let pushed = false;
  const push = () => {
    if (pushed) return;
    pushed = true;
    onPush();
  };
  const pop = () => {
    if (!pushed) return;
    pushed = false;
    onPop();
  };
  const onIn = () => push();
  const onOut = (ev: FocusEvent) => {
    if (ev.relatedTarget && root.contains(ev.relatedTarget as Node)) return;
    pop();
  };
  root.addEventListener("focusin", onIn);
  root.addEventListener("focusout", onOut);
  const active = root.ownerDocument?.activeElement ?? null;
  if (active && root.contains(active)) push();
  return () => {
    root.removeEventListener("focusin", onIn);
    root.removeEventListener("focusout", onOut);
    pop();
  };
}
