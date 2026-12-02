"use client";

import { useRef, useState } from "react";
import { cn } from "@/components/ui/primitives";

export interface VirtualTableProps {
  columns: string[];
  rows: (string | number | boolean | Date | null)[][];
  /** formats a cell for display */
  format?: (v: string | number | boolean | Date | null) => string;
  height?: number;
  rowHeight?: number;
  colWidth?: number;
}

const OVERSCAN = 8;

export function VirtualTable({ columns, rows, format, height = 360, rowHeight = 30, colWidth = 140 }: VirtualTableProps) {
  const [scrollTop, setScrollTop] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const total = rows.length;
  const start = Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN);
  const visible = Math.ceil(height / rowHeight) + OVERSCAN * 2;
  const end = Math.min(total, start + visible);
  const idxW = 64;
  const width = idxW + columns.length * colWidth;
  const fmt = format ?? ((v) => (v === null ? "" : String(v)));
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
      <div ref={ref} onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)} className="relative overflow-auto" style={{ height }} role="table" aria-rowcount={total}>
        <div style={{ width, minWidth: "100%" }}>
          <div className="sticky top-0 z-10 flex bg-slate-100 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200" style={{ height: rowHeight }}>
            <div className="sticky left-0 shrink-0 bg-slate-100 px-2 leading-[30px] text-slate-400 dark:bg-slate-800" style={{ width: idxW }}>
              #
            </div>
            {columns.map((c, i) => (
              <div key={i} className="shrink-0 truncate px-2 leading-[30px]" style={{ width: colWidth }} title={c}>
                {c}
              </div>
            ))}
          </div>
          <div style={{ height: total * rowHeight, position: "relative" }}>
            {rows.slice(start, end).map((r, k) => {
              const i = start + k;
              return (
                <div
                  key={i}
                  role="row"
                  className={cn("absolute left-0 flex text-xs", i % 2 ? "bg-slate-50/70 dark:bg-slate-900/60" : "bg-white dark:bg-slate-900")}
                  style={{ top: i * rowHeight, height: rowHeight, width }}
                >
                  <div className="sticky left-0 shrink-0 bg-inherit px-2 leading-[30px] text-slate-400" style={{ width: idxW }}>
                    {i + 1}
                  </div>
                  {columns.map((_, j) => (
                    <div key={j} className="shrink-0 truncate px-2 leading-[30px] tabular-nums" style={{ width: colWidth }}>
                      {fmt(r[j] ?? null)}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="border-t border-slate-200 bg-slate-50 px-3 py-1 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        共 {total.toLocaleString("en-US")} 行（虛擬捲動 virtualized，只渲染可見的列）
      </div>
    </div>
  );
}
