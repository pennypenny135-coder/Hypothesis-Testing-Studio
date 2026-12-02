"use client";

import { useMemo, useState } from "react";
import { useApp } from "@/hooks/useApp";
import type { Alternative, FilterOp, TestType } from "@/types/statistics";
import { Alert, Badge, Button, Card, CardBody, CardHeader, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { TEST_NAMES, ALT_LABEL } from "@/lib/formatting";
import { TEST_ORDER } from "@/lib/testLibrary";
import { applyFilters, cellOf, findCol, sortedLevels } from "@/lib/validation";
import { isEmptyCell, levelLabel } from "@/lib/excel";
import { exportConfigJson } from "@/lib/export";
import { AssumptionList } from "@/components/assumptions/AssumptionList";

const ONE_SIDED: TestType[] = ["one-sample-t", "paired-t", "one-sample-z", "independent-t", "two-proportion-z"];
const OPS: { v: FilterOp; l: string }[] = [
  { v: "eq", l: "等於 =" },
  { v: "neq", l: "不等於 ≠" },
  { v: "gt", l: "大於 >" },
  { v: "gte", l: "大於或等於 ≥" },
  { v: "lt", l: "小於 <" },
  { v: "lte", l: "小於或等於 ≤" },
  { v: "contains", l: "包含" },
];

function numOrNull(s: string): number | null {
  if (s.trim() === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function TestSettingsPanel() {
  const { config, updateConfig, excel, selectTest, testAuto, setTestAuto, view, analysisName, setAnalysisName, analysisDesc, setAnalysisDesc, saveCurrent, currentAnalysisId, settings, stats } = useApp();
  const ds = excel.dataset;
  const t = config.testType;
  const [newFilter, setNewFilter] = useState<{ column: string; op: FilterOp; value: string }>({ column: "", op: "eq", value: "" });

  const groupLevels = useMemo(() => {
    const col = findCol(ds, config.group);
    if (!ds || !col) return [];
    const idx = applyFilters(ds, config.filters);
    const s = new Set<string>();
    for (const r of idx) {
      const v = cellOf(ds, r, col);
      if (!isEmptyCell(v)) s.add(levelLabel(v));
    }
    return sortedLevels(s);
  }, [ds, config.group, config.filters]);

  const outcomeBinary = findCol(ds, config.outcome)?.type === "Binary";
  const showProp = t === "two-proportion-z" || (t === "one-sample-z" && config.zMode === "proportion");
  const result = stats.outcome && stats.outcome.ok ? stats.outcome.result : null;

  return (
    <div className="space-y-4 xl:sticky xl:top-20">
      <Card>
        <CardHeader title="⚙️ 測試設定 / Test settings" />
        <CardBody className="space-y-3">
          <Field label="選擇測試 Select Test">
            <Select value={t} onChange={(e) => selectTest(e.target.value as TestType)}>
              {TEST_ORDER.map((id) => (
                <option key={id} value={id}>
                  {TEST_NAMES[id].zh} {TEST_NAMES[id].en}
                </option>
              ))}
            </Select>
          </Field>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <input type="checkbox" checked={testAuto} onChange={(e) => setTestAuto(e.target.checked)} />
            根據欄位自動建議測試 (Auto-recommend)
          </label>

          <div className="grid grid-cols-2 gap-3">
            <Field label="顯著水平 Alpha">
              <Select value={String(config.alpha)} onChange={(e) => updateConfig({ alpha: Number(e.target.value) })}>
                <option value="0.05">0.05</option>
                <option value="0.01">0.01</option>
                <option value="0.1">0.10</option>
              </Select>
            </Field>
            {ONE_SIDED.includes(t) ? (
              <Field label="對立假設 Alternative">
                <Select value={config.alternative} onChange={(e) => updateConfig({ alternative: e.target.value as Alternative })}>
                  {(Object.keys(ALT_LABEL) as Alternative[]).map((a) => (
                    <option key={a} value={a}>
                      {ALT_LABEL[a]}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : (
              <Field label="對立假設">
                <div className="rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-500 dark:border-slate-700">此測試為整體（雙尾）檢定</div>
              </Field>
            )}
          </div>

          {(t === "one-sample-t" || t === "one-sample-z") && (
            <>
              {t === "one-sample-z" && (
                <Field label="Z 檢定類型 Test type">
                  <Select value={config.zMode} onChange={(e) => updateConfig({ zMode: e.target.value as "mean" | "proportion" })}>
                    <option value="mean">Mean Z-test（平均數）</option>
                    <option value="proportion">Proportion Z-test（比例）</option>
                  </Select>
                </Field>
              )}
              <Field
                label={showProp ? "目標比例 Target proportion" : "目標值 Target value"}
                hint={showProp ? "例如 5% 請輸入 0.05" : "要比較的已知數值，例如 10"}
              >
                <Input type="number" step="any" value={config.targetValue ?? ""} onChange={(e) => updateConfig({ targetValue: numOrNull(e.target.value) })} placeholder={showProp ? "0.05" : "10"} />
              </Field>
              {t === "one-sample-z" && config.zMode === "mean" && (
                <Field label="已知母體標準差 Population SD (σ)" hint="必須大於 0；如果不知道，請改用 One-sample t-test">
                  <Input type="number" step="any" min={0} value={config.popSd ?? ""} onChange={(e) => updateConfig({ popSd: numOrNull(e.target.value) })} placeholder="100" />
                </Field>
              )}
            </>
          )}

          {(t === "independent-t" || t === "two-proportion-z") && groupLevels.length > 2 && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Group 1">
                <Select value={config.group1 ?? ""} onChange={(e) => updateConfig({ group1: e.target.value || null })}>
                  <option value="">（請選擇）</option>
                  {groupLevels.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Group 2">
                <Select value={config.group2 ?? ""} onChange={(e) => updateConfig({ group2: e.target.value || null })}>
                  <option value="">（請選擇）</option>
                  {groupLevels.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          )}
          {(t === "independent-t" || t === "two-proportion-z") && groupLevels.length === 2 && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Group 1（先）">
                <Select value={config.group1 ?? groupLevels[0]} onChange={(e) => updateConfig({ group1: e.target.value, group2: groupLevels.find((g) => g !== e.target.value) ?? null })}>
                  {groupLevels.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Group 2（後）">
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">{groupLevels.find((g) => g !== (config.group1 ?? groupLevels[0]))}</div>
              </Field>
            </div>
          )}

          {t === "independent-t" && (
            <Field label="方法 Equal variance assumption" hint="Welch 不要求兩組變異數相等，通常更安全">
              <Select value={config.equalVar} onChange={(e) => updateConfig({ equalVar: e.target.value as "welch" | "student" })}>
                <option value="welch">Welch&apos;s t-test（不假設變異數相等）</option>
                <option value="student">Student&apos;s t-test（假設變異數相等）</option>
              </Select>
            </Field>
          )}
          {showProp && (
            <Field label="成功值 Success value" hint={outcomeBinary ? undefined : "二元欄位才適用"}>
              <Select value={config.successValue} onChange={(e) => updateConfig({ successValue: e.target.value as "1" | "0" })}>
                <option value="1">1 / Yes / TRUE（預設）</option>
                <option value="0">0 / No / FALSE</option>
              </Select>
            </Field>
          )}
          {t === "two-way-anova" && (
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={config.includeInteraction} onChange={(e) => updateConfig({ includeInteraction: e.target.checked })} />
              包含交互作用 Interaction effect (A × B)
            </label>
          )}
          {t === "rm-anova" && (
            <Field label="球形性校正 Sphericity correction">
              <Select value={config.sphericityCorrection} onChange={(e) => updateConfig({ sphericityCorrection: e.target.value as "auto" | "gg" | "none" })}>
                <option value="auto">自動：Mauchly 顯著時使用 Greenhouse-Geisser</option>
                <option value="gg">一律使用 Greenhouse-Geisser</option>
                <option value="none">不校正</option>
              </Select>
            </Field>
          )}
          {t === "one-way-anova" && <p className="rounded-md bg-slate-50 p-2 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">事後比較：ANOVA 後自動提供 Tukey HSD。</p>}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="🔎 篩選條件 / Filters" subtitle="只分析符合條件的資料列" />
        <CardBody className="space-y-2">
          {config.filters.map((f) => (
            <div key={f.id} className="flex items-center justify-between gap-2 rounded-md bg-slate-50 px-2 py-1.5 text-xs dark:bg-slate-800">
              <span className="min-w-0 truncate">
                {f.column} {OPS.find((o) => o.v === f.op)?.l} {f.value}
              </span>
              <button className="text-rose-600" onClick={() => updateConfig({ filters: config.filters.filter((x) => x.id !== f.id) })} aria-label="移除篩選">
                ✕
              </button>
            </div>
          ))}
          {ds && (
            <div className="space-y-2">
              <Select value={newFilter.column} onChange={(e) => setNewFilter({ ...newFilter, column: e.target.value })}>
                <option value="">選擇欄位…</option>
                {ds.columns.map((c) => (
                  <option key={c.index} value={c.name}>
                    {c.letter} · {c.name}
                  </option>
                ))}
              </Select>
              <div className="flex gap-2">
                <Select value={newFilter.op} onChange={(e) => setNewFilter({ ...newFilter, op: e.target.value as FilterOp })}>
                  {OPS.map((o) => (
                    <option key={o.v} value={o.v}>
                      {o.l}
                    </option>
                  ))}
                </Select>
                <Input value={newFilter.value} onChange={(e) => setNewFilter({ ...newFilter, value: e.target.value })} placeholder="值" />
              </div>
              <Button
                size="sm"
                className="w-full"
                disabled={!newFilter.column || newFilter.value.trim() === ""}
                onClick={() => {
                  updateConfig({ filters: [...config.filters, { id: `${Date.now()}`, ...newFilter }] });
                  setNewFilter({ column: "", op: "eq", value: "" });
                }}
              >
                ＋ 新增篩選
              </Button>
            </div>
          )}
          {!ds && <p className="text-xs text-slate-500">載入資料後可新增篩選。</p>}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="🧪 假設檢查設定 / Assumption checks" />
        <CardBody className="space-y-2 text-sm">
          {(
            [
              ["runNormality", "常態性 Shapiro-Wilk"],
              ["runLevene", "變異數同質性 Levene"],
              ["runOutliers", "離群值 IQR"],
            ] as const
          ).map(([k, l]) => (
            <label key={k} className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={config.assumptions[k]} onChange={(e) => updateConfig({ assumptions: { ...config.assumptions, [k]: e.target.checked } })} />
              {l}
            </label>
          ))}
          <div className="grid grid-cols-2 gap-3">
            <Field label="檢查 α">
              <Select value={String(config.assumptions.normalityAlpha)} onChange={(e) => updateConfig({ assumptions: { ...config.assumptions, normalityAlpha: Number(e.target.value), leveneAlpha: Number(e.target.value) } })}>
                <option value="0.05">0.05</option>
                <option value="0.01">0.01</option>
                <option value="0.1">0.10</option>
              </Select>
            </Field>
            <Field label="IQR 倍數">
              <Select value={String(config.assumptions.outlierMultiplier)} onChange={(e) => updateConfig({ assumptions: { ...config.assumptions, outlierMultiplier: Number(e.target.value) } })}>
                <option value="1.5">1.5（標準）</option>
                <option value="3">3（極端值）</option>
              </Select>
            </Field>
          </div>
        </CardBody>
      </Card>

      {view === "results" && result && (
        <Card>
          <CardHeader title="📌 快速摘要 / Quick summary" />
          <CardBody className="space-y-3">
            <Alert tone={result.headline.significant ? "success" : "info"}>
              <span className="text-xs">{result.interpretation.conclusion}</span>
            </Alert>
            <div className="flex flex-wrap gap-1.5">
              <Badge tone="red">Error {result.assumptions.filter((a) => a.severity === "error").length}</Badge>
              <Badge tone="amber">Warning {result.assumptions.filter((a) => a.severity === "warning" && !a.passed).length}</Badge>
              <Badge tone="green">Pass {result.assumptions.filter((a) => a.passed).length}</Badge>
            </div>
            <AssumptionList items={result.assumptions.filter((a) => !a.passed).slice(0, 3)} compact />
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader title="💾 儲存分析 / Save analysis" subtitle={currentAnalysisId ? "目前是已儲存的分析（會更新）" : "尚未儲存"} />
        <CardBody className="space-y-2">
          <Field label="分析名稱 Name">
            <Input value={analysisName} onChange={(e) => setAnalysisName(e.target.value)} placeholder="例如：Q3 A/B 測試" />
          </Field>
          <Field label="描述 Description">
            <Textarea rows={2} value={analysisDesc} onChange={(e) => setAnalysisDesc(e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" size="sm" onClick={() => void saveCurrent(false)}>
              {currentAnalysisId ? "更新" : "儲存"}
            </Button>
            {currentAnalysisId && (
              <Button size="sm" onClick={() => void saveCurrent(true)}>
                另存新檔
              </Button>
            )}
            <Button
              size="sm"
              onClick={() =>
                exportConfigJson({
                  name: analysisName || "analysis",
                  description: analysisDesc,
                  testType: config.testType,
                  fileName: ds?.fileName ?? "",
                  sheetName: ds?.sheetName ?? "",
                  headerRow: ds?.headerRow ?? 1,
                  config,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                })
              }
            >
              匯出 JSON
            </Button>
          </div>
          <p className="text-[11px] text-slate-500">預設 alpha：{settings.defaultAlpha}（可在設定頁更改）。設定儲存在你瀏覽器的 IndexedDB，不會上傳。</p>
        </CardBody>
      </Card>
    </div>
  );
}
