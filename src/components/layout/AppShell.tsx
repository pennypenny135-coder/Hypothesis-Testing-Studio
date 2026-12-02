"use client";

import { DndContext, DragOverlay, PointerSensor, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from "@dnd-kit/core";
import { useState, type ReactNode } from "react";
import type { ViewId } from "@/types/analysis";
import type { SlotKey } from "@/types/statistics";
import { useApp } from "@/hooks/useApp";
import { Alert, Badge, Button, Card, CardBody, CardHeader, ProgressBar, cn } from "@/components/ui/primitives";
import { FieldsPanel } from "@/components/excel/FieldsPanel";
import { DataView } from "@/components/excel/DataView";
import { BuilderView } from "@/components/tests/BuilderView";
import { TestSettingsPanel } from "@/components/tests/TestSettingsPanel";
import { ResultsView } from "@/components/results/ResultsView";
import { LearnView } from "@/components/learn/LearnView";
import { DashboardView } from "@/components/views/DashboardView";
import { SavedView } from "@/components/views/SavedView";
import { SettingsView } from "@/components/views/SettingsView";

const NAV: { id: ViewId; label: string; en: string; icon: string }[] = [
  { id: "dashboard", label: "儀表板", en: "Dashboard", icon: "🏠" },
  { id: "data", label: "資料", en: "Data", icon: "📥" },
  { id: "builder", label: "測試建構", en: "Test Builder", icon: "🧪" },
  { id: "results", label: "結果", en: "Results", icon: "📊" },
  { id: "learn", label: "學習", en: "Learn", icon: "📚" },
  { id: "saved", label: "已儲存分析", en: "Saved", icon: "💾" },
  { id: "settings", label: "設定", en: "Settings", icon: "⚙️" },
];

function DataSidePanel() {
  const { excel } = useApp();
  const ds = excel.dataset;
  return (
    <div className="space-y-4 xl:sticky xl:top-20">
      <Card>
        <CardHeader title="ℹ️ 資料摘要 / Summary" />
        <CardBody className="space-y-2 text-sm">
          {ds ? (
            <>
              <div>檔案：<b>{ds.fileName}</b></div>
              <div>Worksheet：<b>{ds.sheetName}</b></div>
              <div>Header row：<b>{ds.headerRow}</b></div>
              <div>資料行數：<b>{ds.rows.length.toLocaleString("en-US")}</b>{ds.truncated && <Badge tone="amber" className="ml-1">已截斷</Badge>}</div>
              <div>欄位數：<b>{ds.columns.length}</b></div>
            </>
          ) : (
            <p className="text-slate-500">尚未載入資料。</p>
          )}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="🎓 小提示 / Tips" />
        <CardBody className="space-y-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <p>• 第一行最好是欄位名稱，之後每行是一筆資料。</p>
          <p>• 數值欄位避免夾雜文字（如「N/A」「約 100」）。</p>
          <p>• 二元欄位請使用 1/0、Yes/No 或 TRUE/FALSE。</p>
          <p>• 日期請統一為 yyyy-mm-dd。</p>
          <p>• 超過 10,000 行時只處理首 10,000 行。</p>
        </CardBody>
      </Card>
      <Alert tone="success" title="🔒 資料私隱">
        所有資料只在你的瀏覽器內處理，不會上傳到任何伺服器。
      </Alert>
    </div>
  );
}

function Toasts() {
  const { notices, dismissNotice } = useApp();
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-[min(92vw,420px)] flex-col gap-2">
      {notices.map((n) => (
        <div key={n.id} className="pointer-events-auto">
          <Alert tone={n.type === "error" ? "error" : n.type === "success" ? "success" : "info"}>
            <div className="flex items-start justify-between gap-2">
              <span>{n.text}</span>
              <button className="text-xs opacity-60 hover:opacity-100" onClick={() => dismissNotice(n.id)} aria-label="關閉">
                ✕
              </button>
            </div>
          </Alert>
        </div>
      ))}
    </div>
  );
}

export function AppShell() {
  const { view, setView, progress, settings, updateSettings, dark, updateConfig, excel } = useApp();
  const [dragging, setDragging] = useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const onDragStart = (e: DragStartEvent) => setDragging((e.active.data.current?.name as string) ?? null);
  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null);
    const over = e.over?.id;
    const name = e.active.data.current?.name as string | undefined;
    if (typeof over === "string" && over.startsWith("slot:") && name) {
      updateConfig({ [over.slice(5) as SlotKey]: name });
    }
  };

  const threeCol = view === "data" || view === "builder" || view === "results";
  let content: ReactNode;
  switch (view) {
    case "dashboard":
      content = <DashboardView />;
      break;
    case "data":
      content = <DataView />;
      break;
    case "builder":
      content = <BuilderView />;
      break;
    case "results":
      content = <ResultsView />;
      break;
    case "learn":
      content = <LearnView />;
      break;
    case "saved":
      content = <SavedView />;
      break;
    default:
      content = <SettingsView />;
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
          <button onClick={() => setView("dashboard")} className="flex items-center gap-2 text-left">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 text-lg text-white">📈</span>
            <span>
              <span className="block text-sm font-bold leading-tight">Excel Hypothesis Testing Studio</span>
              <span className="block text-[11px] leading-tight text-slate-500">Excel 假設檢定工作室 · 資料不離開瀏覽器</span>
            </span>
          </button>
          <nav className="order-3 -mx-1 flex w-full gap-1 overflow-x-auto pb-1 lg:order-none lg:mx-0 lg:ml-4 lg:w-auto lg:flex-1 lg:pb-0" aria-label="主導覽">
            {NAV.map((n) => (
              <button
                key={n.id}
                onClick={() => setView(n.id)}
                aria-current={view === n.id ? "page" : undefined}
                className={cn(
                  "shrink-0 rounded-lg px-3 py-1.5 text-sm transition-colors",
                  view === n.id ? "bg-indigo-600 font-semibold text-white" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
                )}
              >
                <span aria-hidden>{n.icon}</span> {n.label}
                <span className="ml-1 hidden text-[10px] opacity-70 2xl:inline">{n.en}</span>
              </button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {excel.dataset && <Badge tone="violet" className="hidden md:inline-flex">📄 {excel.dataset.fileName}</Badge>}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => updateSettings({ theme: dark ? "light" : "dark" })}
              aria-label="切換亮色／深色模式"
              title="Light / Dark mode"
            >
              {dark ? "☀️ Light" : "🌙 Dark"}
            </Button>
          </div>
        </div>
        {progress && (
          <div className="mx-auto max-w-[1680px] px-4 pb-2">
            <div className="mb-1 text-xs text-slate-600 dark:text-slate-300">
              {progress.label}
              {progress.value !== null ? `（${Math.round(progress.value)}%）` : ""}
            </div>
            <ProgressBar value={progress.value} label={progress.label} />
          </div>
        )}
      </header>

      <main className="mx-auto max-w-[1680px] px-4 py-4">
        <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
          {threeCol ? (
            <div className="grid gap-4 xl:grid-cols-[270px_minmax(0,1fr)_340px]">
              <aside className="order-2 xl:order-none">
                <FieldsPanel />
              </aside>
              <div className="order-1 min-w-0 xl:order-none">{content}</div>
              <aside className="order-3 xl:order-none">{view === "data" ? <DataSidePanel /> : <TestSettingsPanel />}</aside>
            </div>
          ) : (
            <div className="mx-auto max-w-6xl">{content}</div>
          )}
          <DragOverlay>
            {dragging ? <div className="rounded-lg border border-indigo-400 bg-white px-3 py-2 text-sm font-medium shadow-lg dark:bg-slate-800">⠿ {dragging}</div> : null}
          </DragOverlay>
        </DndContext>
      </main>
      <footer className="mx-auto max-w-[1680px] px-4 pb-8 text-center text-xs text-slate-500">
        🔒 所有 Excel 資料、分析設定與統計結果只在你的瀏覽器內處理，不會上傳到任何第三方伺服器。
      </footer>
      <Toasts />
    </div>
  );
}
