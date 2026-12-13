/**
 * 导出的文件放到哪（设置「导出位置」）。和 Obsidian 自己导出笔记的 PDF 一样：
 * - 每次选择：电脑上弹系统的「存储为」对话框；手机上弹系统分享面板（先写到插件目录里的临时文件，再交给 Obsidian 的「分享」）
 * - 跟附件走 / 和脑图笔记同一个文件夹 / 指定文件夹：直接存进库里，手机上也不用每次选
 * 手机上的 PDF 另走系统打印（printMobilePdf），插件在手机上拿不到 PDF 文件本身
 */
import { type App, normalizePath, Platform, type TFile } from "obsidian";
import { t } from "./i18n";

export type ExportLocation = "ask" | "attachment" | "note" | "folder";
export type ExportExt = "png" | "svg" | "pdf" | "xmind";

export const EXPORT_LOCATIONS: ExportLocation[] = ["ask", "attachment", "note", "folder"];

export interface ExportTarget {
  location: ExportLocation;
  /** 选「指定文件夹」时：库里的文件夹路径，空着就放库的根目录 */
  folder: string;
  /** 手机上分享前放临时文件的地方（插件自己的目录下），每次导出前清空 */
  tmpDir: string;
}

/** 存好了：path 是给人看的位置（库里的路径或电脑上的完整路径）；分享面板弹出来时 path 为 null；取消了返回 null */
export type SaveResult = { path: string | null } | null;

type Req = (m: string) => unknown;
const nodeRequire = (): Req | null => (window as unknown as { require?: Req }).require ?? null;

/** 库里放导出文件的路径（同名时自动加序号） */
async function vaultPath(app: App, file: TFile, ext: ExportExt, target: ExportTarget): Promise<string> {
  const base = file.basename;
  if (target.location === "attachment" || target.location === "ask") return app.fileManager.getAvailablePathForAttachment(`${base}.${ext}`, file.path);
  const dir = target.location === "note" ? (file.parent?.path ?? "/") : normalizePath(target.folder.trim() || "/");
  if (dir !== "/" && !app.vault.getAbstractFileByPath(dir)) await app.vault.createFolder(dir);
  return freePath(app, dir === "/" ? base : `${dir}/${base}`, ext);
}

/** 不和库里已有的文件重名：重名时加 1、2…（和 Obsidian 存附件一样） */
function freePath(app: App, stem: string, ext: string): string {
  let path = normalizePath(`${stem}.${ext}`);
  for (let n = 1; app.vault.getAbstractFileByPath(path); n++) path = normalizePath(`${stem} ${n}.${ext}`);
  return path;
}

async function writeVault(app: App, path: string, data: ArrayBuffer | string): Promise<void> {
  if (typeof data === "string") await app.vault.create(path, data);
  else await app.vault.createBinary(path, data);
}

/** 电脑上：弹「存储为」，写到选的地方；返回完整路径，取消了是 null */
async function saveWithDialog(name: string, ext: ExportExt, data: ArrayBuffer | string): Promise<string | null> {
  const req = nodeRequire();
  if (!req) throw new Error(t("export.noDialog"));
  type Dialog = { showSaveDialog(o: Record<string, unknown>): Promise<{ canceled: boolean; filePath?: string }> };
  const electron = req("electron") as { remote?: { dialog: Dialog } };
  const remote = electron.remote ?? (req("@electron/remote") as { dialog: Dialog });
  const res = await remote.dialog.showSaveDialog({
    defaultPath: `${name}.${ext}`,
    filters: [{ name: ext === "xmind" ? "XMind" : ext.toUpperCase(), extensions: [ext] }],
    properties: ["showOverwriteConfirmation", "createDirectory"],
  });
  if (res.canceled || !res.filePath) return null;
  const fs = req("fs") as { promises: { writeFile(p: string, d: string | Uint8Array, enc?: string): Promise<void> } };
  if (typeof data === "string") await fs.promises.writeFile(res.filePath, data, "utf8");
  else await fs.promises.writeFile(res.filePath, new Uint8Array(data));
  return res.filePath;
}

/** 手机上：写成临时文件，交给系统分享面板（Obsidian 文件菜单里「分享」用的是同一个） */
async function shareOnMobile(app: App, name: string, ext: ExportExt, data: ArrayBuffer | string, tmpDir: string): Promise<void> {
  const adapter = app.vault.adapter;
  const dir = normalizePath(tmpDir);
  await clearExportTmp(app, dir);
  if (!(await adapter.exists(dir))) await adapter.mkdir(dir);
  // 文件名就是分享出去的名字：去掉系统不认的字符
  const path = `${dir}/${name.replace(/[\\/:*?"<>|#^[\]]/g, "_")}.${ext}`;
  if (typeof data === "string") await adapter.write(path, data);
  else await adapter.writeBinary(path, data);
  const open = (app as unknown as { openWithDefaultApp?: (p: string, share?: boolean) => Promise<void> | void }).openWithDefaultApp;
  if (!open) throw new Error(t("export.noShare"));
  await open.call(app, path, true);
}

/** 清掉上次分享留下的临时文件（插件启动时也清一次） */
export async function clearExportTmp(app: App, tmpDir: string): Promise<void> {
  const adapter = app.vault.adapter;
  const dir = normalizePath(tmpDir);
  try {
    if (!(await adapter.exists(dir))) return;
    const { files } = await adapter.list(dir);
    for (const f of files) await adapter.remove(f);
  } catch {
    // 清不掉不影响导出
  }
}

/** 按设置把导出的数据存下来 */
export async function saveExport(app: App, file: TFile, ext: ExportExt, data: ArrayBuffer | string, target: ExportTarget): Promise<SaveResult> {
  if (target.location === "ask") {
    if (Platform.isMobileApp) {
      await shareOnMobile(app, file.basename, ext, data, target.tmpDir);
      return { path: null };
    }
    const p = await saveWithDialog(file.basename, ext, data);
    return p ? { path: p } : null;
  }
  const path = await vaultPath(app, file, ext, target);
  await writeVault(app, path, data);
  return { path };
}

type MobilePrinter = { printToPdf(o: Record<string, unknown>): Promise<unknown> };
const mobilePrinter = (): MobilePrinter | null => {
  const p = (window as unknown as { Capacitor?: { Plugins?: { App?: Partial<MobilePrinter> } } }).Capacitor?.Plugins?.App;
  return p && typeof p.printToPdf === "function" ? (p as MobilePrinter) : null;
};

/** 这台设备能不能导出 PDF：电脑上总能；手机上要有 Obsidian 的系统打印 */
export function canExportPdf(): boolean {
  return Platform.isDesktopApp || (Platform.isMobileApp && !!mobilePrinter());
}

/** 手机上导出 PDF：和 Obsidian 手机版导出笔记一样，整页 HTML 交给系统打印，在系统界面里存成 PDF 或分享 */
export async function printMobilePdf(html: string, title: string, landscape: boolean): Promise<void> {
  const p = mobilePrinter();
  if (!p) throw new Error(t("export.pdfDesktopOnly"));
  await p.printToPdf({ title, html, baseUrl: document.baseURI, pageSize: "A4", landscape, marginsType: 0 });
}
