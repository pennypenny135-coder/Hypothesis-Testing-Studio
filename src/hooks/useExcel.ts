"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Dataset, ExcelWorkerRequest, ExcelWorkerResponse } from "@/types/excel";

export interface ExcelState {
  file: { name: string; size: number } | null;
  sheetNames: string[];
  sheet: string | null;
  headerRow: number;
  headerAuto: boolean;
  dataset: Dataset | null;
  loading: boolean;
  error: string | null;
  warnings: string[];
  sheetRowCount: number;
}

const INITIAL: ExcelState = {
  file: null,
  sheetNames: [],
  sheet: null,
  headerRow: 1,
  headerAuto: true,
  dataset: null,
  loading: false,
  error: null,
  warnings: [],
  sheetRowCount: 0,
};

type DOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

interface Pending {
  resolve: (r: ExcelWorkerResponse) => void;
  reject: (e: Error) => void;
  onProgress?: (v: number, label: string) => void;
}

export interface UseExcelOptions {
  setProgress: (p: { label: string; value: number | null } | null) => void;
  onOpened?: (info: { file: File; sheetNames: string[]; sheet: string; headerRow: number }) => void;
  onDataset?: (ds: Dataset) => void;
}

export function useExcel(opts: UseExcelOptions) {
  const [state, setState] = useState<ExcelState>(INITIAL);
  const workerRef = useRef<Worker | null>(null);
  const pending = useRef(new Map<number, Pending>());
  const idRef = useRef(1);
  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  });

  useEffect(() => {
    const map = pending.current;
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
      map.clear();
    };
  }, []);

  const getWorker = useCallback((): Worker => {
    if (workerRef.current) return workerRef.current;
    const w = new Worker(new URL("../workers/excelParser.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (ev: MessageEvent<ExcelWorkerResponse>) => {
      const msg = ev.data;
      const p = pending.current.get(msg.id);
      if (!p) return;
      if (msg.type === "progress") {
        p.onProgress?.(msg.value, msg.label);
        return;
      }
      pending.current.delete(msg.id);
      if (msg.type === "error") p.reject(new Error(msg.message));
      else p.resolve(msg);
    };
    w.onerror = () => {
      const err = new Error("Excel 解析 Worker 發生錯誤（Web Worker 失敗）。請重新整理頁面，並確認瀏覽器支援 Web Worker；如檔案很大，請拆分後再試。");
      pending.current.forEach((p) => p.reject(err));
      pending.current.clear();
      workerRef.current?.terminate();
      workerRef.current = null;
    };
    workerRef.current = w;
    return w;
  }, []);

  const call = useCallback(
    (msg: DOmit<ExcelWorkerRequest, "id">, onProgress?: (v: number, l: string) => void, transfer?: Transferable[]) =>
      new Promise<ExcelWorkerResponse>((resolve, reject) => {
        let w: Worker;
        try {
          w = getWorker();
        } catch {
          reject(new Error("無法啟動 Web Worker。請使用較新的瀏覽器（Chrome、Edge、Safari、Firefox）。"));
          return;
        }
        const id = idRef.current++;
        pending.current.set(id, { resolve, reject, onProgress });
        w.postMessage({ ...msg, id } as ExcelWorkerRequest, transfer ?? []);
      }),
    [getWorker],
  );

  const parse = useCallback(
    async (file: { name: string }, sheet: string, headerRow: number | null) => {
      const { setProgress } = optsRef.current;
      setState((s) => ({ ...s, loading: true, error: null }));
      setProgress({ label: "解析 worksheet…", value: 0 });
      try {
        const res = await call({ type: "parse", sheet, headerRow }, (v, label) => setProgress({ label, value: v }));
        if (res.type !== "parsed") throw new Error("解析結果無效");
        const dataset: Dataset = {
          fileName: file.name,
          sheetName: sheet,
          headerRow: res.headerRow,
          columns: res.columns,
          rows: res.rows,
          totalRows: res.totalRows,
          truncated: res.truncated,
          warnings: res.warnings,
        };
        setState((s) => ({
          ...s,
          sheet,
          headerRow: res.headerRow,
          headerAuto: headerRow === null,
          dataset,
          loading: false,
          error: null,
          warnings: res.warnings,
          sheetRowCount: res.sheetRowCount,
        }));
        optsRef.current.onDataset?.(dataset);
        return dataset;
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        setState((s) => ({ ...s, loading: false, error: message, dataset: null }));
        return null;
      } finally {
        setProgress(null);
      }
    },
    [call],
  );

  const openFile = useCallback(
    async (file: File, o?: { sheet?: string; headerRow?: number }) => {
      const { setProgress } = optsRef.current;
      if (!/\.xlsx$/i.test(file.name)) {
        setState({ ...INITIAL, error: `「${file.name}」不是 .xlsx 檔案。目前只支援 .xlsx；如果是 .xls 或 .csv，請用 Excel 另存為 .xlsx 後再上載。` });
        return null;
      }
      if (file.size === 0) {
        setState({ ...INITIAL, error: "檔案大小為 0，是空檔案。請確認檔案內容後重新上載。" });
        return null;
      }
      setState({ ...INITIAL, loading: true, file: { name: file.name, size: file.size } });
      setProgress({ label: "讀取檔案…", value: 0 });
      let buffer: ArrayBuffer;
      try {
        buffer = await file.arrayBuffer();
      } catch {
        setProgress(null);
        setState({ ...INITIAL, error: "瀏覽器記憶體不足或無法讀取檔案。建議把 Excel 拆分成較小的檔案，或刪除不需要的欄位後再試。" });
        return null;
      }
      try {
        const res = await call({ type: "load", buffer }, (v, label) => setProgress({ label, value: v }), [buffer]);
        if (res.type !== "loaded") throw new Error("載入結果無效");
        const sheet = o?.sheet && res.sheetNames.includes(o.sheet) ? o.sheet : res.sheetNames[0];
        setState((s) => ({ ...s, sheetNames: res.sheetNames, sheet }));
        const ds = await parse(file, sheet, o?.headerRow ?? null);
        if (ds) optsRef.current.onOpened?.({ file, sheetNames: res.sheetNames, sheet, headerRow: ds.headerRow });
        return ds;
      } catch (e) {
        setProgress(null);
        setState({ ...INITIAL, error: e instanceof Error ? e.message : String(e) });
        return null;
      }
    },
    [call, parse],
  );

  const selectSheet = useCallback(
    async (sheet: string) => {
      if (!state.file) return;
      const ds = await parse(state.file, sheet, null);
      return ds;
    },
    [parse, state.file],
  );

  const setHeaderRow = useCallback(
    async (row: number | null) => {
      if (!state.file || !state.sheet) return;
      return parse(state.file, state.sheet, row);
    },
    [parse, state.file, state.sheet],
  );

  const reset = useCallback(() => setState(INITIAL), []);

  return { ...state, openFile, selectSheet, setHeaderRow, reset };
}
