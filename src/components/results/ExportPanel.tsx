"use client";

import type { AnalysisResult } from "@/types/statistics";
import { useApp } from "@/hooks/useApp";
import { Button, Card, CardBody, CardHeader } from "@/components/ui/primitives";
import { exportConfigJson, exportReportXlsx } from "@/lib/export";
import { exportAllChartPngs } from "@/components/charts/exportPng";

export function ExportPanel({ r }: { r: AnalysisResult }) {
  const { excel, setProgress, notify, settings, analysisName, analysisDesc } = useApp();
  const ds = excel.dataset;
  const prefix = r.nameEn.replace(/\s+/g, "_");

  const excelReport = async () => {
    try {
      setProgress({ label: "準備匯出 Excel 報告…", value: 0 });
      await exportReportXlsx(r, { fileName: ds?.fileName ?? "", sheetName: ds?.sheetName ?? "", headerRow: ds?.headerRow ?? 1 }, (v, label) => setProgress({ label, value: v }));
      notify("success", "已匯出 Excel 報告。");
    } catch (e) {
      notify("error", `匯出 Excel 報告失敗：${e instanceof Error ? e.message : String(e)}。請重試，或減少欄位／資料量。`);
    } finally {
      setProgress(null);
    }
  };
  const pngs = async () => {
    try {
      setProgress({ label: "產生圖表 PNG…", value: 0 });
      const n = await exportAllChartPngs(r.charts, settings.chartStyle, prefix, (v, label) => setProgress({ label, value: v }));
      notify("success", `已匯出 ${n} 張圖表 PNG（如瀏覽器詢問，請允許多檔案下載）。`);
    } catch {
      notify("error", "匯出圖表 PNG 失敗，請重新整理頁面後再試。");
    } finally {
      setProgress(null);
    }
  };
  const json = () =>
    exportConfigJson({
      name: analysisName || `${r.nameEn} analysis`,
      description: analysisDesc,
      testType: r.testType,
      fileName: ds?.fileName ?? "",
      sheetName: ds?.sheetName ?? "",
      headerRow: ds?.headerRow ?? 1,
      config: r.config,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Card>
        <CardHeader title="📗 Excel 報告" subtitle="包含摘要、統計結果、假設檢查、解讀、使用的資料" />
        <CardBody>
          <Button variant="primary" className="w-full" onClick={excelReport}>
            下載 .xlsx 報告
          </Button>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="🖼️ 圖表 PNG" subtitle={`共 ${r.charts.length} 張圖表`} />
        <CardBody>
          <Button variant="primary" className="w-full" onClick={pngs}>
            下載全部圖表 PNG
          </Button>
          <p className="mt-2 text-xs text-slate-500">也可以在「圖表」頁每張圖的右上角單獨下載。</p>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="🧾 分析設定 JSON" subtitle="Analysis configuration" />
        <CardBody>
          <Button variant="primary" className="w-full" onClick={json}>
            下載設定 JSON
          </Button>
          <p className="mt-2 text-xs text-slate-500">可在「已儲存分析」或「設定」頁匯入，重現相同分析。</p>
        </CardBody>
      </Card>
    </div>
  );
}
