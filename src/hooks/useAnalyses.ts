"use client";

import { useCallback, useEffect, useState } from "react";
import type { SavedAnalysis } from "@/types/analysis";
import type { AnalysisConfig } from "@/types/statistics";
import { listAnalyses, parseAnalysesJson, putAnalysis, removeAnalysis, serializeAnalyses, storageErrorMessage } from "@/lib/storage";
import { downloadBlob } from "@/lib/formatting";

export function useAnalyses(notify: (type: "success" | "error" | "info", text: string) => void) {
  const [items, setItems] = useState<SavedAnalysis[]>([]);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setItems(await listAnalyses());
    } catch (e) {
      notify("error", storageErrorMessage(e, "讀取"));
    } finally {
      setLoaded(true);
    }
  }, [notify]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const save = useCallback(
    async (input: { id?: number; name: string; description: string; config: AnalysisConfig; fileName: string; sheetName: string; headerRow: number }) => {
      try {
        const now = new Date().toISOString();
        const existing = input.id !== undefined ? items.find((i) => i.id === input.id) : undefined;
        const rec: SavedAnalysis = {
          id: existing?.id,
          name: input.name.trim() || "未命名分析",
          description: input.description,
          testType: input.config.testType,
          fileName: input.fileName,
          sheetName: input.sheetName,
          headerRow: input.headerRow,
          config: input.config,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        };
        const id = await putAnalysis(rec);
        await refresh();
        notify("success", `已儲存分析「${rec.name}」。`);
        return id;
      } catch (e) {
        notify("error", storageErrorMessage(e, "儲存"));
        return undefined;
      }
    },
    [items, notify, refresh],
  );

  const rename = useCallback(
    async (a: SavedAnalysis, name: string) => {
      try {
        await putAnalysis({ ...a, name: name.trim() || a.name, updatedAt: new Date().toISOString() });
        await refresh();
      } catch (e) {
        notify("error", storageErrorMessage(e, "重新命名"));
      }
    },
    [notify, refresh],
  );

  const duplicate = useCallback(
    async (a: SavedAnalysis) => {
      try {
        const now = new Date().toISOString();
        await putAnalysis({ ...a, id: undefined, name: `${a.name}（副本）`, createdAt: now, updatedAt: now });
        await refresh();
        notify("success", "已複製分析設定。");
      } catch (e) {
        notify("error", storageErrorMessage(e, "複製"));
      }
    },
    [notify, refresh],
  );

  const remove = useCallback(
    async (a: SavedAnalysis) => {
      try {
        if (a.id !== undefined) await removeAnalysis(a.id);
        await refresh();
        notify("info", `已刪除「${a.name}」。`);
      } catch (e) {
        notify("error", storageErrorMessage(e, "刪除"));
      }
    },
    [notify, refresh],
  );

  const importJson = useCallback(
    async (text: string) => {
      try {
        const list = parseAnalysesJson(text);
        for (const a of list) await putAnalysis(a);
        await refresh();
        notify("success", `已匯入 ${list.length} 個分析設定。`);
      } catch (e) {
        notify("error", e instanceof Error && !/IndexedDB|Dexie/.test(e.name + e.message) ? e.message : storageErrorMessage(e, "匯入"));
      }
    },
    [notify, refresh],
  );

  const exportAll = useCallback(() => {
    downloadBlob(new Blob([serializeAnalyses(items)], { type: "application/json" }), "analysis_configurations.json");
  }, [items]);

  return { items, loaded, refresh, save, rename, duplicate, remove, importJson, exportAll };
}
