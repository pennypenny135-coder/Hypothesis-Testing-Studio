import type { Alternative, AssumptionCheck, AssumptionSettings } from "@/types/statistics";
import { fmtCI, fmtInt, fmtNum, fmtP, fmtPct } from "@/lib/formatting";
import { mean, normInv, pFromZ, sd } from "./basic";
import { compact, independenceCheck, normalityCheck, outlierCheck, qqPoints, sampleSizeCheck } from "./assumptions";
import { cohensDOneSample, cohensH, interpretD } from "./effectSize";
import { conclusionText, confLabel, interpretationFrom, type ResultCore } from "./common";

interface Common {
  alpha: number;
  alt: Alternative;
  settings: AssumptionSettings;
}

export function oneSampleZMean(x: number[], o: Common & { mu: number; sigma: number; name: string }): ResultCore {
  const n = x.length;
  const m = mean(x);
  const s = sd(x);
  const se = o.sigma / Math.sqrt(n);
  const diff = m - o.mu;
  const z = diff / se;
  const p = pFromZ(z, o.alt);
  const zc = normInv(1 - o.alpha / 2);
  const ci: [number, number] = [m - zc * se, m + zc * se];
  const d = cohensDOneSample(m, o.mu, o.sigma);
  const sig = p < o.alpha;
  const ratio = s / o.sigma;
  const sdCheck: AssumptionCheck = {
    id: "known-sd",
    category: "other",
    title: "已知母體標準差 Known population SD",
    passed: ratio > 0.67 && ratio < 1.5,
    severity: ratio > 0.67 && ratio < 1.5 ? "info" : "warning",
    statistic: `輸入 σ = ${fmtNum(o.sigma)}；樣本 SD = ${fmtNum(s)}（比例 ${fmtNum(ratio, 2)}）`,
    description:
      ratio > 0.67 && ratio < 1.5
        ? "你輸入的母體標準差與樣本標準差相近，合理。"
        : "你輸入的母體標準差與樣本標準差相差很大，請確認 σ 是否真的已知（例如來自歷史資料或行業標準）。",
    action: "如果 σ 其實是估計值而非真正已知，建議改用 One-sample t-test。",
    alternative: "One-sample t-test",
  };
  const checks = compact<AssumptionCheck>([
    sampleSizeCheck(o.name, n, 5, 30),
    sdCheck,
    normalityCheck(o.name, x, o.settings, "Wilcoxon signed-rank 檢定；n ≥ 30 時 Z 檢定通常仍可使用"),
    outlierCheck(o.name, x, o.settings),
    independenceCheck(),
  ]);
  const conclusion = conclusionText({
    sig,
    alt: o.alt,
    left: `「${o.name}」的平均數`,
    right: `目標值 ${fmtNum(o.mu)}`,
    leftVal: fmtNum(m),
    p,
    alpha: o.alpha,
  });
  return {
    testType: "one-sample-z",
    nameZh: "單樣本 Z 檢定（平均數）",
    nameEn: "One-sample Z-test (mean)",
    question: `「${o.name}」的平均數是否${o.alt === "two-sided" ? "等於" : o.alt === "greater" ? "高於" : "低於"}目標值 ${fmtNum(o.mu)}？（母體標準差 σ = ${fmtNum(o.sigma)}）`,
    n,
    alpha: o.alpha,
    alternative: o.alt,
    headline: { statLabel: "Z", statValue: fmtNum(z), df: "—", p, pText: fmtP(p), significant: sig },
    stats: [
      { label: "樣本數 Sample size (n)", value: fmtInt(n) },
      { label: "樣本平均數 Sample mean", value: fmtNum(m) },
      { label: "目標值 Target value", value: fmtNum(o.mu) },
      { label: "差異 Difference", value: fmtNum(diff) },
      { label: "已知母體標準差 σ", value: fmtNum(o.sigma) },
      { label: "標準誤 Standard error (σ/√n)", value: fmtNum(se) },
      { label: "Z 統計量 Z statistic", value: fmtNum(z) },
      { label: "p 值 p-value", value: fmtP(p), note: `精確值 ${p.toExponential(3)}` },
      { label: `${confLabel(o.alpha)} 信賴區間 Confidence interval`, value: fmtCI(ci[0], ci[1]) },
      { label: "效應量 Cohen's d（以 σ 標準化）", value: fmtNum(d), note: `大小：${interpretD(d)}` },
    ],
    tables: [],
    assumptions: checks,
    charts: [
      { id: "hist", kind: "histogram", title: "直方圖 Histogram", xLabel: o.name, series: [{ name: o.name, values: x }], refLine: { value: o.mu, label: `目標值 ${fmtNum(o.mu)}` } },
      { id: "curve", kind: "normalCurve", title: "標準常態曲線與 Z 值 Normal curve", z, alt: o.alt, alpha: o.alpha },
      { id: "qq", kind: "qq", title: "常態 Q-Q 圖 Normal Q-Q plot", points: qqPoints(x) },
    ],
    interpretation: interpretationFrom({
      conclusion,
      sig,
      effectText: interpretD(d),
      ciText: fmtCI(ci[0], ci[1]),
      checks,
      businessExtra: `樣本平均 ${fmtNum(m)} 與目標 ${fmtNum(o.mu)} 相差 ${fmtNum(diff)}。`,
    }),
    groupSizes: [{ name: o.name, n }],
  };
}

export function oneSampleZProportion(
  bin: number[],
  o: Common & { p0: number; name: string },
): ResultCore {
  const n = bin.length;
  const x = bin.reduce((a, b) => a + b, 0);
  const ph = x / n;
  const se0 = Math.sqrt((o.p0 * (1 - o.p0)) / n);
  const z = (ph - o.p0) / se0;
  const p = pFromZ(z, o.alt);
  const zc = normInv(1 - o.alpha / 2);
  const seHat = Math.sqrt((ph * (1 - ph)) / n);
  const ci: [number, number] = [Math.max(0, ph - zc * seHat), Math.min(1, ph + zc * seHat)];
  const h = cohensH(ph, o.p0);
  const sig = p < o.alpha;
  const e1 = n * o.p0;
  const e2 = n * (1 - o.p0);
  const checks: AssumptionCheck[] = [
    sampleSizeCheck(o.name, n, 10, 30),
    {
      id: "coding",
      category: "coding",
      title: "二元編碼 Binary coding",
      passed: true,
      severity: "info",
      description: "欄位只包含 1/0、Yes/No 或 TRUE/FALSE，編碼有效。",
    },
    {
      id: "expected",
      category: "sample",
      title: "期望次數 Expected counts (np₀, n(1−p₀) ≥ 10)",
      passed: e1 >= 10 && e2 >= 10,
      severity: e1 >= 10 && e2 >= 10 ? "info" : "warning",
      statistic: `np₀ = ${fmtNum(e1, 1)}，n(1−p₀) = ${fmtNum(e2, 1)}`,
      description: e1 >= 10 && e2 >= 10 ? "期望的成功及失敗次數都足夠，常態近似合理。" : "期望次數偏低，Z 檢定的常態近似可能不準確。",
      action: "增加樣本數，或改用精確二項檢定 (Exact binomial test)。",
      alternative: "Exact binomial test",
    },
    independenceCheck(),
  ];
  const conclusion = conclusionText({
    sig,
    alt: o.alt,
    left: `「${o.name}」的比例`,
    right: `目標比例 ${fmtPct(o.p0)}`,
    leftVal: fmtPct(ph, 2),
    p,
    alpha: o.alpha,
  });
  return {
    testType: "one-sample-z",
    nameZh: "單樣本 Z 檢定（比例）",
    nameEn: "One-sample Z-test (proportion)",
    question: `「${o.name}」的成功比例是否${o.alt === "two-sided" ? "等於" : o.alt === "greater" ? "高於" : "低於"}目標比例 ${fmtPct(o.p0)}？`,
    n,
    alpha: o.alpha,
    alternative: o.alt,
    headline: { statLabel: "Z", statValue: fmtNum(z), df: "—", p, pText: fmtP(p), significant: sig },
    stats: [
      { label: "樣本數 Sample size (n)", value: fmtInt(n) },
      { label: "成功次數 Successes", value: fmtInt(x) },
      { label: "樣本比例 Sample proportion", value: fmtPct(ph, 2) },
      { label: "目標比例 Target proportion", value: fmtPct(o.p0, 2) },
      { label: "差異 Difference", value: fmtPct(ph - o.p0, 2) },
      { label: "標準誤 Standard error (H₀ 下)", value: fmtNum(se0, 4) },
      { label: "Z 統計量 Z statistic", value: fmtNum(z) },
      { label: "p 值 p-value", value: fmtP(p), note: `精確值 ${p.toExponential(3)}` },
      { label: `${confLabel(o.alpha)} 信賴區間 Confidence interval（Wald）`, value: `[${fmtPct(ci[0], 2)}, ${fmtPct(ci[1], 2)}]` },
      { label: "效應量 Cohen's h", value: fmtNum(h), note: `大小：${interpretD(h)}` },
    ],
    tables: [],
    assumptions: checks,
    charts: [
      {
        id: "bars",
        kind: "bars",
        title: "比例長條圖 Proportion bar chart（含信賴區間）",
        yLabel: "比例",
        categories: ["樣本比例", "目標比例"],
        values: [ph, o.p0],
        errors: [zc * seHat, 0],
        percent: true,
      },
      { id: "curve", kind: "normalCurve", title: "標準常態曲線與 Z 值 Normal curve", z, alt: o.alt, alpha: o.alpha },
    ],
    interpretation: interpretationFrom({
      conclusion,
      sig,
      effectText: interpretD(h),
      ciText: `[${fmtPct(ci[0], 2)}, ${fmtPct(ci[1], 2)}]`,
      checks,
      businessExtra: `實際比例 ${fmtPct(ph, 2)}，目標 ${fmtPct(o.p0, 2)}。`,
    }),
    groupSizes: [{ name: `${o.name}（成功 ${x} / ${n}）`, n }],
  };
}
