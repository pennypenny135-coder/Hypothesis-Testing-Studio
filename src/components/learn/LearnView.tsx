"use client";

import { useState } from "react";
import type { TestType } from "@/types/statistics";
import { Card, CardBody, CardHeader, Tabs, cn } from "@/components/ui/primitives";
import { CONCEPTS, TEST_LIBRARY, TEST_ORDER } from "@/lib/testLibrary";
import { TestExplanation } from "./TestExplanation";

export function LearnView() {
  const [tab, setTab] = useState<"tests" | "concepts">("tests");
  const [test, setTest] = useState<TestType>("one-sample-t");
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold">📚 學習 Learn</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">用簡單、非技術性的語言了解每個假設檢定與統計概念。</p>
      </div>
      <Tabs
        tabs={[
          { id: "tests", label: "測試庫 Test library" },
          { id: "concepts", label: "統計概念 Concepts" },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "tests" && (
        <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <div className="space-y-1">
            {TEST_ORDER.map((id) => (
              <button
                key={id}
                onClick={() => setTest(id)}
                className={cn(
                  "w-full rounded-lg border px-3 py-2 text-left text-sm",
                  test === id ? "border-indigo-500 bg-indigo-50 font-semibold dark:bg-indigo-950/40" : "border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900",
                )}
              >
                <div>{TEST_LIBRARY[id].nameZh}</div>
                <div className="text-[11px] font-normal text-slate-500">{TEST_LIBRARY[id].nameEn}</div>
              </button>
            ))}
          </div>
          <Card>
            <CardBody>
              <TestExplanation test={test} />
            </CardBody>
          </Card>
        </div>
      )}
      {tab === "concepts" && (
        <div className="space-y-2">
          {CONCEPTS.map((c, i) => (
            <Card key={c.id}>
              <details open={i === 6}>
                <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">{c.title}</summary>
                <div className="space-y-2 border-t border-slate-100 px-4 py-3 text-sm leading-relaxed text-slate-700 dark:border-slate-800 dark:text-slate-300">
                  {c.body.map((p) => (
                    <p key={p}>{p}</p>
                  ))}
                </div>
              </details>
            </Card>
          ))}
          <Card>
            <CardHeader title="範例：如何向老闆解釋結果" />
            <CardBody className="text-sm leading-relaxed">
              「我們用 60 張工單檢驗新流程。平均處理時間為 9.2 分鐘，比目標 10 分鐘短 0.8 分鐘（95% 信賴區間 0.4–1.2 分鐘，p = 0.002，Cohen&apos;s d = 0.5）。這個改善不太可能只是巧合，而且屬於中等大小。建議繼續推行，並每季重新檢查。」
            </CardBody>
          </Card>
        </div>
      )}
    </div>
  );
}
