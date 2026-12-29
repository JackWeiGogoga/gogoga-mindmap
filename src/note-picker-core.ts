/**
 * NotePickerModal 的纯逻辑 helper（不依赖 obsidian / DOM，便于单测）。
 */
import { linkInput } from "./link-rank";
import { type ClipboardLink, parseClipboardLink } from "./paste-link";

const BAD_NOTE_NAME_RE = /[\\/:*?"<>|#^[\]]/;

/** 笔记文件名不能包含路径分隔符或链接语法字符（避免误建带 # / ^ 的文件） */
export function isValidNoteName(name: string): boolean {
  const trimmed = name.trim();
  return !!trimmed && !BAD_NOTE_NAME_RE.test(trimmed);
}

export type NotePickerQuery =
  | { kind: "file"; query: string }
  | { kind: "heading"; path: string; query: string }
  | { kind: "block"; path: string; query: string }
  | { kind: "direct"; link: ClipboardLink }
  | { kind: "other" };

export function parseNotePickerQuery(raw: string): NotePickerQuery {
  const direct = parseClipboardLink(raw);
  if (direct) return { kind: "direct", link: direct };
  const input = linkInput("[[" + raw);
  if (!input || input.kind === "other") return { kind: "other" };
  if (input.kind === "heading") return { kind: "heading", path: input.path, query: input.query };
  if (input.kind === "block") return { kind: "block", path: input.path, query: input.query };
  return { kind: "file", query: input.query };
}

/** 是否显示「新建笔记」项；返回要创建的名字，或 null（不显示） */
export function shouldOfferCreateNote(query: string, suggested: string, hasExactFile: boolean): string | null {
  const name = query.trim() || suggested.trim();
  return !hasExactFile && isValidNoteName(name) ? name : null;
}

export function clipboardTarget(link: ClipboardLink): string {
  return link.kind === "wiki" ? link.target : link.url;
}

export function clipboardDisplay(link: ClipboardLink): string {
  return link.kind === "wiki" ? link.target : link.display;
}
