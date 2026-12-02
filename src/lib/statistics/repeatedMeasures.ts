import type { AssumptionCheck, AssumptionSettings, ChartSpec } from "@/types/statistics";
import { fmtInt, fmtNum, fmtP } from "@/lib/formatting";
import { chiSf, determinant, fSf, matMul, mean, pFromT, sd, tInv, trace, transpose } from "./basic";
import { compact, independenceCheck, normalityCheck, outlierCheck, qqPoints, sampleSizeCheck } from "./assumptions";
import { interpretEta, partialEtaSquared } from "./effectSize";
import { confLabel, interpretationFrom, type ResultCore } from "./common";

export interface Sphericity {
  w: number;
  chi: number;
  df: number;
  p: number;
  epsGG: number;
  epsHF: number;
}

/** Mauchly's test of sphericity + epsilons. matrix is n subjects × k conditions. */
export function mauchly(matrix: number[][]): Sphericity | null {
  const n = matrix.length;
  const k = matrix[0].length;
  if (k < 3 || n <= k) return null;
  const means = Array.from({ length: k }, (_, j) => mean(matrix.map((r) => r[j])));
  const S = Array.from({ length: k }, (_, i) =>
    Array.from({ length: k }, (_, j) => {
      let s = 0;
      for (const r of matrix) s += (r[i] - means[i]) * (r[j] - means[j]);
      return s / (n - 1);
    }),
  );
  const p = k - 1;
  const C = Array.from({ length: p }, (_, r) => {
    const row = new Array<number>(k).fill(0);
    const norm = Math.sqrt((r + 1) * (r + 2));
    for (let c = 0; c <= r; c++) row[c] = 1 / norm;
    row[r + 1] = -(r + 1) / norm;
    return row;
  });
  const M = matMul(matMul(C, S), transpose(C));
  const trM = trace(M);
  const detM = determinant(M);
  const W = detM / Math.pow(trM / p, p);
  if (!(W > 0) || !Number.isFinite(W)) return null;
  const f = n - 1 - (2 * p * p + p + 2) / (6 * p);
  const chi = -f * Math.log(W);
  const df = (p * (p + 1)) / 2 - 1;
  const pv = chiSf(chi, df);
  const eps = (trM * trM) / (p * trace(matMul(M, M)));
  const epsGG = Math.min(1, Math.max(1 / p, eps));
  const hf = (n * p * eps - 2) / (p * (n - 1 - p * eps));
  const epsHF = Math.min(1, Math.max(epsGG, hf));
  return { w: W, chi, df, p: pv, epsGG, epsHF };
}

export function rmAnova(
  subjects: string[],
  levels: string[],
  matrix: number[][],
  o: {
    alpha: number;
    settings: AssumptionSettings;
    outcome: string;
    timeName: string;
    correction: "auto" | "gg" | "none";
    incomplete: number;
    totalSubjects: number;
  },
): ResultCore {
  const n = matrix.length;
  const k = levels.length;
  const all = matrix.flat();
  const gm = mean(all);
  const condMeans = levels.map((_, j) => mean(matrix.map((r) => r[j])));
  const subjMeans = matrix.map((r) => mean(r));
  let sst = 0;
  for (const v of all) sst += (v - gm) ** 2;
  const ssSubj = subjMeans.reduce((s, m) => s + k * (m - gm) ** 2, 0);
  const ssCond = condMeans.reduce((s, m) => s + n * (m - gm) ** 2, 0);
  const ssErr = Math.max(0, sst - ssSubj - ssCond);
  const df1 = k - 1;
  const df2 = (n - 1) * (k - 1);
  const msCond = ssCond / df1;
  const msErr = ssErr / df2;
  const F = msCond / msErr;
  const pU = fSf(F, df1, df2);
  const peta = partialEtaSquared(ssCond, ssErr);
  const sph = mauchly(matrix);
  const applyGG = sph ? (o.correction === "gg" || (o.correction === "auto" && sph.p < o.alpha)) : false;
  const eps = applyGG && sph ? sph.epsGG : 1;
  const df1c = df1 * eps;
  const df2c = df2 * eps;
  const pC = applyGG ? fSf(F, df1c, df2c) : pU;
  const pFinal = applyGG ? pC : pU;
  const sig = pFinal < o.alpha;

  const residuals: number[] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) residuals.push(matrix[i][j] - subjMeans[i] - condMeans[j] + gm);

  // Bonferroni pairwise paired t tests
  const m = (k * (k - 1)) / 2;
  const pairRows: string[][] = [];
  for (let i = 0; i < k; i++) {
    for (let j = i + 1; j < k; j++) {
      const d = matrix.map((r) => r[j] - r[i]);
      const md = mean(d);
      const sdd = sd(d);
      const t = sdd > 0 ? md / (sdd / Math.sqrt(n)) : 0;
      const pr = pFromT(t, n - 1, "two-sided");
      const padj = Math.min(1, pr * m);
      pairRows.push([`${levels[j]} − ${levels[i]}`, fmtNum(md), fmtNum(t), String(n - 1), fmtP(pr), fmtP(padj), padj < o.alpha ? "是 ✔" : "否"]);
    }
  }

  const byTime = levels.map((l, j) => ({ name: l, values: matrix.map((r) => r[j]) }));
  const sphCheck: AssumptionCheck = sph
    ? {
        id: "sphericity",
        category: "sphericity",
        title: "球形性 Sphericity (Mauchly's test)",
        passed: sph.p >= o.alpha,
        severity: sph.p >= o.alpha ? "info" : "warning",
        statistic: `W = ${fmtNum(sph.w, 4)}, χ²(${sph.df}) = ${fmtNum(sph.chi)}, p = ${fmtP(sph.p)}；GG ε = ${fmtNum(sph.epsGG, 3)}，HF ε = ${fmtNum(sph.epsHF, 3)}`,
        description:
          sph.p >= o.alpha
            ? "各時間點兩兩差異的變異數相近，球形性假設成立，可使用未校正的 F 檢定。"
            : `球形性假設不成立。${applyGG ? "已自動套用 Greenhouse-Geisser 校正，結果以校正後 p 值為準。" : "你選擇了不校正，結果可能偏向顯著 (liberal)。"}`,
        action: sph.p >= o.alpha ? undefined : "以 Greenhouse-Geisser 校正後的結果為準。",
        alternative: sph.p >= o.alpha ? undefined : "Greenhouse-Geisser / Huynh-Feldt 校正，或 Friedman 檢定、混合效應模型 (mixed model)",
      }
    : {
        id: "sphericity",
        category: "sphericity",
        title: "球形性 Sphericity",
        passed: true,
        severity: "info",
        description: k < 3 ? "只有 2 個條件時球形性必然成立，不需要檢驗。" : "受試者人數不足（需多於條件數），無法計算 Mauchly 檢定。",
      };
  const pairCheck: AssumptionCheck = {
    id: "complete",
    category: "pairing",
    title: "完整配對 Complete pairs",
    passed: o.incomplete === 0,
    severity: o.incomplete === 0 ? "info" : "warning",
    statistic: `受試者 ${o.totalSubjects} 位，完整 ${n} 位，被排除 ${o.incomplete} 位`,
    description: o.incomplete === 0 ? "每位受試者在所有時間點都有數值。" : "有受試者缺少某些時間點的數值，已整位排除（Repeated Measures ANOVA 需要完整資料）。",
    action: o.incomplete === 0 ? undefined : "補齊缺失數值，或使用能處理缺失值的混合效應模型。",
    alternative: o.incomplete === 0 ? undefined : "Linear mixed-effects model",
  };
  const checks = compact<AssumptionCheck>([
    sampleSizeCheck("受試者人數", n, 3, 20),
    pairCheck,
    normalityCheck("殘差 Residuals", residuals, o.settings, "Friedman 檢定", "normality-resid"),
    sphCheck,
    ...(k <= 6 ? byTime.map((g) => outlierCheck(g.name, g.values, o.settings, `outliers-${g.name}`)) : [outlierCheck("全部數值", all, o.settings)]),
    independenceCheck("不同受試者之間必須互相獨立。"),
  ]);

  const dfTxt = applyGG ? `${fmtNum(df1c, 2)}, ${fmtNum(df2c, 2)}` : `${df1}, ${df2}`;
  const conclusion = sig
    ? `在顯著水平 α = ${o.alpha} 下，同一批對象在不同「${o.timeName}」之間的平均「${o.outcome}」有統計上顯著的變化 (F(${dfTxt}) = ${fmtNum(F)}, p = ${fmtP(pFinal)}${applyGG ? "，Greenhouse-Geisser 校正" : ""})。至少有兩個時間點的平均數不同，請參考下方 Bonferroni 兩兩比較。`
    : `在顯著水平 α = ${o.alpha} 下，沒有足夠證據顯示不同「${o.timeName}」之間的平均「${o.outcome}」有變化 (F(${dfTxt}) = ${fmtNum(F)}, p = ${fmtP(pFinal)})。這不代表完全沒有變化，只是目前資料不足以下結論。`;

  const maxLines = 100;
  const step = Math.max(1, Math.ceil(n / maxLines));
  const lineSeries = matrix
    .map((r, i) => ({ name: subjects[i], values: r as (number | null)[] }))
    .filter((_, i) => i % step === 0) as { name: string; values: (number | null)[]; emphasis?: boolean; errors?: number[] }[];
  lineSeries.push({ name: "平均 Mean", values: condMeans, emphasis: true });
  const charts: ChartSpec[] = [
    { id: "subjects", kind: "lines", title: `各受試者折線圖 Line chart by subject（最多顯示 ${maxLines} 位）`, yLabel: o.outcome, xLabel: o.timeName, categories: levels, series: lineSeries },
    {
      id: "trend",
      kind: "lines",
      title: `平均趨勢圖 Mean trend（含 ${confLabel(o.alpha)} 信賴區間）`,
      yLabel: `平均 ${o.outcome}`,
      xLabel: o.timeName,
      categories: levels,
      series: [{ name: "平均 Mean", values: condMeans, errors: byTime.map((g) => tInv(1 - o.alpha / 2, n - 1) * (sd(g.values) / Math.sqrt(n))), emphasis: true }],
    },
    { id: "box", kind: "boxplot", title: "各時間點箱形圖 Box plot by time point", yLabel: o.outcome, groups: byTime },
    { id: "qq", kind: "qq", title: "殘差 Q-Q 圖 Normal Q-Q plot of residuals", points: qqPoints(residuals) },
  ];

  const anovaRows: string[][] = [
    [`${o.timeName}（未校正 uncorrected）`, fmtNum(ssCond), String(df1), fmtNum(msCond), fmtNum(F), fmtP(pU), fmtNum(peta)],
  ];
  if (sph && k >= 3) {
    anovaRows.push([`${o.timeName}（Greenhouse-Geisser, ε = ${fmtNum(sph.epsGG, 3)}）`, fmtNum(ssCond), fmtNum(df1 * sph.epsGG, 2), fmtNum(ssCond / (df1 * sph.epsGG)), fmtNum(F), fmtP(fSf(F, df1 * sph.epsGG, df2 * sph.epsGG)), fmtNum(peta)]);
  }
  anovaRows.push(
    ["受試者 Subjects", fmtNum(ssSubj), String(n - 1), fmtNum(ssSubj / (n - 1)), "", "", ""],
    ["誤差 Error", fmtNum(ssErr), String(df2), fmtNum(msErr), "", "", ""],
    ["總計 Total", fmtNum(sst), String(n * k - 1), "", "", "", ""],
  );

  return {
    testType: "rm-anova",
    nameZh: "重複測量變異數分析",
    nameEn: "Repeated Measures ANOVA",
    question: `同一批對象在不同「${o.timeName}」之間的平均「${o.outcome}」是否有變化？`,
    n,
    alpha: o.alpha,
    alternative: "two-sided",
    headline: { statLabel: applyGG ? "F (GG)" : "F", statValue: fmtNum(F), df: dfTxt, p: pFinal, pText: fmtP(pFinal), significant: sig },
    stats: [
      { label: "受試者人數 Number of subjects", value: fmtInt(n) },
      { label: "時間點／條件數 Number of time points", value: String(k) },
      ...byTime.map((g, j) => ({ label: `平均 Mean — ${g.name}`, value: fmtNum(condMeans[j]), note: `SD = ${fmtNum(sd(g.values))}` })),
      { label: "F 統計量 F statistic（within-subject effect）", value: fmtNum(F) },
      { label: "自由度 Degrees of freedom", value: `${df1}, ${df2}` },
      { label: "p 值 p-value（未校正）", value: fmtP(pU) },
      { label: "Partial η²", value: fmtNum(peta), note: `大小：${interpretEta(peta)}` },
      ...(sph
        ? [
            { label: "Mauchly's W", value: fmtNum(sph.w, 4), note: `χ²(${sph.df}) = ${fmtNum(sph.chi)}, p = ${fmtP(sph.p)}` },
            { label: "Greenhouse-Geisser ε", value: fmtNum(sph.epsGG, 4), note: `Huynh-Feldt ε = ${fmtNum(sph.epsHF, 4)}` },
            { label: "GG 校正後結果 Corrected result", value: `F(${fmtNum(df1 * sph.epsGG, 2)}, ${fmtNum(df2 * sph.epsGG, 2)}) = ${fmtNum(F)}, p = ${fmtP(fSf(F, df1 * sph.epsGG, df2 * sph.epsGG))}`, note: applyGG ? "已採用此結果作為主要結論" : "目前設定下沒有採用校正" },
          ]
        : []),
    ],
    tables: [
      { title: "ANOVA 表 Within-subjects ANOVA table", columns: ["來源 Source", "SS", "df", "MS", "F", "p", "Partial η²"], rows: anovaRows },
      {
        title: "各時間點描述統計 Descriptives",
        columns: ["時間點", "n", "平均 Mean", "標準差 SD"],
        rows: byTime.map((g, j) => [g.name, fmtInt(n), fmtNum(condMeans[j]), fmtNum(sd(g.values))]),
      },
      {
        title: "兩兩比較 Pairwise paired t-tests（Bonferroni 調整）",
        columns: ["比較", "平均差", "t", "df", "p", "調整後 p", "顯著？"],
        rows: pairRows,
        note: sig ? "整體檢定顯著，可由此表找出哪些時間點之間有差異。" : "整體檢定不顯著，兩兩比較僅供參考。",
      },
    ],
    assumptions: checks,
    charts,
    interpretation: interpretationFrom({
      conclusion,
      sig,
      effectText: interpretEta(peta),
      ciText: "各時間點平均數的信賴區間見平均趨勢圖",
      checks,
      businessExtra: `平均數由「${levels[0]}」的 ${fmtNum(condMeans[0])} 變為「${levels[k - 1]}」的 ${fmtNum(condMeans[k - 1])}。`,
      extraNext: ["如果你有對照組，建議使用混合設計 (mixed ANOVA) 以分辨時間效應與介入效應。"],
    }),
    groupSizes: levels.map((l) => ({ name: l, n })),
  };
}
