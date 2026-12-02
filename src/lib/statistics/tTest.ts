import type { Alternative, AssumptionCheck, AssumptionSettings } from "@/types/statistics";
import { fmtCI, fmtInt, fmtNum, fmtP } from "@/lib/formatting";
import { mean, pFromT, sd, variance, tInv } from "./basic";
import { compact, independenceCheck, leveneCheck, levene, normalityCheck, outlierCheck, qqPoints, sampleSizeCheck, balanceCheck } from "./assumptions";
import { cohensDIndependent, cohensDOneSample, cohensDPaired, interpretD } from "./effectSize";
import { conclusionText, confLabel, interpretationFrom, tCI, type ResultCore } from "./common";

interface Common {
  alpha: number;
  alt: Alternative;
  settings: AssumptionSettings;
}

const NP_ONE = "Wilcoxon signed-rank 檢定（單樣本）或 Sign test";
const NP_IND = "Mann-Whitney U 檢定";

export function oneSampleT(x: number[], o: Common & { mu: number; name: string }): ResultCore {
  const n = x.length;
  const m = mean(x);
  const s = sd(x);
  const se = s / Math.sqrt(n);
  const diff = m - o.mu;
  const t = diff / se;
  const df = n - 1;
  const p = pFromT(t, df, o.alt);
  const ci = tCI(m, se, df, o.alpha);
  const ciDiff = tCI(diff, se, df, o.alpha);
  const d = cohensDOneSample(m, o.mu, s);
  const sig = p < o.alpha;
  const checks = compact<AssumptionCheck>([
    sampleSizeCheck(o.name, n, 2, 30),
    normalityCheck(o.name, x, o.settings, NP_ONE),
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
    testType: "one-sample-t",
    nameZh: "單樣本 t 檢定",
    nameEn: "One-sample t-test",
    question: `「${o.name}」的平均數是否${o.alt === "two-sided" ? "等於" : o.alt === "greater" ? "高於" : "低於"}目標值 ${fmtNum(o.mu)}？`,
    n,
    alpha: o.alpha,
    alternative: o.alt,
    headline: { statLabel: "t", statValue: fmtNum(t), df: String(df), p, pText: fmtP(p), significant: sig },
    stats: [
      { label: "樣本數 Sample size (n)", value: fmtInt(n) },
      { label: "樣本平均數 Sample mean", value: fmtNum(m) },
      { label: "樣本標準差 Sample SD", value: fmtNum(s) },
      { label: "標準誤 Standard error", value: fmtNum(se) },
      { label: "目標值 Hypothesised mean", value: fmtNum(o.mu) },
      { label: "平均差 Mean difference", value: fmtNum(diff), note: `差異的 ${confLabel(o.alpha)} 信賴區間 ${fmtCI(ciDiff[0], ciDiff[1])}` },
      { label: "t 統計量 t statistic", value: fmtNum(t) },
      { label: "自由度 Degrees of freedom", value: String(df) },
      { label: "p 值 p-value", value: fmtP(p), note: `精確值 ${p.toExponential(3)}` },
      { label: `${confLabel(o.alpha)} 信賴區間 Confidence interval（平均數）`, value: fmtCI(ci[0], ci[1]) },
      { label: "效應量 Cohen's d", value: fmtNum(d), note: `大小：${interpretD(d)}` },
    ],
    tables: [],
    assumptions: checks,
    charts: [
      { id: "hist", kind: "histogram", title: "直方圖 Histogram", xLabel: o.name, series: [{ name: o.name, values: x }], refLine: { value: o.mu, label: `目標值 ${fmtNum(o.mu)}` } },
      { id: "box", kind: "boxplot", title: "箱形圖 Box plot", yLabel: o.name, groups: [{ name: o.name, values: x }] },
      { id: "qq", kind: "qq", title: "常態 Q-Q 圖 Normal Q-Q plot", points: qqPoints(x) },
    ],
    interpretation: interpretationFrom({
      conclusion,
      sig,
      effectText: interpretD(d),
      ciText: fmtCI(ci[0], ci[1]),
      checks,
      businessExtra: `樣本平均 ${fmtNum(m)}，與目標值 ${fmtNum(o.mu)} 相差 ${fmtNum(diff)}。`,
      extraNext: ["如果關心的是某個門檻（例如平均處理時間 < 10 分鐘），請確認「對立假設」方向與你的問題一致。"],
    }),
    groupSizes: [{ name: o.name, n }],
  };
}

export interface PairingInfo {
  ids: number;
  complete: number;
  duplicates: number;
}

export function pairedT(
  before: number[],
  after: number[],
  o: Common & { beforeName: string; afterName: string; pairing: PairingInfo },
): ResultCore {
  const n = before.length;
  const diffs = after.map((a, i) => a - before[i]);
  const md = mean(diffs);
  const sdd = sd(diffs);
  const se = sdd / Math.sqrt(n);
  const t = md / se;
  const df = n - 1;
  const p = pFromT(t, df, o.alt);
  const ci = tCI(md, se, df, o.alpha);
  const d = cohensDPaired(md, sdd);
  const sig = p < o.alpha;
  const pairCheck: AssumptionCheck = {
    id: "pairing",
    category: "pairing",
    title: "配對完整性 Pairing completeness",
    passed: o.pairing.complete === o.pairing.ids && o.pairing.duplicates === 0,
    severity: o.pairing.complete < o.pairing.ids || o.pairing.duplicates > 0 ? "warning" : "info",
    statistic: `配對 ID ${o.pairing.ids} 個，完整配對 ${o.pairing.complete} 個，重複 ID ${o.pairing.duplicates} 個`,
    description:
      o.pairing.complete === o.pairing.ids && o.pairing.duplicates === 0
        ? "所有配對都完整（前後兩個數值都有）。"
        : "有些配對缺少前測或後測數值（或配對 ID 重複），已自動排除／只取第一筆。",
    action: "請補齊缺漏的數值，或確認配對 ID 是否有重複。",
  };
  const checks = compact<AssumptionCheck>([
    sampleSizeCheck("配對數", n, 3, 30),
    pairCheck,
    normalityCheck("差異 (After − Before)", diffs, o.settings, "Wilcoxon signed-rank 檢定", "normality-diff"),
    outlierCheck("差異 (After − Before)", diffs, o.settings),
    independenceCheck("配對之間必須互相獨立（不同配對是不同人／項目）。"),
  ]);
  const mb = mean(before);
  const ma = mean(after);
  const conclusion = conclusionText({
    sig,
    alt: o.alt,
    left: `「${o.afterName}」平均`,
    right: `「${o.beforeName}」平均`,
    leftVal: fmtNum(ma),
    rightVal: fmtNum(mb),
    p,
    alpha: o.alpha,
  });
  const maxLines = 100;
  const step = Math.max(1, Math.ceil(n / maxLines));
  const lineSeries = before
    .map((b, i) => ({ name: `#${i + 1}`, values: [b, after[i]] as (number | null)[] }))
    .filter((_, i) => i % step === 0);
  lineSeries.push({ name: "平均 Mean", values: [mb, ma], emphasis: true } as never);
  return {
    testType: "paired-t",
    nameZh: "成對樣本 t 檢定",
    nameEn: "Paired t-test",
    question: `同一批對象在「${o.afterName}」與「${o.beforeName}」的平均數是否有${o.alt === "two-sided" ? "差異" : o.alt === "greater" ? "上升" : "下降"}？`,
    n,
    alpha: o.alpha,
    alternative: o.alt,
    headline: { statLabel: "t", statValue: fmtNum(t), df: String(df), p, pText: fmtP(p), significant: sig },
    stats: [
      { label: "配對數 Number of pairs", value: fmtInt(n) },
      { label: `${o.beforeName} 平均 Mean (Before)`, value: fmtNum(mb) },
      { label: `${o.afterName} 平均 Mean (After)`, value: fmtNum(ma) },
      { label: "平均差異 Mean difference (After − Before)", value: fmtNum(md) },
      { label: "差異標準差 SD of differences", value: fmtNum(sdd) },
      { label: "標準誤 Standard error", value: fmtNum(se) },
      { label: "t 統計量 t statistic", value: fmtNum(t) },
      { label: "自由度 Degrees of freedom", value: String(df) },
      { label: "p 值 p-value", value: fmtP(p), note: `精確值 ${p.toExponential(3)}` },
      { label: `${confLabel(o.alpha)} 信賴區間 Confidence interval（平均差異）`, value: fmtCI(ci[0], ci[1]) },
      { label: "效應量 Cohen's d (paired)", value: fmtNum(d), note: `大小：${interpretD(d)}` },
    ],
    tables: [],
    assumptions: checks,
    charts: [
      { id: "lines", kind: "lines", title: `前後連線圖 Before / After（最多顯示 ${maxLines} 組配對）`, yLabel: "數值", categories: [o.beforeName, o.afterName], series: lineSeries },
      { id: "hist", kind: "histogram", title: "差異直方圖 Histogram of differences", xLabel: "After − Before", series: [{ name: "差異", values: diffs }], refLine: { value: 0, label: "無差異 (0)" } },
      { id: "scatter", kind: "scatter", title: "配對散點圖 Paired scatter plot", xLabel: o.beforeName, yLabel: o.afterName, points: before.map((b, i) => [b, after[i]] as [number, number]), diagonal: true },
      { id: "box", kind: "boxplot", title: "前後箱形圖 Box plot", yLabel: "數值", groups: [{ name: o.beforeName, values: before }, { name: o.afterName, values: after }, { name: "差異", values: diffs }] },
      { id: "qq", kind: "qq", title: "差異的 Q-Q 圖 Normal Q-Q plot of differences", points: qqPoints(diffs) },
    ],
    interpretation: interpretationFrom({
      conclusion,
      sig,
      effectText: interpretD(d),
      ciText: fmtCI(ci[0], ci[1]),
      checks,
      businessExtra: `平均來說，後測比前測${md >= 0 ? "高" : "低"} ${fmtNum(Math.abs(md))}。`,
      extraNext: ["如果有對照組，建議同時比較對照組的前後變化，避免把自然成長誤當成介入效果。"],
    }),
    groupSizes: [{ name: "配對數", n }],
  };
}

export function independentT(
  g1: number[],
  g2: number[],
  o: Common & { name1: string; name2: string; outcome: string; equalVar: "welch" | "student" },
): ResultCore {
  const n1 = g1.length;
  const n2 = g2.length;
  const m1 = mean(g1);
  const m2 = mean(g2);
  const v1 = variance(g1);
  const v2 = variance(g2);
  const s1 = Math.sqrt(v1);
  const s2 = Math.sqrt(v2);
  const diff = m1 - m2;
  // Student
  const dfS = n1 + n2 - 2;
  const sp2 = ((n1 - 1) * v1 + (n2 - 1) * v2) / dfS;
  const seS = Math.sqrt(sp2 * (1 / n1 + 1 / n2));
  // Welch
  const a = v1 / n1;
  const b = v2 / n2;
  const seW = Math.sqrt(a + b);
  const dfW = (a + b) ** 2 / ((a * a) / (n1 - 1) + (b * b) / (n2 - 1));
  const useWelch = o.equalVar === "welch";
  const se = useWelch ? seW : seS;
  const df = useWelch ? dfW : dfS;
  const t = diff / se;
  const p = pFromT(t, df, o.alt);
  const ci = tCI(diff, se, df, o.alpha);
  const tS = diff / seS;
  const tW = diff / seW;
  const d = cohensDIndependent(m1, s1, n1, m2, s2, n2);
  const sig = p < o.alpha;
  const lev = levene([g1, g2]);
  const levCheck = leveneCheck([g1, g2], o.settings, "Welch's t-test（不假設變異數相等）");
  const checks = compact<AssumptionCheck>([
    sampleSizeCheck(o.name1, n1, 2, 15, "sample-size-1"),
    sampleSizeCheck(o.name2, n2, 2, 15, "sample-size-2"),
    balanceCheck([{ name: o.name1, n: n1 }, { name: o.name2, n: n2 }]),
    normalityCheck(o.name1, g1, o.settings, NP_IND, "normality-1"),
    normalityCheck(o.name2, g2, o.settings, NP_IND, "normality-2"),
    levCheck,
    outlierCheck(o.name1, g1, o.settings, "outliers-1"),
    outlierCheck(o.name2, g2, o.settings, "outliers-2"),
    independenceCheck("兩組必須是不同的人／項目。"),
  ]);
  if (lev && lev.p < o.settings.leveneAlpha && !useWelch) {
    checks.push({
      id: "method-hint",
      category: "variance",
      title: "建議改用 Welch's t-test",
      passed: false,
      severity: "warning",
      description: "Levene 檢定顯示兩組變異數不同，但你目前選用 Student's t-test（假設變異數相等）。",
      action: "在右側設定把方法改為 Welch's t-test。",
      alternative: "Welch's t-test",
    });
  }
  const conclusion = conclusionText({
    sig,
    alt: o.alt,
    left: `${o.name1} 的平均「${o.outcome}」`,
    right: `${o.name2} 的平均`,
    leftVal: fmtNum(m1),
    rightVal: fmtNum(m2),
    p,
    alpha: o.alpha,
  });
  const means = [
    { name: o.name1, n: n1, m: m1, s: s1 },
    { name: o.name2, n: n2, m: m2, s: s2 },
  ];
  return {
    testType: "independent-t",
    nameZh: "獨立雙樣本 t 檢定",
    nameEn: "Independent two-sample t-test",
    question: `「${o.name1}」與「${o.name2}」的平均「${o.outcome}」是否有${o.alt === "two-sided" ? "差異" : o.alt === "greater" ? `（${o.name1} 較高）差異` : `（${o.name1} 較低）差異`}？`,
    n: n1 + n2,
    alpha: o.alpha,
    alternative: o.alt,
    headline: { statLabel: useWelch ? "t (Welch)" : "t (Student)", statValue: fmtNum(t), df: fmtNum(df, 2), p, pText: fmtP(p), significant: sig },
    stats: [
      { label: `${o.name1} 樣本數 / 平均 / SD`, value: `${fmtInt(n1)} / ${fmtNum(m1)} / ${fmtNum(s1)}` },
      { label: `${o.name2} 樣本數 / 平均 / SD`, value: `${fmtInt(n2)} / ${fmtNum(m2)} / ${fmtNum(s2)}` },
      { label: `平均差 Mean difference (${o.name1} − ${o.name2})`, value: fmtNum(diff) },
      { label: "使用方法 Method", value: useWelch ? "Welch's t-test（不假設變異數相等）" : "Student's t-test（假設變異數相等）" },
      { label: "標準誤 Standard error", value: fmtNum(se) },
      { label: "t 統計量 t statistic", value: fmtNum(t) },
      { label: "自由度 Degrees of freedom", value: fmtNum(df, 2) },
      { label: "p 值 p-value", value: fmtP(p), note: `精確值 ${p.toExponential(3)}` },
      { label: `${confLabel(o.alpha)} 信賴區間 Confidence interval（平均差）`, value: fmtCI(ci[0], ci[1]) },
      { label: "效應量 Cohen's d", value: fmtNum(d), note: `大小：${interpretD(d)}` },
      {
        label: "Levene 變異數同質性檢定",
        value: lev ? `F(${lev.df1}, ${lev.df2}) = ${fmtNum(lev.f)}, p = ${fmtP(lev.p)}` : "—",
        note: lev ? (lev.p < o.settings.leveneAlpha ? "變異數可能不相等，建議使用 Welch" : "沒有證據顯示變異數不同") : undefined,
      },
    ],
    tables: [
      {
        title: "各組描述統計 Group descriptives",
        columns: ["組別", "n", "平均 Mean", "標準差 SD", "標準誤 SE"],
        rows: means.map((g) => [g.name, fmtInt(g.n), fmtNum(g.m), fmtNum(g.s), fmtNum(g.s / Math.sqrt(g.n))]),
      },
      {
        title: "Student vs Welch 比較",
        columns: ["方法", "t", "df", "p"],
        rows: [
          ["Student's t-test", fmtNum(tS), fmtNum(dfS, 2), fmtP(pFromT(tS, dfS, o.alt))],
          ["Welch's t-test", fmtNum(tW), fmtNum(dfW, 2), fmtP(pFromT(tW, dfW, o.alt))],
        ],
      },
    ],
    assumptions: checks,
    charts: [
      { id: "box", kind: "boxplot", title: "各組箱形圖 Box plot", yLabel: o.outcome, groups: [{ name: o.name1, values: g1 }, { name: o.name2, values: g2 }] },
      { id: "hist", kind: "histogram", title: "各組直方圖 Histogram", xLabel: o.outcome, series: [{ name: o.name1, values: g1 }, { name: o.name2, values: g2 }] },
      {
        id: "bars",
        kind: "bars",
        title: `各組平均數與 ${confLabel(o.alpha)} 信賴區間`,
        yLabel: o.outcome,
        categories: [o.name1, o.name2],
        values: [m1, m2],
        errors: means.map((g) => tInv(1 - o.alpha / 2, g.n - 1) * (g.s / Math.sqrt(g.n))),
      },
    ],
    interpretation: interpretationFrom({
      conclusion,
      sig,
      effectText: interpretD(d),
      ciText: fmtCI(ci[0], ci[1]),
      checks,
      businessExtra: `${o.name1} 比 ${o.name2}${diff >= 0 ? "高" : "低"} ${fmtNum(Math.abs(diff))}。`,
      extraNext: ["如有多於兩組，改用 One-way ANOVA；如要比較比例（例如轉換率），改用 Two-proportion Z-test。"],
    }),
    groupSizes: [{ name: o.name1, n: n1 }, { name: o.name2, n: n2 }],
  };
}
