import type { Alternative, AnalysisResult, AssumptionCheck } from "@/types/statistics";
import { fmtNum, fmtP } from "@/lib/formatting";
import { tInv } from "./basic";

export type ResultCore = Omit<
  AnalysisResult,
  "config" | "missingReport" | "rowsTotal" | "rowsUsed" | "drill" | "generatedAt" | "warnings"
>;

export function tCI(estimate: number, se: number, df: number, alpha: number): [number, number] {
  const t = tInv(1 - alpha / 2, df);
  return [estimate - t * se, estimate + t * se];
}

export function confLabel(alpha: number): string {
  return `${((1 - alpha) * 100).toFixed(alpha * 100 === Math.round(alpha * 100) ? 0 : 1)}%`;
}

export function pLine(p: number, alpha: number): string {
  return `p = ${fmtP(p)} ${p < alpha ? "<" : "≥"} α (${alpha})`;
}

export interface ConclusionInput {
  sig: boolean;
  alt: Alternative;
  left: string;
  right: string;
  leftVal?: string;
  rightVal?: string;
  p: number;
  alpha: number;
  /** words used for the one-sided alternatives */
  greaterWord?: string;
  lessWord?: string;
}

export function conclusionText(i: ConclusionInput): string {
  const gw = i.greaterWord ?? "高於";
  const lw = i.lessWord ?? "低於";
  const lv = i.leftVal ? `（${i.leftVal}）` : "";
  const rv = i.rightVal ? `（${i.rightVal}）` : "";
  const head = `在顯著水平 α = ${i.alpha} 下，`;
  const tail = `(${pLine(i.p, i.alpha)})`;
  if (i.sig) {
    if (i.alt === "two-sided") return `${head}${i.left}${lv}與${i.right}${rv}有統計上顯著的差異 ${tail}。`;
    if (i.alt === "greater") return `${head}${i.left}${lv}顯著${gw}${i.right}${rv} ${tail}。`;
    return `${head}${i.left}${lv}顯著${lw}${i.right}${rv} ${tail}。`;
  }
  const body =
    i.alt === "two-sided" ? `${i.left}${lv}與${i.right}${rv}有差異` : `${i.left}${lv}${i.alt === "greater" ? gw : lw}${i.right}${rv}`;
  return `${head}沒有足夠證據顯示${body} ${tail}。這不代表兩者一定相同，只是目前的資料還不足以下結論。`;
}

export function interpretationFrom(args: {
  conclusion: string;
  sig: boolean;
  effectText: string;
  ciText: string;
  checks: AssumptionCheck[];
  extraCautions?: string[];
  extraNext?: string[];
  businessExtra?: string;
}) {
  const cautions: string[] = [];
  for (const c of args.checks) {
    if (!c.passed && (c.severity === "warning" || c.severity === "error")) {
      cautions.push(`${c.title}：${c.description}${c.alternative ? `（替代方法：${c.alternative}）` : ""}`);
    }
  }
  cautions.push(...(args.extraCautions ?? []));
  cautions.push("統計顯著只代表「不太可能純屬巧合」，不代表效果一定大或一定有商業價值；結果也只適用於與樣本相似的對象。");
  const business = args.sig
    ? `此結果在統計上顯著，效果量為「${args.effectText}」。信賴區間 ${args.ciText} 顯示合理的效果範圍，請判斷這個大小的差異對成本、收入或客戶體驗是否足夠重要。${args.businessExtra ?? ""}`
    : `目前未能確認效果存在。效果量為「${args.effectText}」，信賴區間 ${args.ciText}。如果你認為差異有商業意義，可能需要收集更多樣本再檢驗，而不是直接下「沒有差異」的結論。${args.businessExtra ?? ""}`;
  const next = [
    ...(args.extraNext ?? []),
    args.sig ? "把結論連同效果量及信賴區間一併向團隊匯報，避免只引用 p 值。" : "如要確認差異是否存在，考慮增加樣本數後重新測試。",
    "查看「假設檢查」頁，確認沒有嚴重警告；如有，請參考建議的替代方法。",
    "匯出 Excel 報告或儲存此分析設定，方便日後重複使用。",
  ];
  return { conclusion: args.conclusion, business, cautions, nextSteps: next };
}

export function fmtEst(x: number): string {
  return fmtNum(x, 3);
}
