"use client";

import { useRef, useState, type DragEvent } from "react";
import { useApp } from "@/hooks/useApp";
import { Alert, Badge, Button, Card, CardBody, CardHeader, Field, Input, Select, SimpleTable, cn } from "@/components/ui/primitives";
import { VirtualTable } from "./VirtualTable";
import { TYPE_TONE, usedColumnNames } from "./FieldsPanel";
import { formatCell } from "@/lib/excel";
import { fmtBytes, fmtDateTime } from "@/lib/formatting";
import { MAX_ROWS } from "@/lib/excel";

export function DataView() {
  const { excel, config, setView, recent, reopenRecent, loadSample } = useApp();
  const ds = excel.dataset;
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [headerInput, setHeaderInput] = useState<string>("");
  const used = usedColumnNames(config);

  const pick = (files: FileList | null) => {
    const f = files?.[0];
    if (f) void excel.openFile(f);
    if (inputRef.current) inputRef.current.value = "";
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    pick(e.dataTransfer.files);
  };

  const colWarnings: string[] = [];
  ds?.columns.forEach((c) => {
    if ((c.type === "Number" || c.type === "Currency" || c.type === "Percentage") && c.nonNumeric > 0)
      colWarnings.push(`數值欄位「${c.name}」(${c.letter}) 有 ${c.nonNumeric} 個文字儲存格，作為數值使用時這些資料會被排除。`);
    if (c.type === "Date" && c.unparsedDates > 0) colWarnings.push(`日期欄位「${c.name}」(${c.letter}) 有 ${c.unparsedDates} 筆日期無法解析，請統一為 yyyy-mm-dd。`);
    if (c.type === "Empty") colWarnings.push(`欄位「${c.name}」(${c.letter}) 完全沒有資料。`);
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="① 上載 Excel / Upload Excel" subtitle="支援 .xlsx；所有資料只在你的瀏覽器內處理，不會上傳到任何伺服器。" />
        <CardBody>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={onDrop}
            className={cn(
              "flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors",
              drag ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40" : "border-slate-300 dark:border-slate-700",
            )}
          >
            <div className="text-4xl" aria-hidden>📥</div>
            <p className="mt-2 text-sm font-medium">把 .xlsx 檔案拖放到這裡，或</p>
            <Button className="mt-2" variant="primary" onClick={() => inputRef.current?.click()} disabled={excel.loading}>
              {excel.loading ? "處理中…" : "選擇檔案 Choose file"}
            </Button>
            <input ref={inputRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={(e) => pick(e.target.files)} />
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">最多處理 {MAX_ROWS.toLocaleString("en-US")} 行資料；解析在背景 Web Worker 進行。</p>
          </div>
          {excel.error && (
            <Alert tone="error" title="無法讀取 Excel" className="mt-3">
              {excel.error}
            </Alert>
          )}
          {!ds && !excel.loading && recent.length > 0 && (
            <div className="mt-4">
              <div className="mb-1 text-xs font-semibold text-slate-600 dark:text-slate-300">最近使用的檔案</div>
              <div className="flex flex-wrap gap-2">
                {recent.slice(0, 5).map((r) => (
                  <Button key={r.id} size="sm" onClick={() => void reopenRecent(r)}>
                    📄 {r.fileName}
                  </Button>
                ))}
              </div>
            </div>
          )}
          {!ds && !excel.loading && (
            <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
              還沒有 Excel？可以直接
              <button className="mx-1 font-medium text-indigo-600 underline dark:text-indigo-400" onClick={() => void loadSample("independent-t")}>
                載入範例資料
              </button>
              試用，或到「儀表板」下載各測試的 Sample Excel。
            </p>
          )}
        </CardBody>
      </Card>

      {excel.file && excel.sheetNames.length > 0 && (
        <Card>
          <CardHeader title="② 選擇 Worksheet 與 Header row" subtitle={`${excel.file.name}（${fmtBytes(excel.file.size)}）`} />
          <CardBody className="grid gap-3 sm:grid-cols-3">
            <Field label="Worksheet 工作表">
              <Select value={excel.sheet ?? ""} onChange={(e) => void excel.selectSheet(e.target.value)} disabled={excel.loading}>
                <option value="" disabled>
                  請選擇 worksheet
                </option>
                {excel.sheetNames.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Header row 標題行" hint={`資料由 Header row 下一行開始${excel.headerAuto ? "（目前為自動偵測）" : ""}`}>
              <div className="flex gap-2">
                <Input
                  type="number"
                  min={1}
                  max={Math.max(1, excel.sheetRowCount)}
                  value={headerInput === "" ? String(excel.headerRow) : headerInput}
                  onChange={(e) => setHeaderInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const n = Math.floor(Number(headerInput));
                      if (n >= 1) void excel.setHeaderRow(n);
                      setHeaderInput("");
                    }
                  }}
                />
                <Button
                  onClick={() => {
                    const n = Math.floor(Number(headerInput === "" ? excel.headerRow : headerInput));
                    if (n >= 1) void excel.setHeaderRow(n);
                    setHeaderInput("");
                  }}
                  disabled={excel.loading}
                >
                  套用
                </Button>
              </div>
            </Field>
            <Field label="自動偵測">
              <Button
                className="w-full"
                onClick={() => {
                  setHeaderInput("");
                  void excel.setHeaderRow(null);
                }}
                disabled={excel.loading}
              >
                🔍 自動偵測 Header row
              </Button>
            </Field>
          </CardBody>
        </Card>
      )}

      {ds && (
        <>
          <div className="space-y-2">
            {ds.warnings.map((w) => (
              <Alert key={w} tone="warning" title="資料量警告">
                {w}（原有 {ds.totalRows.toLocaleString("en-US")} 行）
              </Alert>
            ))}
            {colWarnings.length > 0 && (
              <Alert tone="warning" title={`資料品質提示（${colWarnings.length}）`}>
                <ul className="list-disc pl-4">
                  {colWarnings.slice(0, 8).map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </Alert>
            )}
          </div>

          <Card>
            <CardHeader
              title="③ 欄位與類型偵測 / Field types"
              subtitle={`共 ${ds.columns.length} 欄、${ds.rows.length.toLocaleString("en-US")} 行資料（已忽略完全空白的行）`}
              actions={
                <Button variant="primary" size="sm" onClick={() => setView("builder")}>
                  下一步：建立測試 →
                </Button>
              }
            />
            <CardBody>
              <SimpleTable
                columns={["欄 Col", "Header 名稱", "類型 Type", "前 5 筆 Sample", "缺失 Missing", "已使用"]}
                rows={ds.columns.map((c) => [
                  <span key="l" className="rounded bg-emerald-600 px-1.5 py-0.5 text-xs font-bold text-white">{c.letter}</span>,
                  <span key="n" className="font-medium">{c.name}</span>,
                  <Badge key="t" tone={TYPE_TONE[c.type]}>{c.type}</Badge>,
                  <span key="s" className="block max-w-xs truncate text-xs text-slate-600 dark:text-slate-400">{c.samples.join(" | ") || "—"}</span>,
                  c.missing > 0 ? <Badge key="m" tone="amber">{c.missing}</Badge> : "0",
                  used.has(c.name) ? <Badge key="u" tone="violet">是</Badge> : <span key="u" className="text-slate-400">—</span>,
                ])}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="④ 資料預覽 / Data preview" subtitle={`最後讀取：${fmtDateTime(new Date().toISOString())}；使用 virtualized table，最多 ${MAX_ROWS.toLocaleString("en-US")} 行`} />
            <CardBody>
              <VirtualTable columns={ds.columns.map((c) => `${c.letter} · ${c.name}`)} rows={ds.rows} format={(v) => formatCell(v)} height={380} />
            </CardBody>
          </Card>
        </>
      )}
    </div>
  );
}
