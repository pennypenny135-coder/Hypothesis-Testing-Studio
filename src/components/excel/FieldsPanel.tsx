"use client";

import { useDraggable } from "@dnd-kit/core";
import type { ColumnInfo, ColumnType } from "@/types/excel";
import { useApp } from "@/hooks/useApp";
import { Badge, Card, CardBody, CardHeader, cn } from "@/components/ui/primitives";

export const TYPE_TONE: Record<ColumnType, "gray" | "blue" | "green" | "amber" | "red" | "violet"> = {
  Text: "gray",
  Number: "blue",
  Currency: "green",
  Percentage: "violet",
  Date: "amber",
  Binary: "red",
  Empty: "gray",
};

export function usedColumnNames(cfg: ReturnType<typeof useApp>["config"]): Set<string> {
  const s = new Set<string>();
  for (const v of [cfg.outcome, cfg.before, cfg.after, cfg.group, cfg.factorA, cfg.factorB, cfg.pairingId, cfg.subjectId, cfg.timeVar]) if (v) s.add(v);
  for (const f of cfg.filters) if (f.column) s.add(f.column);
  return s;
}

function FieldChip({ col, used, draggable }: { col: ColumnInfo; used: boolean; draggable: boolean }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `field:${col.name}`, data: { name: col.name }, disabled: !draggable });
  return (
    <div
      ref={setNodeRef}
      {...(draggable ? listeners : {})}
      {...(draggable ? attributes : {})}
      title={`Excel 欄 ${col.letter}｜前 5 筆：${col.samples.join(", ") || "（無）"}`}
      className={cn(
        "select-none rounded-lg border px-2.5 py-2 text-left",
        draggable ? "cursor-grab touch-none active:cursor-grabbing" : "",
        used ? "border-indigo-300 bg-indigo-50 dark:border-indigo-800 dark:bg-indigo-950/40" : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900",
        isDragging && "opacity-40",
      )}
    >
      <div className="flex items-center gap-2">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-emerald-600 text-[10px] font-bold text-white">{col.letter}</span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{col.name}</span>
        {draggable && <span className="text-slate-300" aria-hidden>⠿</span>}
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1">
        <Badge tone={TYPE_TONE[col.type]}>{col.type}</Badge>
        {col.missing > 0 && <Badge tone="amber">缺失 {col.missing}</Badge>}
        {used && <Badge tone="violet">使用中</Badge>}
      </div>
      <div className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">{col.samples.slice(0, 3).join(" · ") || "（空）"}</div>
    </div>
  );
}

export function FieldsPanel() {
  const { excel, config, view } = useApp();
  const ds = excel.dataset;
  const used = usedColumnNames(config);
  const draggable = view === "builder";
  return (
    <Card className="xl:sticky xl:top-20">
      <CardHeader title="📋 Excel 欄位 / Fields" subtitle={ds ? `${ds.fileName} › ${ds.sheetName}` : "尚未載入資料"} />
      <CardBody className="max-h-[70vh] space-y-2 overflow-y-auto">
        {!ds && <p className="text-sm text-slate-500 dark:text-slate-400">上載 Excel 後，欄位會顯示在這裡。{view === "builder" ? "你可以把欄位拖到中間的位置。" : ""}</p>}
        {ds && draggable && <p className="rounded-md bg-indigo-50 px-2 py-1.5 text-xs text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200">💡 把欄位拖到中間的位置（或用下拉選單選擇）。</p>}
        {ds?.columns.map((c) => (
          <FieldChip key={c.index} col={c} used={used.has(c.name)} draggable={draggable} />
        ))}
      </CardBody>
    </Card>
  );
}
