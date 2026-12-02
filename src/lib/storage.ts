import Dexie, { type Table } from "dexie";
import type { AppSettings, RecentFile, SavedAnalysis } from "@/types/analysis";
import { DEFAULT_SETTINGS } from "@/types/analysis";
import type { AnalysisConfig, TestType } from "@/types/statistics";
import { TEST_NAMES } from "./formatting";
import { defaultConfig } from "./validation";

interface SettingRow {
  key: string;
  value: unknown;
}

class StudioDB extends Dexie {
  analyses!: Table<SavedAnalysis, number>;
  recentFiles!: Table<RecentFile, number>;
  settings!: Table<SettingRow, string>;
  constructor() {
    super("ExcelHypothesisTestingStudio");
    this.version(1).stores({
      analyses: "++id, name, updatedAt",
      recentFiles: "++id, fileName, lastOpened",
      settings: "key",
    });
  }
}

let _db: StudioDB | null = null;
function db(): StudioDB {
  if (!_db) _db = new StudioDB();
  return _db;
}

export function storageErrorMessage(e: unknown, action: string): string {
  const detail = e instanceof Error ? e.message : String(e);
  return `IndexedDB ${action}失敗：${detail}。請確認瀏覽器沒有使用無痕模式、儲存空間未滿，並允許此網站儲存資料；你仍可使用「匯出 JSON」備份分析設定。`;
}

export function normalizeConfig(partial: Partial<AnalysisConfig> | undefined): AnalysisConfig {
  const base = defaultConfig();
  const p = partial ?? {};
  return {
    ...base,
    ...p,
    filters: Array.isArray(p.filters) ? p.filters : [],
    assumptions: { ...base.assumptions, ...(p.assumptions ?? {}) },
  };
}

// ---- analyses ----
export async function listAnalyses(): Promise<SavedAnalysis[]> {
  const all = await db().analyses.toArray();
  return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function putAnalysis(a: SavedAnalysis): Promise<number> {
  return db().analyses.put(a);
}

export async function removeAnalysis(id: number): Promise<void> {
  await db().analyses.delete(id);
}

// ---- recent files ----
export async function listRecentFiles(): Promise<RecentFile[]> {
  const all = await db().recentFiles.toArray();
  return all.sort((a, b) => b.lastOpened.localeCompare(a.lastOpened));
}

export async function putRecentFile(f: RecentFile, keep = 8): Promise<void> {
  const existing = await db().recentFiles.where("fileName").equals(f.fileName).toArray();
  for (const e of existing) if (e.id !== undefined) await db().recentFiles.delete(e.id);
  await db().recentFiles.add(f);
  const all = await listRecentFiles();
  for (const old of all.slice(keep)) if (old.id !== undefined) await db().recentFiles.delete(old.id);
}

export async function removeRecentFile(id: number): Promise<void> {
  await db().recentFiles.delete(id);
}

// ---- settings ----
export async function loadSettings(): Promise<AppSettings> {
  const row = await db().settings.get("app");
  return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<AppSettings>) ?? {}) };
}

export async function saveSettings(s: AppSettings): Promise<void> {
  await db().settings.put({ key: "app", value: s });
}

export async function clearAllLocalData(): Promise<void> {
  await db().analyses.clear();
  await db().recentFiles.clear();
  await db().settings.clear();
}

// ---- import / export JSON ----
export function serializeAnalyses(items: SavedAnalysis[]): string {
  const clean = items.map((a) => ({ ...a, id: undefined }));
  return JSON.stringify({ app: "Excel Hypothesis Testing Studio", version: 1, analyses: clean }, null, 2);
}

export function parseAnalysesJson(text: string): SavedAnalysis[] {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("JSON 格式錯誤，無法解析。請確認檔案是由本 App 匯出的 analysis configuration JSON，沒有被手動修改。");
  }
  const list: unknown[] = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { analyses?: unknown }).analyses)
      ? (raw as { analyses: unknown[] }).analyses
      : raw && typeof raw === "object"
        ? [raw]
        : [];
  const out: SavedAnalysis[] = [];
  const now = new Date().toISOString();
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const o = item as Partial<SavedAnalysis>;
    const cfg = o.config as Partial<AnalysisConfig> | undefined;
    const testType = (o.testType ?? cfg?.testType) as TestType | undefined;
    if (!cfg || !testType || !(testType in TEST_NAMES)) continue;
    out.push({
      name: typeof o.name === "string" && o.name ? o.name : "匯入的分析",
      description: typeof o.description === "string" ? o.description : "",
      testType,
      fileName: typeof o.fileName === "string" ? o.fileName : "",
      sheetName: typeof o.sheetName === "string" ? o.sheetName : "",
      headerRow: typeof o.headerRow === "number" ? o.headerRow : 1,
      config: normalizeConfig({ ...cfg, testType }),
      createdAt: typeof o.createdAt === "string" ? o.createdAt : now,
      updatedAt: now,
    });
  }
  if (out.length === 0) throw new Error("檔案中找不到有效的分析設定。請確認 JSON 內含 testType 與 config 欄位。");
  return out;
}
