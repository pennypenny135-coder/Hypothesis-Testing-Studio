import { format } from "date-fns";
import type { Alternative, TestType } from "@/types/statistics";

export function fmtNum(x: number | null | undefined, digits = 3): string {
  if (x === null || x === undefined || Number.isNaN(x)) return "—";
  if (!Number.isFinite(x)) return x > 0 ? "∞" : "-∞";
  if (x === 0) return "0";
  const abs = Math.abs(x);
  if (abs >= 1e7 || abs < 1e-4) return x.toExponential(2);
  if (abs >= 1000) return x.toLocaleString("en-US", { maximumFractionDigits: Math.max(0, digits - 1) });
  return x.toFixed(digits);
}

export function fmtInt(x: number): string {
  return Math.round(x).toLocaleString("en-US");
}

export function fmtP(p: number): string {
  if (Number.isNaN(p)) return "—";
  if (p < 0.001) return "< 0.001";
  return p.toFixed(3);
}

export function fmtPct(x: number, digits = 1): string {
  if (!Number.isFinite(x)) return "—";
  return `${(x * 100).toFixed(digits)}%`;
}

export function fmtCI(low: number, high: number, digits = 3): string {
  return `[${fmtNum(low, digits)}, ${fmtNum(high, digits)}]`;
}

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function fmtDateTime(iso: string): string {
  try {
    return format(new Date(iso), "yyyy-MM-dd HH:mm");
  } catch {
    return iso;
  }
}

export const ALT_LABEL: Record<Alternative, string> = {
  "two-sided": "雙尾 / Two-tailed",
  greater: "大於 / Greater than",
  less: "小於 / Less than",
};

export const ALT_SHORT: Record<Alternative, string> = {
  "two-sided": "雙尾",
  greater: "右尾（大於）",
  less: "左尾（小於）",
};

export const TEST_NAMES: Record<TestType, { zh: string; en: string }> = {
  "one-sample-t": { zh: "單樣本 t 檢定", en: "One-sample t-test" },
  "paired-t": { zh: "成對樣本 t 檢定", en: "Paired t-test" },
  "one-sample-z": { zh: "單樣本 Z 檢定", en: "One-sample Z-test" },
  "one-way-anova": { zh: "單因子變異數分析", en: "One-way ANOVA" },
  "two-way-anova": { zh: "雙因子變異數分析", en: "Two-way ANOVA" },
  "rm-anova": { zh: "重複測量變異數分析", en: "Repeated Measures ANOVA" },
  "independent-t": { zh: "獨立雙樣本 t 檢定", en: "Independent two-sample t-test" },
  "two-proportion-z": { zh: "兩比例 Z 檢定", en: "Two-proportion Z-test" },
};

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
