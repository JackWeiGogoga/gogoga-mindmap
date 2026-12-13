/** 导出 .xmind 时读图片：库里的文件、网址、data: 都行；XMind 不一定认得的格式（webp、svg、avif……）转成 PNG */
import { type App, requestUrl } from "obsidian";
import { imageMime } from "./xmind";
import type { XmindImageFile } from "./xmind-export";

/** 看文件头认格式：扩展名写错的、网址里没有扩展名的也认得出 */
function sniff(d: Uint8Array): "png" | "jpg" | "gif" | null {
  if (d[0] === 0x89 && d[1] === 0x50 && d[2] === 0x4e && d[3] === 0x47) return "png";
  if (d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff) return "jpg";
  if (d[0] === 0x47 && d[1] === 0x49 && d[2] === 0x46) return "gif";
  return null;
}

async function readImage(app: App, link: string, sourcePath: string): Promise<{ data: ArrayBuffer; mime: string } | null> {
  if (/^https?:/i.test(link)) {
    const res = await requestUrl({ url: link, method: "GET", throw: false });
    if (res.status >= 400) return null;
    const type = Object.entries(res.headers).find(([k]) => k.toLowerCase() === "content-type")?.[1] ?? "";
    return { data: res.arrayBuffer, mime: type.split(";")[0].trim() || imageMime(new URL(link).pathname) };
  }
  if (/^(data|blob|app):/i.test(link)) {
    const res = await fetch(link);
    return { data: await res.arrayBuffer(), mime: res.headers.get("content-type")?.split(";")[0] ?? "" };
  }
  const file = app.metadataCache.getFirstLinkpathDest(link.split("#")[0], sourcePath);
  return file ? { data: await app.vault.readBinary(file), mime: imageMime(file.path) } : null;
}

function decode(data: ArrayBuffer, mime: string): Promise<{ img: HTMLImageElement; done: () => void } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(new Blob([data], mime ? { type: mime } : undefined));
    const img = new Image();
    const done = () => URL.revokeObjectURL(url);
    img.onload = () => resolve({ img, done });
    img.onerror = () => {
      done();
      resolve(null);
    };
    img.src = url;
  });
}

export async function loadXmindImage(app: App, link: string, sourcePath: string): Promise<XmindImageFile | null> {
  const got = await readImage(app, link, sourcePath);
  if (!got) return null;
  const bytes = new Uint8Array(got.data);
  const kind = sniff(bytes);
  const pic = await decode(got.data, kind ? `image/${kind === "jpg" ? "jpeg" : kind}` : got.mime);
  if (!pic) return null;
  try {
    const { img } = pic;
    const width = img.naturalWidth;
    const height = img.naturalHeight;
    if (!width || !height) return null;
    if (kind) return { data: bytes, ext: kind, width, height };
    // 矢量图放大两倍再存，免得发虚
    const k = /svg/i.test(got.mime) ? Math.min(2, 4096 / Math.max(width, height)) : 1;
    const c = createEl("canvas");
    c.width = Math.max(1, Math.round(width * k));
    c.height = Math.max(1, Math.round(height * k));
    c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
    return blob ? { data: new Uint8Array(await blob.arrayBuffer()), ext: "png", width, height } : null;
  } finally {
    pic.done();
  }
}
