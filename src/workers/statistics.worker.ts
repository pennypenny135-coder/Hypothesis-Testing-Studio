/// <reference lib="webworker" />
import type { Dataset } from "@/types/excel";
import type { StatsWorkerRequest, StatsWorkerResponse } from "@/types/statistics";
import { runAnalysis } from "@/lib/statistics/engine";

const ctx = self as unknown as DedicatedWorkerGlobalScope;
let dataset: Dataset | null = null;

function post(m: StatsWorkerResponse) {
  ctx.postMessage(m);
}

ctx.onmessage = (ev: MessageEvent<StatsWorkerRequest>) => {
  const req = ev.data;
  try {
    if (req.type === "setData") {
      dataset = req.dataset;
      post({ id: req.id, type: "ready" });
      return;
    }
    if (!dataset) {
      post({ id: req.id, type: "error", message: "統計 Worker 尚未收到資料。" });
      return;
    }
    post({ id: req.id, type: "result", outcome: runAnalysis(dataset, req.config) });
  } catch (e) {
    post({ id: req.id, type: "error", message: e instanceof Error ? e.message : String(e) });
  }
};

export {};
