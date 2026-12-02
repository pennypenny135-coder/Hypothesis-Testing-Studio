import type { Alternative, AssumptionCheck, AssumptionSettings } from "@/types/statistics";
import { fmtCI, fmtInt, fmtNum, fmtP, fmtPct } from "@/lib/formatting";
import { normInv, pFromZ } from "./basic";
import { balanceCheck, compact, independenceCheck, sampleSizeCheck } from "./assumptions";
import { cohensH, interpretD } from "./effectSize";
import { conclusionText, confLabel, interpretationFrom, type ResultCore } from "./common";

export interface PropGroup {
  name: string;
  successes: number;
  n: number;
}

export function twoProportionZ(
  g1: PropGroup,
  g2: PropGroup,
  o: { alpha: number; alt: Alternative; settings: AssumptionSettings; outcome: string },
): ResultCore {
  const { n: n1, successes: x1 } = g1;
  const { n: n2, successes: x2 } = g2;
  const p1 = x1 / n1;
  const p2 = x2 / n2;
  const diff = p1 - p2;
  const pooled = (x1 + x2) / (n1 + n2);
  const sePooled = Math.sqrt(pooled * (1 - pooled) * (1 / n1 + 1 / n2));
  const z = sePooled > 0 ? diff / sePooled : 0;
  const p = pFromZ(z, o.alt);
  const zc = normInv(1 - o.alpha / 2);
  const seUn = Math.sqrt((p1 * (1 - p1)) / n1 + (p2 * (1 - p2)) / n2);
  const ci: [number, number] = [diff - zc * seUn, diff + zc * seUn];
  // RR & OR with Haldane–Anscombe correction when needed
  const a = x1;
  const b = n1 - x1;
  const c = x2;
  const d = n2 - x2;
  const zero = a === 0 || b === 0 || c === 0 || d === 0;
  const adj = zero ? 0.5 : 0;
  const A = a + adj;
  const B = b + adj;
  const C = c + adj;
  const D = d + adj;
  const rr = A / (A + B) / (C / (C + D));
  const seLogRR = Math.sqrt(1 / A - 1 / (A + B) + 1 / C - 1 / (C + D));
  const rrCI: [number, number] = [Math.exp(Math.log(rr) - zc * seLogRR), Math.exp(Math.log(rr) + zc * seLogRR)];
  const or = (A * D) / (B * C);
  const seLogOR = Math.sqrt(1 / A + 1 / B + 1 / C + 1 / D);
  const orCI: [number, number] = [Math.exp(Math.log(or) - zc * seLogOR), Math.exp(Math.log(or) + zc * seLogOR)];
  const h = cohensH(p1, p2);
  const sig = p < o.alpha;
  const exp = [
    (n1 * (x1 + x2)) / (n1 + n2),
    (n1 * (n1 + n2 - x1 - x2)) / (n1 + n2),
    (n2 * (x1 + x2)) / (n1 + n2),
    (n2 * (n1 + n2 - x1 - x2)) / (n1 + n2),
  ];
  const minExp = Math.min(...exp);
  const checks = compact<AssumptionCheck>([
    {
      id: "coding",
      category: "coding",
      title: "二元編碼 Binary coding",
      passed: true,
      severity: "info",
      description: "結果欄位只包含 1/0、Yes/No 或 TRUE/FALSE，編碼有效。",
    },
    sampleSizeCheck(g1.name, n1, 10, 30, "sample-size-1"),
    sampleSizeCheck(g2.name, n2, 10, 30, "sample-size-2"),
    balanceCheck([{ name: g1.name, n: n1 }, { name: g2.name, n: n2 }]),
    {
      id: "expected",
      category: "sample",
      title: "期望次數 Expected counts (≥ 5 / 建議 ≥ 10)",
      passed: minExp >= 5,
      severity: minExp >= 5 ? "info" : "warning",
      statistic: `最小期望次數 = ${fmtNum(minExp, 1)}`,
      description: minExp >= 5 ? "2×2 表每格的期望次數都足夠，Z 檢定的近似可靠。" : "有格子的期望次數少於 5，Z 檢定的近似可能不準確。",
      action: "增加樣本數，或合併類別。",
      alternative: "Fisher's exact test",
    },
    independenceCheck("兩個組別必須是不同的客戶／對象。"),
  ]);
  const conclusion = conclusionText({
    sig,
    alt: o.alt,
    left: `${g1.name} 的比例`,
    right: `${g2.name} 的比例`,
    leftVal: fmtPct(p1, 2),
    rightVal: fmtPct(p2, 2),
    p,
    alpha: o.alpha,
  });
  return {
    testType: "two-proportion-z",
    nameZh: "兩比例 Z 檢定",
    nameEn: "Two-proportion Z-test",
    question: `「${g1.name}」與「${g2.name}」的「${o.outcome}」成功比例是否有${o.alt === "two-sided" ? "差異" : o.alt === "greater" ? `（${g1.name} 較高）差異` : `（${g1.name} 較低）差異`}？`,
    n: n1 + n2,
    alpha: o.alpha,
    alternative: o.alt,
    headline: { statLabel: "Z", statValue: fmtNum(z), df: "—", p, pText: fmtP(p), significant: sig },
    stats: [
      { label: `樣本數 Sample sizes（${g1.name} / ${g2.name}）`, value: `${fmtInt(n1)} / ${fmtInt(n2)}` },
      { label: "成功次數 Successes", value: `${fmtInt(x1)} / ${fmtInt(x2)}` },
      { label: "比例 Proportions", value: `${fmtPct(p1, 2)} / ${fmtPct(p2, 2)}` },
      { label: "比例差異 Difference in proportions", value: fmtPct(diff, 2) },
      { label: "合併比例 Pooled proportion", value: fmtPct(pooled, 2) },
      { label: "標準誤 Standard error (pooled)", value: fmtNum(sePooled, 4) },
      { label: "Z 統計量 Z statistic", value: fmtNum(z) },
      { label: "p 值 p-value", value: fmtP(p), note: `精確值 ${p.toExponential(3)}` },
      { label: `${confLabel(o.alpha)} 信賴區間 Confidence interval（比例差異）`, value: `[${fmtPct(ci[0], 2)}, ${fmtPct(ci[1], 2)}]` },
      { label: "風險差 Risk difference", value: fmtPct(diff, 2) },
      { label: "相對風險 Relative risk", value: fmtNum(rr), note: `${confLabel(o.alpha)} CI ${fmtCI(rrCI[0], rrCI[1], 2)}${zero ? "（已做 0.5 校正）" : ""}` },
      { label: "勝算比 Odds ratio", value: fmtNum(or), note: `${confLabel(o.alpha)} CI ${fmtCI(orCI[0], orCI[1], 2)}${zero ? "（已做 0.5 校正）" : ""}` },
      { label: "效應量 Cohen's h", value: fmtNum(h), note: `大小：${interpretD(h)}` },
    ],
    tables: [
      {
        title: "2×2 列聯表 Contingency table",
        columns: ["組別", "成功", "失敗", "合計", "成功比例"],
        rows: [
          [g1.name, fmtInt(x1), fmtInt(n1 - x1), fmtInt(n1), fmtPct(p1, 2)],
          [g2.name, fmtInt(x2), fmtInt(n2 - x2), fmtInt(n2), fmtPct(p2, 2)],
        ],
      },
    ],
    assumptions: checks,
    charts: [
      {
        id: "bars",
        kind: "bars",
        title: `各組轉換率與 ${confLabel(o.alpha)} 信賴區間`,
        yLabel: "比例",
        categories: [g1.name, g2.name],
        values: [p1, p2],
        errors: [zc * Math.sqrt((p1 * (1 - p1)) / n1), zc * Math.sqrt((p2 * (1 - p2)) / n2)],
        percent: true,
      },
      {
        id: "ci",
        kind: "ci",
        title: `比例差異的 ${confLabel(o.alpha)} 信賴區間`,
        xLabel: `比例差異（${g1.name} − ${g2.name}）`,
        items: [{ name: "比例差異", estimate: diff, low: ci[0], high: ci[1] }],
        nullValue: 0,
      },
      { id: "curve", kind: "normalCurve", title: "標準常態曲線與 Z 值 Normal curve", z, alt: o.alt, alpha: o.alpha },
    ],
    interpretation: interpretationFrom({
      conclusion,
      sig,
      effectText: interpretD(h),
      ciText: `[${fmtPct(ci[0], 2)}, ${fmtPct(ci[1], 2)}]`,
      checks,
      businessExtra: `${g1.name} 的比例比 ${g2.name}${diff >= 0 ? "高" : "低"} ${fmtPct(Math.abs(diff), 2)}（相對風險 ${fmtNum(rr, 2)} 倍）。`,
      extraNext: ["如果是 A/B 測試，除了顯著性，也請評估每個轉換的價值，計算預期收益差異。"],
    }),
    groupSizes: [{ name: g1.name, n: n1 }, { name: g2.name, n: n2 }],
  };
}
