"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AppSettings, RecentFile, SavedAnalysis, ViewId } from "@/types/analysis";
import { DEFAULT_SETTINGS } from "@/types/analysis";
import type { Dataset } from "@/types/excel";
import type { AnalysisConfig, SlotKey, TestType } from "@/types/statistics";
import { useExcel } from "./useExcel";
import { useStatistics } from "./useStatistics";
import { useAnalyses } from "./useAnalyses";
import { defaultConfig, findCol, recommendTest } from "@/lib/validation";
import { listRecentFiles, loadSettings, normalizeConfig, putRecentFile, removeRecentFile, saveSettings, storageErrorMessage } from "@/lib/storage";
import { SAMPLE_PRESETS, sampleAsFile } from "@/lib/sampleFiles";

export interface Notice {
  id: number;
  type: "success" | "error" | "info";
  text: string;
}

export interface Progress {
  label: string;
  value: number | null;
}

const SLOT_KEYS: SlotKey[] = ["outcome", "before", "after", "group", "factorA", "factorB", "pairingId", "subjectId", "timeVar"];

function useAppState() {
  const [view, setView] = useState<ViewId>("dashboard");
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [dark, setDark] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [recent, setRecent] = useState<RecentFile[]>([]);
  const [config, setConfigState] = useState<AnalysisConfig>(() => defaultConfig());
  const [testAuto, setTestAutoState] = useState(true);
  const [currentAnalysisId, setCurrentAnalysisId] = useState<number | undefined>(undefined);
  const [analysisName, setAnalysisName] = useState("");
  const [analysisDesc, setAnalysisDesc] = useState("");
  const noticeId = useRef(1);

  const notify = useCallback((type: Notice["type"], text: string) => {
    const id = noticeId.current++;
    setNotices((n) => [...n.slice(-3), { id, type, text }]);
    setTimeout(() => setNotices((n) => n.filter((x) => x.id !== id)), type === "error" ? 12000 : 5000);
  }, []);
  const dismissNotice = useCallback((id: number) => setNotices((n) => n.filter((x) => x.id !== id)), []);

  const refreshRecent = useCallback(async () => {
    try {
      setRecent(await listRecentFiles());
    } catch (e) {
      notify("error", storageErrorMessage(e, "讀取最近檔案"));
    }
  }, [notify]);

  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const excel = useExcel({
    setProgress,
    onDataset: (ds: Dataset) => {
      setConfigState((prev) => {
        const next = { ...prev };
        for (const k of SLOT_KEYS) {
          const v = next[k];
          if (v && !findCol(ds, v)) next[k] = null;
        }
        next.filters = next.filters.filter((f) => !!findCol(ds, f.column));
        return next;
      });
    },
    onOpened: ({ file, sheetNames, sheet, headerRow }) => {
      if (!settingsRef.current.keepRecentFiles) return;
      const rec: RecentFile = {
        fileName: file.name,
        size: file.size,
        sheetNames,
        sheetName: sheet,
        headerRow,
        lastOpened: new Date().toISOString(),
        blob: file.size <= 40 * 1024 * 1024 ? file : undefined,
      };
      putRecentFile(rec)
        .then(refreshRecent)
        .catch((e) => notify("error", storageErrorMessage(e, "記錄最近檔案")));
    },
  });
  const stats = useStatistics(excel.dataset);
  const analyses = useAnalyses(notify);

  const dsRef = useRef<Dataset | null>(null);
  useEffect(() => {
    dsRef.current = excel.dataset;
  }, [excel.dataset]);
  const testAutoRef = useRef(true);

  const applyRecommendation = useCallback((cfg: AnalysisConfig): AnalysisConfig => {
    const rec = recommendTest(dsRef.current, cfg);
    if (!rec.testType) return cfg;
    const next = { ...cfg, testType: rec.testType };
    if (rec.testType === "one-sample-z") next.zMode = findCol(dsRef.current, cfg.outcome)?.type === "Binary" ? "proportion" : "mean";
    return next;
  }, []);

  const updateConfig = useCallback(
    (patch: Partial<AnalysisConfig>) => {
      setConfigState((prev) => {
        let next: AnalysisConfig = { ...prev, ...patch };
        if (patch.group !== undefined && patch.group !== prev.group) {
          next.group1 = null;
          next.group2 = null;
        }
        if (testAutoRef.current && patch.testType === undefined) next = applyRecommendation(next);
        return next;
      });
    },
    [applyRecommendation],
  );

  const setTestAuto = useCallback(
    (v: boolean) => {
      testAutoRef.current = v;
      setTestAutoState(v);
      if (v) setConfigState((prev) => applyRecommendation(prev));
    },
    [applyRecommendation],
  );

  const selectTest = useCallback((t: TestType) => {
    testAutoRef.current = false;
    setTestAutoState(false);
    setConfigState((prev) => ({
      ...prev,
      testType: t,
      zMode: t === "one-sample-z" ? (findCol(dsRef.current, prev.outcome)?.type === "Binary" ? "proportion" : prev.zMode) : prev.zMode,
    }));
  }, []);

  const replaceConfig = useCallback((cfg: AnalysisConfig, auto = false) => {
    testAutoRef.current = auto;
    setTestAutoState(auto);
    setConfigState(cfg);
  }, []);

  const resetConfig = useCallback(() => {
    testAutoRef.current = true;
    setTestAutoState(true);
    setConfigState(defaultConfig(settingsRef.current.defaultAlpha));
    setCurrentAnalysisId(undefined);
    setAnalysisName("");
    setAnalysisDesc("");
    stats.clear();
  }, [stats]);

  // ----- settings & theme -----
  useEffect(() => {
    let alive = true;
    loadSettings()
      .then((s) => {
        if (!alive) return;
        setSettings(s);
        setConfigState((c) => ({ ...c, alpha: s.defaultAlpha }));
      })
      .catch((e) => notify("error", storageErrorMessage(e, "讀取設定")));
    listRecentFiles()
      .then((r) => alive && setRecent(r))
      .catch((e) => notify("error", storageErrorMessage(e, "讀取最近檔案")));
    return () => {
      alive = false;
    };
  }, [notify]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const isDark = settings.theme === "dark" || (settings.theme === "system" && mq.matches);
      document.documentElement.classList.toggle("dark", isDark);
      setDark(isDark);
    };
    apply();
    try {
      localStorage.setItem("ehts-theme", settings.theme);
    } catch {
      /* ignore */
    }
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [settings.theme]);

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        saveSettings(next).catch((e) => notify("error", storageErrorMessage(e, "儲存設定")));
        return next;
      });
    },
    [notify],
  );

  // ----- auto-run in results view (debounced) -----
  const { run } = stats;
  const dataset = excel.dataset;
  useEffect(() => {
    if (view !== "results" || !dataset) return;
    const h = setTimeout(() => void run(config), 350);
    return () => clearTimeout(h);
  }, [view, dataset, config, run]);

  const runNow = useCallback(() => {
    setView("results");
  }, []);

  // ----- load sample / analyses -----
  const loadSample = useCallback(
    async (t: TestType) => {
      const ds = await excel.openFile(sampleAsFile(t));
      if (ds) {
        replaceConfig(normalizeConfig({ ...defaultConfig(settingsRef.current.defaultAlpha), ...SAMPLE_PRESETS[t] }), false);
        setCurrentAnalysisId(undefined);
        setAnalysisName("");
        setView("builder");
        notify("success", "已載入範例資料並自動設定好欄位，你可以直接查看結果。");
      }
    },
    [excel, notify, replaceConfig],
  );

  const reopenRecent = useCallback(
    async (r: RecentFile) => {
      if (!r.blob) {
        notify("info", `「${r.fileName}」沒有保存在本機（檔案較大或已關閉記錄功能），請重新上載。`);
        setView("data");
        return null;
      }
      const file = new File([r.blob], r.fileName);
      const ds = await excel.openFile(file, { sheet: r.sheetName, headerRow: r.headerRow });
      if (ds) setView("data");
      return ds;
    },
    [excel, notify],
  );

  const loadAnalysis = useCallback(
    async (a: SavedAnalysis) => {
      const cfg = normalizeConfig(a.config);
      const sameFile = excel.dataset?.fileName === a.fileName && excel.dataset.sheetName === a.sheetName && excel.dataset.headerRow === a.headerRow;
      if (!sameFile) {
        const rf = recent.find((r) => r.fileName === a.fileName && r.blob);
        if (rf?.blob) {
          const ds = await excel.openFile(new File([rf.blob], rf.fileName), { sheet: a.sheetName, headerRow: a.headerRow });
          if (!ds) return;
        } else {
          notify("info", `已載入設定「${a.name}」。它使用的 Excel「${a.fileName || "（未記錄）"}」不在本機記錄中，請到「資料」頁上載同一個檔案。`);
          replaceConfig(cfg, false);
          setCurrentAnalysisId(a.id);
          setAnalysisName(a.name);
          setAnalysisDesc(a.description);
          setView("data");
          return;
        }
      }
      replaceConfig(cfg, false);
      setCurrentAnalysisId(a.id);
      setAnalysisName(a.name);
      setAnalysisDesc(a.description);
      setView("builder");
      notify("success", `已載入分析「${a.name}」。`);
    },
    [excel, notify, recent, replaceConfig],
  );

  const saveCurrent = useCallback(
    async (asNew = false) => {
      const ds = excel.dataset;
      const name = analysisName.trim() || `${config.testType} ${new Date().toLocaleDateString("zh-HK")}`;
      const id = await analyses.save({
        id: asNew ? undefined : currentAnalysisId,
        name,
        description: analysisDesc,
        config,
        fileName: ds?.fileName ?? excel.file?.name ?? "",
        sheetName: ds?.sheetName ?? "",
        headerRow: ds?.headerRow ?? 1,
      });
      if (id !== undefined) {
        setCurrentAnalysisId(id);
        setAnalysisName(name);
      }
    },
    [analyses, analysisDesc, analysisName, config, currentAnalysisId, excel.dataset, excel.file],
  );

  const effectiveProgress: Progress | null = progress ?? (stats.running ? { label: "背景計算統計結果…", value: null } : null);

  return {
    view,
    setView,
    settings,
    updateSettings,
    dark,
    progress: effectiveProgress,
    setProgress,
    notices,
    notify,
    dismissNotice,
    recent,
    refreshRecent,
    removeRecent: async (id: number) => {
      try {
        await removeRecentFile(id);
        await refreshRecent();
      } catch (e) {
        notify("error", storageErrorMessage(e, "刪除最近檔案"));
      }
    },
    excel,
    stats,
    analyses,
    config,
    updateConfig,
    replaceConfig,
    resetConfig,
    testAuto,
    setTestAuto,
    selectTest,
    runNow,
    loadSample,
    reopenRecent,
    loadAnalysis,
    saveCurrent,
    currentAnalysisId,
    analysisName,
    setAnalysisName,
    analysisDesc,
    setAnalysisDesc,
  };
}

export type AppContextValue = ReturnType<typeof useAppState>;
const Ctx = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const value = useAppState();
  const memo = useMemo(() => value, [value]);
  return <Ctx.Provider value={memo}>{children}</Ctx.Provider>;
}

export function useApp(): AppContextValue {
  const c = useContext(Ctx);
  if (!c) throw new Error("useApp must be used inside AppProvider");
  return c;
}
