"use client";

import { useApp } from "@/hooks/useApp";
import { Badge, Button, Card, CardBody, CardHeader, EmptyState } from "@/components/ui/primitives";
import { TEST_LIBRARY, TEST_ORDER } from "@/lib/testLibrary";
import { downloadSample } from "@/lib/sampleFiles";
import { fmtBytes, fmtDateTime, TEST_NAMES } from "@/lib/formatting";

export function DashboardView() {
  const { setView, analyses, recent, loadAnalysis, reopenRecent, loadSample, removeRecent, excel, resetConfig } = useApp();
  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 p-6 text-white shadow-lg md:p-8">
        <h1 className="text-2xl font-extrabold md:text-3xl">上載 Excel，一步步完成假設檢定</h1>
        <p className="mt-2 max-w-2xl text-sm text-indigo-50 md:text-base">
          不需要懂統計、SPSS、R 或 Excel Data Analysis ToolPak。拖入欄位，App 會自動建議合適的檢定，並用簡單的繁體中文解釋結果。
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            size="lg"
            className="!bg-white !text-indigo-700 hover:!bg-indigo-50"
            onClick={() => {
              resetConfig();
              setView("data");
            }}
          >
            ＋ 開始新分析 Start new analysis
          </Button>
          <Button size="lg" className="!border-white/40 !bg-white/10 !text-white hover:!bg-white/20" onClick={() => void loadSample("independent-t")}>
            ✨ 用範例資料試用
          </Button>
          {excel.dataset && (
            <Button size="lg" className="!border-white/40 !bg-white/10 !text-white hover:!bg-white/20" onClick={() => setView("builder")}>
              繼續：{excel.dataset.fileName}
            </Button>
          )}
        </div>
        <p className="mt-4 text-xs text-indigo-100">🔒 純前端 app：Excel 資料、分析設定與統計結果只在你的瀏覽器內處理，不會上傳到任何伺服器。</p>
      </section>

      <Card>
        <CardHeader title="🗺️ 使用流程 / How it works" />
        <CardBody className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["1", "上載 Excel", "選擇 worksheet 與 header row，檢查欄位類型"],
            ["2", "選擇問題／拖入欄位", "App 自動建議合適的測試及檢查資料格式"],
            ["3", "確認設定", "選擇 alpha、對立假設、目標值等"],
            ["4", "查看結果並匯出", "白話解讀、圖表、假設檢查、Excel 報告"],
          ].map(([n, t, d]) => (
            <div key={n} className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/50">
              <div className="mb-1 flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">{n}</div>
              <div className="font-semibold">{t}</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{d}</div>
            </div>
          ))}
        </CardBody>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="🕘 最近分析 / Recent analyses" actions={<Button size="sm" variant="ghost" onClick={() => setView("saved")}>全部 →</Button>} />
          <CardBody className="space-y-2">
            {analyses.items.length === 0 && <p className="text-sm text-slate-500">還沒有儲存的分析。在測試建構頁右側可以儲存分析設定。</p>}
            {analyses.items.slice(0, 5).map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{a.name}</div>
                  <div className="truncate text-xs text-slate-500">{TEST_NAMES[a.testType].zh} · {a.fileName || "未記錄檔案"} · {fmtDateTime(a.updatedAt)}</div>
                </div>
                <Button size="sm" onClick={() => void loadAnalysis(a)}>載入</Button>
              </div>
            ))}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="📁 最近 Excel 檔案 / Recent files" />
          <CardBody className="space-y-2">
            {recent.length === 0 && <p className="text-sm text-slate-500">還沒有最近使用的檔案。檔案只保存在你瀏覽器的 IndexedDB。</p>}
            {recent.slice(0, 5).map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">📄 {r.fileName}</div>
                  <div className="truncate text-xs text-slate-500">{fmtBytes(r.size)} · {r.sheetName} · {fmtDateTime(r.lastOpened)}{!r.blob && " · 需重新上載"}</div>
                </div>
                <div className="flex gap-1">
                  <Button size="sm" onClick={() => void reopenRecent(r)}>開啟</Button>
                  <Button size="sm" variant="ghost" onClick={() => r.id !== undefined && void removeRecent(r.id)} aria-label="移除">✕</Button>
                </div>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="⬇ 下載範例檔案 / Sample Excel files" subtitle="在瀏覽器即時產生，包含 Data、Read Me、Expected Analysis 三張工作表" />
        <CardBody>
          {TEST_ORDER.length === 0 ? (
            <EmptyState title="沒有範例" />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {TEST_ORDER.map((id) => (
                <div key={id} className="flex flex-col rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                  <div className="text-sm font-semibold">{TEST_LIBRARY[id].nameZh}</div>
                  <div className="text-[11px] text-slate-500">{TEST_LIBRARY[id].nameEn}</div>
                  <Badge className="mt-1 w-fit">{TEST_LIBRARY[id].sampleFile}</Badge>
                  <div className="mt-auto flex flex-col gap-1.5 pt-3">
                    <Button size="sm" onClick={() => downloadSample(id)}>⬇ Download Sample Excel</Button>
                    <Button size="sm" variant="ghost" onClick={() => void loadSample(id)}>✨ 直接試用</Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
