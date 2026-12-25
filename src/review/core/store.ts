/**
 * 复习数据：默认按牌组 id 存进主插件数据（data.json 的 reviewData）或宿主提供的 StoreIO，
 * 让 Obsidian Sync 等仅同步标准插件文件的方案也能跨设备同步。未提供 StoreIO 时兼容旧的 review/<id>.json。
 */
import { type CardRecord, dayNumber, State, type Grade } from "./schedule";

/** 一次评分的记录（统计、每天上限、撤销用） */
export interface LogEntry {
  /** 卡片 id */
  c: string;
  /** 评分时刻（毫秒） */
  t: number;
  /** 评分 1～4 */
  r: Grade;
  /** 评分前的状态（新卡、学习中……）：算「今天学了几张新卡、复习了几张」 */
  st: State;
  /** 这张卡用了多少毫秒 */
  ms?: number;
}

export interface DeckData {
  v: 1;
  /** 最后一次见到的笔记路径（只做提示，认牌组靠 id） */
  path: string;
  cards: Record<string, CardRecord>;
  log: LogEntry[];
}

export interface StoreIO {
  read(name: string): Promise<string | null>;
  write(name: string, text: string): Promise<void>;
  list(): Promise<string[]>;
}

/** 复习记录最多留多少条（一条约 50 字节，十万条 5MB）；超了丢最旧的 */
const MAX_LOG = 100_000;

export function emptyDeck(path: string): DeckData {
  return { v: 1, path, cards: {}, log: [] };
}

export function parseDeck(text: string | null, path: string): DeckData {
  if (!text) return emptyDeck(path);
  try {
    const raw = JSON.parse(text) as Partial<DeckData>;
    return {
      v: 1,
      path: typeof raw.path === "string" ? raw.path : path,
      cards: raw.cards && typeof raw.cards === "object" ? raw.cards : {},
      log: Array.isArray(raw.log) ? raw.log.filter((e) => e && typeof e.c === "string" && typeof e.t === "number") : [],
    };
  } catch {
    return emptyDeck(path);
  }
}

function latestLogTime(log: LogEntry[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of log) {
    const prev = out.get(e.c);
    if (prev === undefined || e.t > prev) out.set(e.c, e.t);
  }
  return out;
}

/** 合并两份同一牌组的数据（如多设备同步或旧文件迁移）：记录按时间戳去重并升序排列，卡片状态取较新的记录 */
export function mergeDeck(local: DeckData, remote: DeckData): DeckData {
  const seen = new Set<string>();
  const log: LogEntry[] = [];
  for (const e of [...local.log, ...remote.log]) {
    const key = `${e.c}|${e.t}|${e.r}|${e.st}`;
    if (seen.has(key)) continue;
    seen.add(key);
    log.push({ ...e });
  }
  log.sort((a, b) => a.t - b.t);
  if (log.length > MAX_LOG) log.splice(0, log.length - MAX_LOG);

  const localLogT = latestLogTime(local.log);
  const remoteLogT = latestLogTime(remote.log);
  const keys = new Set([...Object.keys(local.cards), ...Object.keys(remote.cards)]);
  const cards: Record<string, CardRecord> = {};
  for (const id of keys) {
    const a = local.cards[id];
    const b = remote.cards[id];
    if (!a) {
      cards[id] = { ...b };
      continue;
    }
    if (!b) {
      cards[id] = { ...a };
      continue;
    }
    const ta = a.lr ?? localLogT.get(id) ?? 0;
    const tb = b.lr ?? remoteLogT.get(id) ?? 0;
    if (ta !== tb) cards[id] = { ...(tb > ta ? b : a) };
    else if (a.reps !== b.reps) cards[id] = { ...(b.reps > a.reps ? b : a) };
    else if (a.due !== b.due) cards[id] = { ...(b.due > a.due ? b : a) };
    else cards[id] = { ...b };
  }

  return {
    v: 1,
    path: remote.path || local.path,
    cards,
    log,
  };
}

export class ReviewStore {
  private decks = new Map<string, DeckData>();
  private loading = new Map<string, Promise<DeckData>>();
  private writing = new Map<string, Promise<void>>();

  constructor(private io: StoreIO) {}

  async deck(id: string, path: string): Promise<DeckData> {
    const have = this.decks.get(id);
    if (have) return have;
    let p = this.loading.get(id);
    if (!p) {
      p = this.io.read(`${id}.json`).then((text) => {
        const d = parseDeck(text, path);
        this.decks.set(id, d);
        this.loading.delete(id);
        return d;
      });
      this.loading.set(id, p);
    }
    return p;
  }

  /** 已经读进来的（同步拿，算状态栏数字用；没读过的返回 null） */
  cached(id: string): DeckData | null {
    return this.decks.get(id) ?? null;
  }

  /** 写回：同一个牌组排队写，后一次带的是最新内容 */
  save(id: string): Promise<void> {
    const d = this.decks.get(id);
    if (!d) return Promise.resolve();
    if (d.log.length > MAX_LOG) d.log.splice(0, d.log.length - MAX_LOG);
    const prev = this.writing.get(id) ?? Promise.resolve();
    const next = prev.then(() => this.io.write(`${id}.json`, JSON.stringify(d)));
    this.writing.set(id, next.catch(() => undefined));
    return next;
  }

  /** 所有复习数据文件：牌组 id → 记下的笔记路径（移出复习再加回来时按路径找回原来的牌组） */
  async index(): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    for (const name of await this.io.list()) {
      if (!name.endsWith(".json")) continue;
      const id = name.slice(0, -5);
      const d = this.decks.get(id) ?? parseDeck(await this.io.read(name), "");
      if (d.path) out.set(id, d.path);
    }
    return out;
  }

  /** 合并外部或旧文件里的牌组数据（原地更新缓存对象，不破坏正在进行的 Session 引用）；有变化才写回 */
  async merge(id: string, incoming: DeckData): Promise<boolean> {
    const cur = await this.deck(id, incoming.path);
    const merged = mergeDeck(cur, incoming);
    if (JSON.stringify(merged) === JSON.stringify(cur)) return false;
    cur.path = merged.path;
    cur.cards = merged.cards;
    cur.log = merged.log;
    await this.save(id);
    return true;
  }

  /** 检查已缓存牌组在存储里是否被外部改动（如同步进来）：原地更新缓存对象，避免中断 Session */
  async refresh(): Promise<boolean> {
    let changed = false;
    for (const [id, cur] of this.decks) {
      const text = await this.io.read(`${id}.json`);
      const fresh = parseDeck(text, cur.path);
      if (JSON.stringify(fresh) !== JSON.stringify(cur)) {
        cur.path = fresh.path;
        cur.cards = fresh.cards;
        cur.log = fresh.log;
        changed = true;
      }
    }
    return changed;
  }

  /** 文件被别处改了（同步进来）：扔掉缓存，下次重读 */
  forget(id: string): void {
    this.decks.delete(id);
  }
}

/** 这个牌组今天已经学了几张新卡、复习了几张（按评分前的状态，同一张卡只算一次） */
export function todayCounts(d: DeckData, now: number, startHour: number): { newDone: number; reviewDone: number } {
  const today = dayNumber(now, startHour);
  const fresh = new Set<string>();
  const reviewed = new Set<string>();
  for (let i = d.log.length - 1; i >= 0; i--) {
    const e = d.log[i];
    if (dayNumber(e.t, startHour) !== today) {
      if (e.t < now) break;
      continue;
    }
    if (e.st === State.New) fresh.add(e.c);
    else if (e.st === State.Review) reviewed.add(e.c);
  }
  return { newDone: fresh.size, reviewDone: reviewed.size };
}
