"use client";

import { useState } from "react";
import type { AnalysisResult } from "@/types/statistics";
import { useApp } from "@/hooks/useApp";
import { Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, ProgressBar, SimpleTable, StatCard, Tabs } from "@/components/ui/primitives";
import { ChartCard } from "@/components/charts/ChartCard";
import { AssumptionList } from "@/components/assumptions/AssumptionList";
import { VirtualTable } from "@/components/excel/VirtualTable";
import { ExportPanel } from "./ExportPanel";
import { ALT_LABEL, fmtDateTime } from "@/lib/formatting";

type TabId = "summary" | "stats" | "viz" | "assumptions" | "interpretation" | "export";

const TABS: { id: TabId; label: string }[] = [
  { id: "summary", label: "📋 Summary 摘要" },
  { id: "stats", label: "🔢 統計結果" },
  { id: "viz", label: "📊 圖表 Visualisation" },
  { id: "assumptions", label: "🧪 假設檢查" },
  { id: "interpretation", label: "💬 解讀" },
  { id: "export", label: "⬇ 匯出 Export" },
];

function SummaryTab({ r }: { r: AnalysisResult }) {
  const h = r.headline;
  return (
    <div className="space-y-4">
      <Card>
        <CardBody className="space-y-3">
          <div>
            <div className="text-xs text-slate-500">測試 Test</div>
            <h2 className="text-xl font-bold">
              {r.nameZh} <span className="text-base font-normal text-slate-500">{r.nameEn}</span>
            </h2>
          </div>
          <div className="rounded-lg bg-indigo-50 p-3 text-sm dark:bg-indigo-950/40">
            <b>商業問題：</b>
            {r.question}
          </div>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <StatCard label="樣本數 N" value={r.n.toLocaleString("en-US")} sub={`使用 ${r.rowsUsed} / ${r.rowsTotal} 行`} />
            <StatCard label="顯著水平 α" value={r.alpha} sub={r.testType === "one-way-anova" || r.testType === "two-way-anova" || r.testType === "rm-anova" ? "整體檢定" : ALT_LABEL[r.alternative]} />
            <StatCard label={`檢定統計量 ${h.statLabel}`} value={h.statValue} sub={`df = ${h.df}`} />
            <StatCard label="p 值 p-value" value={h.pText} tone={h.significant ? "good" : "neutral"} sub={h.significant ? "p < α：顯著" : "p ≥ α：不顯著"} />
          </div>
          <Alert tone={h.significant ? "success" : "info"} title={h.significant ? "結論：具有統計顯著性" : "結論：未達統計顯著"}>
            {r.interpretation.conclusion}
          </Alert>
        </CardBody>
      </Card>
      {r.warnings.length > 0 && (
        <Alert tone="warning" title="資料提示">
          <ul className="list-disc pl-4">
            {r.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </Alert>
      )}
      <Card>
        <CardHeader title="組別樣本數 / Group sizes" />
        <CardBody>
          <SimpleTable columns={["組別 / 條件", "n"]} rows={r.groupSizes.slice(0, 60).map((g) => [g.name, g.n])} />
        </CardBody>
      </Card>
    </div>
  );
}

function StatsTab({ r }: { r: AnalysisResult }) {
  const [showDrill, setShowDrill] = useState(false);
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="統計結果 / Statistical results" />
        <CardBody>
          <SimpleTable
            columns={["項目", "數值", "備註"]}
            rows={r.stats.map((s) => [<span key="l" className="font-medium">{s.label}</span>, <b key="v">{s.value}</b>, <span key="n" className="text-xs text-slate-500">{s.note ?? ""}</span>])}
          />
        </CardBody>
      </Card>
      {r.tables.map((t) => (
        <Card key={t.title}>
          <CardHeader title={t.title} />
          <CardBody className="space-y-2">
            <SimpleTable columns={t.columns} rows={t.rows} />
            {t.note && <p className="text-xs text-slate-500">{t.note}</p>}
          </CardBody>
        </Card>
      ))}
      <Card>
        <CardHeader
          title="資料明細 Drill-down"
          subtitle={`分析所使用的 ${r.drill.rows.length.toLocaleString("en-US")} 行（virtualized table）`}
          actions={<Button size="sm" onClick={() => setShowDrill((v) => !v)}>{showDrill ? "收起" : "展開明細"}</Button>}
        />
        {showDrill && (
          <CardBody>
            <VirtualTable columns={r.drill.columns} rows={r.drill.rows} height={340} />
          </CardBody>
        )}
      </Card>
    </div>
  );
}

function AssumptionsTab({ r }: { r: AnalysisResult }) {
  const bad = r.assumptions.filter((a) => !a.passed && a.severity !== "info");
  const order = { error: 0, warning: 1, info: 2 } as const;
  const sorted = [...r.assumptions].sort((a, b) => Number(a.passed) - Number(b.passed) || order[a.severity] - order[b.severity]);
  return (
    <div className="space-y-4">
      <Alert tone={bad.some((b) => b.severity === "error") ? "error" : bad.length ? "warning" : "success"} title={bad.length ? `有 ${bad.length} 項假設需要留意` : "所有自動檢查均通過"}>
        嚴重程度：Info = 提示；Warning = 結果可能受影響，建議留意；Error = 無法可靠地進行檢定。
      </Alert>
      <AssumptionList items={sorted} />
      <Card>
        <CardHeader title="缺失值報告 / Missing value report" />
        <CardBody>
          <SimpleTable columns={["變數", "資料列", "缺失 Missing", "無效 Invalid"]} rows={r.missingReport.map((m) => [m.variable, m.total, m.missing, m.invalid])} />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="組別樣本數報告 / Group sample size report" />
        <CardBody>
          <SimpleTable columns={["組別 / 條件", "n"]} rows={r.groupSizes.slice(0, 60).map((g) => [g.name, g.n])} />
        </CardBody>
      </Card>
    </div>
  );
}

function InterpretationTab({ r }: { r: AnalysisResult }) {
  const i = r.interpretation;
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="💬 白話結論 / Plain-language conclusion" />
        <CardBody className="text-sm leading-relaxed">{i.conclusion}</CardBody>
      </Card>
      <Card>
        <CardHeader title="💼 商業含義 / Business meaning" />
        <CardBody className="text-sm leading-relaxed">{i.business}</CardBody>
      </Card>
      <Card>
        <CardHeader title="⚠️ 注意事項 / Cautions" />
        <CardBody>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {i.cautions.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="🚀 建議下一步 / Next steps" />
        <CardBody>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {i.nextSteps.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="📖 如何解讀統計數字" />
        <CardBody className="space-y-2 text-sm leading-relaxed">
          <p>
            <b>p-value</b> 是「如果實際上沒有差異，我們觀察到目前或更極端結果的概率」。如果 p-value &lt; alpha（例如 0.05），我們通常會說結果具有統計顯著性。
          </p>
          <p>但統計顯著不代表效果一定大，所以同時要查看 <b>effect size</b> 和 <b>confidence interval</b>。</p>
        </CardBody>
      </Card>
    </div>
  );
}

export function ResultsView() {
  const { excel, stats, setView, config } = useApp();
  const [tab, setTab] = useState<TabId>("summary");
  const out = stats.outcome;

  if (!excel.dataset) {
    return (
      <EmptyState icon="📊" title="還沒有結果" action={<Button variant="primary" onClick={() => setView("data")}>前往上載 Excel</Button>}>
        請先上載 Excel、在「測試建構」選擇欄位，再回來查看結果。
      </EmptyState>
    );
  }
  if (!out) {
    return (
      <div className="space-y-3">
        <Card>
          <CardBody className="space-y-2">
            <div className="text-sm font-medium">正在背景計算統計結果…（{config.testType}）</div>
            <ProgressBar value={null} label="計算中" />
          </CardBody>
        </Card>
      </div>
    );
  }
  if (!out.ok) {
    return (
      <div className="space-y-3">
        <Alert tone="error" title="目前無法產生結果">
          {out.message}
        </Alert>
        {out.issues.length > 0 && (
          <div className="space-y-2">
            {out.issues.map((i, k) => (
              <Alert key={k} tone={i.severity === "error" ? "error" : i.severity === "warning" ? "warning" : "info"} title={i.message}>
                {i.fix && <>👉 如何修正：{i.fix}</>}
              </Alert>
            ))}
          </div>
        )}
        <Button variant="primary" onClick={() => setView("builder")}>
          ← 回到測試建構修正設定
        </Button>
      </div>
    );
  }
  const r = out.result;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={r.headline.significant ? "green" : "gray"}>{r.headline.significant ? "顯著 Significant" : "不顯著 Not significant"}</Badge>
          <span className="text-xs text-slate-500">更新時間 {fmtDateTime(r.generatedAt)}{stats.running ? "（重新計算中…）" : ""}</span>
          {stats.usingFallback && <Badge tone="amber">Worker 失敗，已改用主執行緒計算</Badge>}
        </div>
        <Button size="sm" onClick={() => setView("builder")}>
          ← 調整設定
        </Button>
      </div>
      <Tabs tabs={TABS} value={tab} onChange={setTab} />
      {tab === "summary" && <SummaryTab r={r} />}
      {tab === "stats" && <StatsTab r={r} />}
      {tab === "viz" && (
        <div className="grid gap-4 lg:grid-cols-2">
          {r.charts.map((c) => (
            <ChartCard key={c.id} spec={c} />
          ))}
        </div>
      )}
      {tab === "assumptions" && <AssumptionsTab r={r} />}
      {tab === "interpretation" && <InterpretationTab r={r} />}
      {tab === "export" && <ExportPanel r={r} />}
    </div>
  );
}
