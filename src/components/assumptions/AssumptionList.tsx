"use client";

import type { AssumptionCheck } from "@/types/statistics";
import { Badge, cn } from "@/components/ui/primitives";

const SEV = {
  info: { label: "Info", tone: "blue" as const },
  warning: { label: "Warning", tone: "amber" as const },
  error: { label: "Error", tone: "red" as const },
};

export function AssumptionList({ items, compact = false }: { items: AssumptionCheck[]; compact?: boolean }) {
  if (items.length === 0) return <p className="text-sm text-slate-500">沒有需要特別留意的項目。</p>;
  return (
    <ul className="space-y-2">
      {items.map((a, i) => {
        const s = SEV[a.severity];
        const bad = !a.passed && a.severity !== "info";
        return (
          <li
            key={`${a.id}-${i}`}
            className={cn(
              "rounded-lg border p-3 text-sm",
              a.severity === "error" && !a.passed
                ? "border-rose-300 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40"
                : bad
                  ? "border-amber-300 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30"
                  : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900",
            )}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span aria-hidden>{a.passed ? "✅" : a.severity === "error" ? "⛔" : a.severity === "warning" ? "⚠️" : "ℹ️"}</span>
              <span className="font-medium">{a.title}</span>
              <Badge tone={s.tone}>{s.label}</Badge>
              {a.passed && <Badge tone="green">通過</Badge>}
            </div>
            {a.statistic && <div className="mt-1 font-mono text-xs text-slate-600 dark:text-slate-400">{a.statistic}</div>}
            <p className="mt-1 text-[13px] text-slate-700 dark:text-slate-300">{a.description}</p>
            {!compact && a.action && (
              <p className="mt-1 text-[13px]">
                <b>建議行動：</b>
                {a.action}
              </p>
            )}
            {!compact && a.alternative && (
              <p className="mt-0.5 text-[13px]">
                <b>替代方法：</b>
                {a.alternative}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
