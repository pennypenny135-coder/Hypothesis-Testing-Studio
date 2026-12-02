import * as XLSX from "xlsx";
import type { AnalysisResult } from "@/types/statistics";
import type { SavedAnalysis } from "@/types/analysis";
import { ALT_LABEL, downloadBlob, fmtDateTime } from "./formatting";

/** Registry of live ECharts instances so charts can be exported as PNG. */
export interface ChartHandle {
  title: string;
  getPng: () => string;
}
const registry = new Map<string, ChartHandle>();
export function registerChart(id: string, h: ChartHandle) {
  registry.set(id, h);
}
export function unregisterChart(id: string) {
  registry.delete(id);
}
export function listCharts(): { id: string; title: string }[] {
  return Array.from(registry.entries()).map(([id, h]) => ({ id, title: h.title }));
}

function safeName(s: string) {
  return s.replace(/[\\/:*?"<>|\s]+/g, "_").slice(0, 60);
}

function dataUrlToBlob(url: string): Blob {
  const [head, b64] = url.split(",");
  const mime = /data:(.*?);/.exec(head)?.[1] ?? "image/png";
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

export async function exportChartPngs(prefix: string, onProgress?: (v: number, label: string) => void): Promise<number> {
  const items = Array.from(registry.entries());
  let i = 0;
  for (const [id, h] of items) {
    onProgress?.(Math.round((i / Math.max(1, items.length)) * 100), `匯出圖表 ${h.title}…`);
    downloadBlob(dataUrlToBlob(h.getPng()), `${safeName(prefix)}_${safeName(id)}.png`);
    i++;
    await new Promise((r) => setTimeout(r, 250));
  }
  onProgress?.(100, "完成");
  return items.length;
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

export async function exportReportXlsx(
  result: AnalysisResult,
  meta: { fileName: string; sheetName: string; headerRow: number },
  onProgress?: (v: number, label: string) => void,
) {
  const wb = XLSX.utils.book_new();
  const step = async (v: number, label: string) => {
    onProgress?.(v, label);
    await tick();
  };
  await step(5, "建立摘要…");
  const h = result.headline;
  const summary: (string | number)[][] = [
    ["Excel Hypothesis Testing Studio — 統計報告"],
    [],
    ["測試名稱 Test", `${result.nameZh} ${result.nameEn}`],
    ["商業問題 Question", result.question],
    ["Excel 檔案", meta.fileName],
    ["Worksheet / Header row", `${meta.sheetName} / ${meta.headerRow}`],
    ["樣本數 Sample size", result.n],
    ["使用資料列 Rows used / filtered", `${result.rowsUsed} / ${result.rowsTotal}`],
    ["顯著水平 Alpha", result.alpha],
    ["對立假設 Alternative", ALT_LABEL[result.alternative]],
    ["檢定統計量 Test statistic", `${h.statLabel} = ${h.statValue}`],
    ["自由度 df", h.df],
    ["p 值 p-value", h.pText],
    ["是否顯著 Significant", h.significant ? "是 Yes" : "否 No"],
    ["結論 Conclusion", result.interpretation.conclusion],
    ["產生時間 Generated", fmtDateTime(result.generatedAt)],
  ];
  const s1 = XLSX.utils.aoa_to_sheet(summary);
  s1["!cols"] = [{ wch: 30 }, { wch: 100 }];
  XLSX.utils.book_append_sheet(wb, s1, "Summary");

  await step(25, "統計結果…");
  const stats: (string | number)[][] = [["項目 Item", "數值 Value", "備註 Note"], ...result.stats.map((s) => [s.label, s.value, s.note ?? ""])];
  for (const t of result.tables) {
    stats.push([], [t.title], t.columns, ...t.rows);
    if (t.note) stats.push([`備註：${t.note}`]);
  }
  const s2 = XLSX.utils.aoa_to_sheet(stats);
  s2["!cols"] = [{ wch: 48 }, { wch: 26 }, { wch: 22 }, { wch: 16 }, { wch: 16 }, { wch: 22 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, s2, "Statistical Results");

  await step(45, "假設檢查…");
  const sev = { info: "Info", warning: "Warning", error: "Error" } as const;
  const s3 = XLSX.utils.aoa_to_sheet([
    ["檢查 Check", "嚴重程度 Severity", "通過 Passed", "統計量 Statistic", "說明 Description", "建議行動 Action", "替代方法 Alternative"],
    ...result.assumptions.map((a) => [a.title, sev[a.severity], a.passed ? "Yes" : "No", a.statistic ?? "", a.description, a.action ?? "", a.alternative ?? ""]),
  ]);
  s3["!cols"] = [{ wch: 40 }, { wch: 12 }, { wch: 10 }, { wch: 50 }, { wch: 70 }, { wch: 50 }, { wch: 40 }];
  XLSX.utils.book_append_sheet(wb, s3, "Assumptions");

  await step(60, "解讀…");
  const it = result.interpretation;
  const s4 = XLSX.utils.aoa_to_sheet([
    ["Plain-language conclusion 白話結論"],
    [it.conclusion],
    [],
    ["商業含義 Business meaning"],
    [it.business],
    [],
    ["注意事項 Cautions"],
    ...it.cautions.map((c) => [c]),
    [],
    ["建議下一步 Next steps"],
    ...it.nextSteps.map((c) => [c]),
  ]);
  s4["!cols"] = [{ wch: 140 }];
  XLSX.utils.book_append_sheet(wb, s4, "Interpretation");

  await step(70, "組別與缺失值…");
  const s5 = XLSX.utils.aoa_to_sheet([
    ["組別 / 條件", "樣本數 n"],
    ...result.groupSizes.map((g) => [g.name, g.n]),
    [],
    ["變數 Variable", "資料列", "缺失 Missing", "無效 Invalid"],
    ...result.missingReport.map((m) => [m.variable, m.total, m.missing, m.invalid]),
  ]);
  s5["!cols"] = [{ wch: 36 }, { wch: 14 }, { wch: 14 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, s5, "Groups & Missing");

  await step(80, "寫入使用的資料…");
  const s6 = XLSX.utils.aoa_to_sheet([result.drill.columns, ...result.drill.rows]);
  XLSX.utils.book_append_sheet(wb, s6, "Data Used");

  await step(90, "分析設定…");
  const cfgRows: (string | number)[][] = [["設定 Setting", "值 Value"], ["config (JSON)", JSON.stringify(result.config)]];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(cfgRows), "Config");

  await step(95, "產生 .xlsx…");
  const out = XLSX.write(wb, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
  downloadBlob(new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${safeName(result.nameEn)}_report.xlsx`);
  onProgress?.(100, "完成");
}

export function exportConfigJson(a: SavedAnalysis | Omit<SavedAnalysis, "id">, fileName?: string) {
  const payload = { app: "Excel Hypothesis Testing Studio", version: 1, analyses: [{ ...a, id: undefined }] };
  downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }), `${safeName(fileName ?? a.name)}.analysis.json`);
}
