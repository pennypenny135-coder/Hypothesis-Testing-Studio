"use client";

import type { ReactNode } from "react";
import type { TestType } from "@/types/statistics";
import { TEST_LIBRARY } from "@/lib/testLibrary";
import { downloadSample } from "@/lib/sampleFiles";
import { Badge, Button, SimpleTable } from "@/components/ui/primitives";

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h4 className="mb-1 text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h4>
      <div className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">{children}</div>
    </div>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="list-disc space-y-0.5 pl-5">
      {items.map((i) => (
        <li key={i}>{i}</li>
      ))}
    </ul>
  );
}

export function TestExplanation({ test, showDownload = true }: { test: TestType; showDownload?: boolean }) {
  const d = TEST_LIBRARY[test];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-bold">
          {d.nameZh} <span className="font-normal text-slate-500">{d.nameEn}</span>
        </h3>
        <Badge tone="violet">{d.needs}</Badge>
        {showDownload && (
          <Button size="sm" variant="primary" onClick={() => downloadSample(test)}>
            ⬇ Download Sample Excel
          </Button>
        )}
      </div>
      <Block title="1. 這個 test 是什麼？ What is it?">{d.what}</Block>
      <Block title="2. 什麼時候使用？ When to use">
        <List items={d.whenToUse} />
      </Block>
      <Block title="3. 它回答什麼商業問題？ Business questions">
        <List items={d.businessQuestions} />
      </Block>
      <Block title="4. 需要什麼資料格式？ Data format">
        <p className="mb-2">{d.dataFormat}</p>
        <SimpleTable columns={d.example[0]} rows={d.example.slice(1)} />
        <p className="mb-1 mt-3 text-xs font-semibold text-slate-500">欄位說明</p>
        <SimpleTable columns={["欄位", "意義", "資料類型", "必填"]} rows={d.columns.map((c) => [c.name, c.meaning, c.type, c.required])} />
        <p className="mt-2 text-xs text-slate-500">建議樣本數：{d.recommendedN}</p>
      </Block>
      <div className="grid gap-3 sm:grid-cols-2">
        <Block title="5. 虛無假設 Null hypothesis (H₀)">{d.h0}</Block>
        <Block title="6. 對立假設 Alternative hypothesis (H₁)">{d.h1}</Block>
      </div>
      <Block title="7–10. p-value、顯著性、信賴區間、效應量">
        <p>
          <b>p-value</b>：如果實際上沒有差異，我們觀察到目前或更極端結果的概率。若 p-value &lt; alpha（例如 0.05），結果具有<b>統計顯著性 (statistically significant)</b>。
          <b>信賴區間 (Confidence interval)</b> 是真實數值的合理範圍；<b>效應量 (Effect size)</b> 則說明差異有多大。統計顯著不代表效果一定大，所以三者要一起看。
        </p>
      </Block>
      <Block title="11. 有什麼假設？ Assumptions">
        <List items={d.assumptions} />
      </Block>
      <Block title="12. 假設不成立時怎麼辦？ If assumptions fail">
        <List items={d.ifViolated} />
      </Block>
      <Block title="13. 常見錯誤 Common mistakes">
        <List items={d.mistakes} />
      </Block>
      <Block title="14. 如何解讀結果？ How to interpret">
        <List items={d.interpretation} />
      </Block>
    </div>
  );
}
