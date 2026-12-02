"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Dataset } from "@/types/excel";
import type { AnalysisConfig, AnalysisOutcome, StatsWorkerRequest, StatsWorkerResponse } from "@/types/statistics";
import { runAnalysis } from "@/lib/statistics/engine";

type DOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

export function useStatistics(dataset: Dataset | null) {
  const [outcome, setOutcome] = useState<AnalysisOutcome | null>(null);
  const [running, setRunning] = useState(false);
  const [usingFallback, setUsingFallback] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const readyRef = useRef<Promise<void> | null>(null);
  const idRef = useRef(1);
  const latest = useRef(0);
  const waiting = useRef(new Map<number, (m: StatsWorkerResponse) => void>());
  const dsRef = useRef<Dataset | null>(dataset);

  const killWorker = useCallback(() => {
    workerRef.current?.terminate();
    workerRef.current = null;
    readyRef.current = null;
    waiting.current.clear();
  }, []);

  const send = useCallback((msg: DOmit<StatsWorkerRequest, "id">) => {
    return new Promise<StatsWorkerResponse>((resolve, reject) => {
      const w = workerRef.current;
      if (!w) return reject(new Error("no worker"));
      const id = idRef.current++;
      waiting.current.set(id, resolve);
      w.postMessage({ ...msg, id } as StatsWorkerRequest);
    });
  }, []);

  const ensureWorker = useCallback(async () => {
    if (readyRef.current) return readyRef.current;
    const ds = dsRef.current;
    if (!ds) throw new Error("no dataset");
    const w = new Worker(new URL("../workers/statistics.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (ev: MessageEvent<StatsWorkerResponse>) => {
      const cb = waiting.current.get(ev.data.id);
      if (cb) {
        waiting.current.delete(ev.data.id);
        cb(ev.data);
      }
    };
    w.onerror = () => {
      waiting.current.forEach((cb, id) => cb({ id, type: "error", message: "Worker crashed" }));
      killWorker();
    };
    workerRef.current = w;
    readyRef.current = send({ type: "setData", dataset: ds }).then(() => undefined);
    return readyRef.current;
  }, [killWorker, send]);

  useEffect(() => {
    dsRef.current = dataset;
    killWorker();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOutcome(null);
  }, [dataset, killWorker]);

  useEffect(() => () => killWorker(), [killWorker]);

  const run = useCallback(
    async (config: AnalysisConfig) => {
      const ds = dsRef.current;
      if (!ds) {
        setOutcome({ ok: false, message: "尚未載入 Excel 資料，請先到「資料」頁上載檔案。", issues: [] });
        return;
      }
      const my = ++latest.current;
      setRunning(true);
      try {
        let out: AnalysisOutcome | null = null;
        try {
          await ensureWorker();
          const res = await send({ type: "run", config });
          if (res.type === "result") out = res.outcome;
          else throw new Error(res.type === "error" ? res.message : "unexpected");
        } catch {
          // Web Worker failed → fall back to main thread so the user still gets a result
          setUsingFallback(true);
          killWorker();
          await new Promise((r) => setTimeout(r, 0));
          out = runAnalysis(ds, config);
        }
        if (my === latest.current) setOutcome(out);
      } catch (e) {
        if (my === latest.current) {
          setOutcome({ ok: false, message: `統計計算失敗：${e instanceof Error ? e.message : String(e)}。請檢查欄位選擇與資料格式。`, issues: [] });
        }
      } finally {
        if (my === latest.current) setRunning(false);
      }
    },
    [ensureWorker, killWorker, send],
  );

  const clear = useCallback(() => {
    latest.current++;
    setOutcome(null);
    setRunning(false);
  }, []);

  return { outcome, running, run, clear, usingFallback };
}
