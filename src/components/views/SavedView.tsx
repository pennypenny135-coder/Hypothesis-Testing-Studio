"use client";

import { useRef, useState } from "react";
import { useApp } from "@/hooks/useApp";
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, Input } from "@/components/ui/primitives";
import { TEST_NAMES, fmtDateTime } from "@/lib/formatting";
import { exportConfigJson } from "@/lib/export";

export function SavedView() {
  const { analyses, loadAnalysis, setView } = useApp();
  const [editing, setEditing] = useState<number | null>(null);
  const [name, setName] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const onImport = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    await analyses.importJson(await f.text());
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold">💾 已儲存分析 / Saved analyses</h2>
          <p className="text-sm text-slate-500">分析設定儲存在你瀏覽器的 IndexedDB，不包含 Excel 資料內容。</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => fileRef.current?.click()}>⬆ 匯入 JSON</Button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onImport(e.target.files)} />
          <Button onClick={analyses.exportAll} disabled={analyses.items.length === 0}>⬇ 匯出全部 JSON</Button>
        </div>
      </div>
      {analyses.loaded && analyses.items.length === 0 && (
        <EmptyState icon="💾" title="還沒有儲存的分析" action={<Button variant="primary" onClick={() => setView("data")}>開始新分析</Button>}>
          在「測試建構」或「結果」頁右側的「儲存分析」區塊，可以保存目前的設定，之後一鍵載入。
        </EmptyState>
      )}
      <div className="space-y-3">
        {analyses.items.map((a) => (
          <Card key={a.id}>
            <CardBody className="space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  {editing === a.id ? (
                    <div className="flex gap-2">
                      <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={async () => {
                          await analyses.rename(a, name);
                          setEditing(null);
                        }}
                      >
                        儲存
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>取消</Button>
                    </div>
                  ) : (
                    <h3 className="truncate text-base font-semibold">{a.name}</h3>
                  )}
                  {a.description && <p className="text-sm text-slate-600 dark:text-slate-300">{a.description}</p>}
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                    <Badge tone="violet">{TEST_NAMES[a.testType].zh}</Badge>
                    <span>📄 {a.fileName || "未記錄"}</span>
                    <span>› {a.sheetName || "—"}（header row {a.headerRow}）</span>
                    <span>α = {a.config.alpha}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">建立 {fmtDateTime(a.createdAt)} · 更新 {fmtDateTime(a.updatedAt)}</div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="primary" onClick={() => void loadAnalysis(a)}>載入 Load</Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditing(a.id ?? null);
                      setName(a.name);
                    }}
                  >
                    重新命名
                  </Button>
                  <Button size="sm" onClick={() => void analyses.duplicate(a)}>複製</Button>
                  <Button size="sm" onClick={() => exportConfigJson(a)}>JSON</Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      if (window.confirm(`確定要刪除「${a.name}」？此動作無法還原。`)) void analyses.remove(a);
                    }}
                  >
                    刪除
                  </Button>
                </div>
              </div>
            </CardBody>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader title="提示" />
        <CardBody className="text-sm text-slate-600 dark:text-slate-300">
          載入分析時，如果對應的 Excel 還保存在本機的「最近檔案」中，會自動重新開啟；否則請到「資料」頁上載同一個檔案，欄位名稱相同即可套用設定。
        </CardBody>
      </Card>
    </div>
  );
}
