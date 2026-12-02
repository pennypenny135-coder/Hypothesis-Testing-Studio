"use client";

import { useDroppable } from "@dnd-kit/core";
import { useMemo } from "react";
import type { SlotKey, TestType } from "@/types/statistics";
import { useApp } from "@/hooks/useApp";
import { Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, Select, SimpleTable, cn } from "@/components/ui/primitives";
import { TEST_LIBRARY, TEST_ORDER } from "@/lib/testLibrary";
import { recommendTest, validateConfig } from "@/lib/validation";
import { TEST_NAMES } from "@/lib/formatting";
import { downloadSample } from "@/lib/sampleFiles";
import { TestExplanation } from "@/components/learn/TestExplanation";

const SLOTS: { key: SlotKey; label: string; hint: string }[] = [
  { key: "outcome", label: "結果變數 Outcome Variable", hint: "要分析的數值欄位（比例檢定則為 1/0 二元欄位）" },
  { key: "group", label: "分組變數 Group Variable", hint: "分類欄位，例如版本、團隊、地區" },
  { key: "factorA", label: "因子 A Factor A", hint: "雙因子 ANOVA 的第一個分類因素" },
  { key: "factorB", label: "因子 B Factor B", hint: "雙因子 ANOVA 的第二個分類因素" },
  { key: "pairingId", label: "配對 ID Pairing ID", hint: "識別同一個對象的欄位，例如員工ID" },
  { key: "before", label: "前測 Before / Condition A", hint: "成對檢定的第一個數值欄位" },
  { key: "after", label: "後測 After / Condition B", hint: "成對檢定的第二個數值欄位" },
  { key: "subjectId", label: "受試者 ID Subject ID", hint: "重複測量中識別同一受試者的欄位" },
  { key: "timeVar", label: "時間／條件 Time / Condition", hint: "重複測量的時間點或條件欄位（3 個或以上）" },
];

function SlotZone({ slot, required }: { slot: (typeof SLOTS)[number]; required: boolean }) {
  const { config, updateConfig, excel } = useApp();
  const { setNodeRef, isOver } = useDroppable({ id: `slot:${slot.key}` });
  const value = config[slot.key];
  const cols = excel.dataset?.columns ?? [];
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "rounded-xl border-2 border-dashed p-3 transition-colors",
        isOver ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40" : value ? "border-indigo-300 bg-white dark:border-indigo-800 dark:bg-slate-900" : "border-slate-300 dark:border-slate-700",
        !required && "opacity-80",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold">{slot.label}</span>
        {required ? <Badge tone="red">必填</Badge> : <Badge>選用</Badge>}
      </div>
      <p className="mb-2 text-[11px] text-slate-500 dark:text-slate-400">{slot.hint}</p>
      <div className="flex gap-2">
        <Select value={value ?? ""} onChange={(e) => updateConfig({ [slot.key]: e.target.value || null })} aria-label={slot.label}>
          <option value="">（拖入欄位或在此選擇）</option>
          {cols.map((c) => (
            <option key={c.index} value={c.name}>
              {c.letter} · {c.name}（{c.type}）
            </option>
          ))}
        </Select>
        {value && (
          <Button size="sm" variant="ghost" onClick={() => updateConfig({ [slot.key]: null })} aria-label="清除">
            ✕
          </Button>
        )}
      </div>
    </div>
  );
}

export function BuilderView() {
  const { excel, config, selectTest, testAuto, setTestAuto, setView, loadSample, resetConfig } = useApp();
  const ds = excel.dataset;
  const t = config.testType;
  const doc = TEST_LIBRARY[t];
  const rec = useMemo(() => recommendTest(ds, config), [ds, config]);
  const ready = useMemo(() => validateConfig(ds, config), [ds, config]);

  if (!ds) {
    return (
      <EmptyState
        icon="🧪"
        title="先上載 Excel 資料"
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="primary" onClick={() => setView("data")}>
              前往上載 Excel
            </Button>
            <Button onClick={() => void loadSample("independent-t")}>用範例資料試用</Button>
          </div>
        }
      >
        載入資料後，你可以選擇分析問題或直接把欄位拖進來，App 會自動建議合適的假設檢定。
      </EmptyState>
    );
  }

  const required = new Set(doc.requiredSlots);
  const primary = SLOTS.filter((s) => required.has(s.key));
  const others = SLOTS.filter((s) => !required.has(s.key));
  const mismatch = rec.testType && rec.testType !== t;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title="① 選擇分析問題 / Analysis question"
          subtitle="不知道用哪一種檢定？選擇你的問題，或直接在下面拖入欄位讓 App 自動建議。"
          actions={
            <Button size="sm" variant={testAuto ? "primary" : "secondary"} onClick={() => setTestAuto(!testAuto)}>
              🤖 {testAuto ? "自動建議中" : "啟用自動建議"}
            </Button>
          }
        />
        <CardBody className="grid gap-2 sm:grid-cols-2 2xl:grid-cols-4">
          {TEST_ORDER.map((id) => (
            <button
              key={id}
              onClick={() => selectTest(id as TestType)}
              className={cn(
                "rounded-lg border p-3 text-left transition-colors",
                t === id ? "border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500 dark:bg-indigo-950/40" : "border-slate-200 hover:border-indigo-300 dark:border-slate-700",
              )}
            >
              <div className="text-sm font-semibold">{TEST_LIBRARY[id].ask}</div>
              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {TEST_NAMES[id].zh} · {TEST_NAMES[id].en}
              </div>
            </button>
          ))}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="② 拖放欄位 / Drag & drop fields"
          subtitle={`目前測試：${doc.nameZh} ${doc.nameEn}（需要：${doc.needs}）`}
          actions={
            <Button size="sm" variant="ghost" onClick={resetConfig}>
              ↺ 重設
            </Button>
          }
        />
        <CardBody className="space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            {primary.map((s) => (
              <SlotZone key={s.key} slot={s} required />
            ))}
          </div>
          <details className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
            <summary className="cursor-pointer text-sm font-medium">其他欄位位置（用於自動建議其他測試）</summary>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {others.map((s) => (
                <SlotZone key={s.key} slot={s} required={false} />
              ))}
            </div>
          </details>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="③ 測試建議與資料檢查 / Recommendation & readiness" />
        <CardBody className="space-y-3">
          <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/50">
            <div className="text-xs text-slate-500">建議的測試 Suggested test</div>
            <div className="text-lg font-bold">{rec.testType ? `${TEST_NAMES[rec.testType].zh} ${TEST_NAMES[rec.testType].en}` : "—"}</div>
            <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
              <b>原因：</b>
              {rec.reason}
            </p>
            {rec.matched.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {rec.matched.map((m) => (
                  <Badge key={m} tone="violet">
                    ✓ {m}
                  </Badge>
                ))}
              </div>
            )}
            {mismatch && rec.testType && (
              <div className="mt-2">
                <Alert tone="warning" title={`你目前選擇的是「${TEST_NAMES[t].zh}」，但欄位結構較符合「${TEST_NAMES[rec.testType].zh}」`}>
                  <Button size="sm" className="mt-1" onClick={() => selectTest(rec.testType as TestType)}>
                    採用建議的測試
                  </Button>
                </Alert>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={ready.ok ? "green" : "red"}>{ready.ok ? "✔ 資料符合要求，可以執行" : "✘ 尚不能執行"}</Badge>
            <Badge tone={ready.missingTotal > 0 ? "amber" : "gray"}>缺失值 {ready.missingTotal}</Badge>
            <Badge>使用資料 {ready.rowsUsed} 筆</Badge>
          </div>

          {ready.groupSizes.length > 0 && (
            <SimpleTable columns={["組別 / 條件 Group", "樣本數 n"]} rows={ready.groupSizes.slice(0, 40).map((g) => [g.name, g.n])} />
          )}

          <div className="space-y-2">
            {ready.issues.map((i, k) => (
              <Alert key={k} tone={i.severity === "error" ? "error" : i.severity === "warning" ? "warning" : "info"} title={i.message}>
                {i.fix && <span>👉 如何修正：{i.fix}</span>}
              </Alert>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="primary" size="lg" disabled={!ready.ok} onClick={() => setView("results")}>
              ▶ 執行分析 / Run analysis
            </Button>
            <Button size="lg" onClick={() => downloadSample(t)}>
              ⬇ Download Sample Excel
            </Button>
            <Button size="lg" onClick={() => void loadSample(t)}>
              ✨ 載入此測試的範例資料
            </Button>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="④ 測試解說 / Learn" subtitle={`${doc.nameZh}（${doc.sampleFile}）`} />
        <CardBody>
          <details open>
            <summary className="cursor-pointer text-sm font-medium">展開／收起完整解說</summary>
            <div className="mt-3">
              <TestExplanation test={t} />
            </div>
          </details>
        </CardBody>
      </Card>
    </div>
  );
}
