import type { AssumptionCheck, AssumptionSettings, ChartSpec } from "@/types/statistics";
import { fmtInt, fmtNum, fmtP } from "@/lib/formatting";
import { fSf, mean, sd, solveLinear, tInv, tukeyInv, tukeyP } from "./basic";
import { balanceCheck, compact, independenceCheck, leveneCheck, normalityCheck, outlierCheck, qqPoints, sampleSizeCheck } from "./assumptions";
import { etaSquared, interpretEta, partialEtaSquared } from "./effectSize";
import { confLabel, interpretationFrom, type ResultCore } from "./common";

export interface NamedGroup {
  name: string;
  values: number[];
}

const NP_ANOVA = "Kruskal-Wallis 檢定";

export function oneWayAnova(
  groups: NamedGroup[],
  o: { alpha: number; settings: AssumptionSettings; outcome: string; groupVar: string },
): ResultCore {
  const k = groups.length;
  const all = groups.flatMap((g) => g.values);
  const N = all.length;
  const grand = mean(all);
  const stats = groups.map((g) => ({ name: g.name, n: g.values.length, m: mean(g.values), s: sd(g.values) }));
  let ssb = 0;
  let ssw = 0;
  groups.forEach((g, i) => {
    ssb += stats[i].n * (stats[i].m - grand) ** 2;
    for (const v of g.values) ssw += (v - stats[i].m) ** 2;
  });
  const dfb = k - 1;
  const dfw = N - k;
  const msb = ssb / dfb;
  const msw = ssw / dfw;
  const F = msb / msw;
  const p = fSf(F, dfb, dfw);
  const sst = ssb + ssw;
  const eta = etaSquared(ssb, sst);
  const sig = p < o.alpha;

  // Tukey HSD (Tukey-Kramer for unequal n)
  const qcrit = tukeyInv(1 - o.alpha, k, dfw);
  const pairs: { a: string; b: string; diff: number; se: number; q: number; p: number; lo: number; hi: number }[] = [];
  for (let i = 0; i < k; i++) {
    for (let j = i + 1; j < k; j++) {
      const diff = stats[i].m - stats[j].m;
      const se = Math.sqrt((msw / 2) * (1 / stats[i].n + 1 / stats[j].n));
      const q = Math.abs(diff) / se;
      const pp = tukeyP(q, k, dfw);
      pairs.push({ a: stats[i].name, b: stats[j].name, diff, se, q, p: pp, lo: diff - qcrit * se, hi: diff + qcrit * se });
    }
  }
  const sigPairs = pairs.filter((x) => x.p < o.alpha);
  const residuals = groups.flatMap((g, i) => g.values.map((v) => v - stats[i].m));
  const minN = Math.min(...stats.map((s) => s.n));

  const checks = compact<AssumptionCheck>([
    sampleSizeCheck(`最小組別 (n = ${minN})`, minN, 2, 15),
    balanceCheck(stats.map((s) => ({ name: s.name, n: s.n }))),
    ...groups.map((g) => normalityCheck(g.name, g.values, o.settings, NP_ANOVA, `normality-${g.name}`)),
    leveneCheck(groups.map((g) => g.values), o.settings, "Welch's ANOVA 或 Kruskal-Wallis 檢定"),
    ...groups.map((g) => outlierCheck(g.name, g.values, o.settings, `outliers-${g.name}`)),
    independenceCheck("每個人只能屬於一個組別。"),
  ]);

  const conclusion = sig
    ? `在顯著水平 α = ${o.alpha} 下，「${o.groupVar}」各組的平均「${o.outcome}」有統計上顯著的差異 (F(${dfb}, ${dfw}) = ${fmtNum(F)}, p = ${fmtP(p)})，即至少有一組的平均數與其他組不同。${
        sigPairs.length ? `Tukey HSD 顯示有顯著差異的組別：${sigPairs.map((x) => `${x.a} vs ${x.b}`).join("、")}。` : "但 Tukey HSD 未能指出具體哪兩組有差異（可能差異較小）。"
      }`
    : `在顯著水平 α = ${o.alpha} 下，沒有足夠證據顯示「${o.groupVar}」各組的平均「${o.outcome}」有差異 (F(${dfb}, ${dfw}) = ${fmtNum(F)}, p = ${fmtP(p)})。這不代表各組一定相同，只是目前資料不足以下結論。`;

  const ciHalf = stats.map((s) => tInv(1 - o.alpha / 2, Math.max(1, s.n - 1)) * (s.s / Math.sqrt(s.n)));
  const charts: ChartSpec[] = [
    { id: "bars", kind: "bars", title: `各組平均數與 ${confLabel(o.alpha)} 信賴區間 (Error bars)`, yLabel: o.outcome, categories: stats.map((s) => s.name), values: stats.map((s) => s.m), errors: ciHalf },
    { id: "box", kind: "boxplot", title: "各組箱形圖 Box plot by group", yLabel: o.outcome, groups },
    { id: "qq", kind: "qq", title: "殘差 Q-Q 圖 Normal Q-Q plot of residuals", points: qqPoints(residuals) },
  ];

  return {
    testType: "one-way-anova",
    nameZh: "單因子變異數分析",
    nameEn: "One-way ANOVA",
    question: `不同「${o.groupVar}」之間的平均「${o.outcome}」是否有差異？`,
    n: N,
    alpha: o.alpha,
    alternative: "two-sided",
    headline: { statLabel: "F", statValue: fmtNum(F), df: `${dfb}, ${dfw}`, p, pText: fmtP(p), significant: sig },
    stats: [
      { label: "組別數 Number of groups", value: String(k) },
      { label: "總樣本數 Total N", value: fmtInt(N) },
      { label: "整體平均 Overall mean", value: fmtNum(grand) },
      { label: "組間平方和 Between-group SS", value: fmtNum(ssb) },
      { label: "組內平方和 Within-group SS", value: fmtNum(ssw) },
      { label: "F 統計量 F statistic", value: fmtNum(F) },
      { label: "自由度 df1 (between), df2 (within)", value: `${dfb}, ${dfw}` },
      { label: "p 值 p-value", value: fmtP(p), note: `精確值 ${p.toExponential(3)}` },
      { label: "效應量 Eta-squared (η²)", value: fmtNum(eta), note: `大小：${interpretEta(eta)}；代表 ${(eta * 100).toFixed(1)}% 的變異可由分組解釋` },
    ],
    tables: [
      {
        title: "ANOVA 表 ANOVA table",
        columns: ["來源 Source", "SS", "df", "MS", "F", "p", "η²"],
        rows: [
          ["組間 Between", fmtNum(ssb), String(dfb), fmtNum(msb), fmtNum(F), fmtP(p), fmtNum(eta)],
          ["組內 Within", fmtNum(ssw), String(dfw), fmtNum(msw), "", "", ""],
          ["總計 Total", fmtNum(sst), String(N - 1), "", "", "", ""],
        ],
      },
      {
        title: "各組描述統計 Group descriptives",
        columns: ["組別", "n", "平均 Mean", "標準差 SD", "標準誤 SE"],
        rows: stats.map((s) => [s.name, fmtInt(s.n), fmtNum(s.m), fmtNum(s.s), fmtNum(s.s / Math.sqrt(s.n))]),
      },
      {
        title: "Tukey HSD 事後比較 Post-hoc pairwise comparisons",
        columns: ["比較", "平均差", "標準誤", "q", `調整後 p`, `${confLabel(o.alpha)} CI`, "顯著？"],
        rows: pairs.map((x) => [`${x.a} − ${x.b}`, fmtNum(x.diff), fmtNum(x.se), fmtNum(x.q), fmtP(x.p), `[${fmtNum(x.lo)}, ${fmtNum(x.hi)}]`, x.p < o.alpha ? "是 ✔" : "否"]),
        note: sig ? "ANOVA 顯著，Tukey HSD 結果可用作事後比較。" : "注意：ANOVA 整體檢定並不顯著，Tukey HSD 結果僅供參考，通常不需要做事後比較。",
      },
    ],
    assumptions: checks,
    charts,
    interpretation: interpretationFrom({
      conclusion,
      sig,
      effectText: interpretEta(eta),
      ciText: `各組平均數的 ${confLabel(o.alpha)} 信賴區間見圖表`,
      checks,
      businessExtra: sig
        ? `平均數最高的是「${[...stats].sort((a, b) => b.m - a.m)[0].name}」(${fmtNum([...stats].sort((a, b) => b.m - a.m)[0].m)})，最低的是「${[...stats].sort((a, b) => a.m - b.m)[0].name}」(${fmtNum([...stats].sort((a, b) => a.m - b.m)[0].m)})。`
        : "",
      extraNext: ["ANOVA 顯著後，請看 Tukey HSD 表找出具體哪些組別之間有差異。"],
    }),
    groupSizes: stats.map((s) => ({ name: s.name, n: s.n })),
  };
}

// ---------------- Two-way ANOVA (Type III SS via effect coding) ----------------
export interface TwoWayRow {
  a: string;
  b: string;
  y: number;
}

export function twoWayAnova(
  rows: TwoWayRow[],
  levelsA: string[],
  levelsB: string[],
  o: { alpha: number; settings: AssumptionSettings; outcome: string; nameA: string; nameB: string; interaction: boolean },
): ResultCore {
  const a = levelsA.length;
  const b = levelsB.length;
  const N = rows.length;
  const ia = new Map(levelsA.map((l, i) => [l, i]));
  const ib = new Map(levelsB.map((l, i) => [l, i]));
  const cells: number[][][] = Array.from({ length: a }, () => Array.from({ length: b }, () => [] as number[]));
  for (const r of rows) cells[ia.get(r.a)!][ib.get(r.b)!].push(r.y);
  for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) {
    if (cells[i][j].length === 0) throw new Error(`組合「${levelsA[i]} × ${levelsB[j]}」沒有任何資料，無法估計交互作用。請確認每個因子組合都至少有 1 筆（建議 ≥ 5 筆）資料。`);
  }
  const ybar = mean(rows.map((r) => r.y));
  const yc = rows.map((r) => r.y - ybar);
  const yy = yc.reduce((s, v) => s + v * v, 0);

  const effA = (i: number) => Array.from({ length: a - 1 }, (_, j) => (i === j ? 1 : i === a - 1 ? -1 : 0));
  const effB = (i: number) => Array.from({ length: b - 1 }, (_, j) => (i === j ? 1 : i === b - 1 ? -1 : 0));

  function sse(t: { A: boolean; B: boolean; AB: boolean }): { sse: number; p: number } {
    const p = 1 + (t.A ? a - 1 : 0) + (t.B ? b - 1 : 0) + (t.AB ? (a - 1) * (b - 1) : 0);
    const XtX = Array.from({ length: p }, () => new Array<number>(p).fill(0));
    const Xty = new Array<number>(p).fill(0);
    for (let r = 0; r < N; r++) {
      const ra = ia.get(rows[r].a)!;
      const rb = ib.get(rows[r].b)!;
      const ea = effA(ra);
      const eb = effB(rb);
      const x: number[] = [1];
      if (t.A) x.push(...ea);
      if (t.B) x.push(...eb);
      if (t.AB) for (const u of ea) for (const v of eb) x.push(u * v);
      for (let i = 0; i < p; i++) {
        Xty[i] += x[i] * yc[r];
        for (let j = i; j < p; j++) XtX[i][j] += x[i] * x[j];
      }
    }
    for (let i = 0; i < p; i++) for (let j = 0; j < i; j++) XtX[i][j] = XtX[j][i];
    const beta = solveLinear(XtX, Xty);
    let fit = 0;
    for (let i = 0; i < p; i++) fit += beta[i] * Xty[i];
    return { sse: Math.max(0, yy - fit), p };
  }

  const full = sse({ A: true, B: true, AB: o.interaction });
  const dfE = N - full.p;
  if (dfE < 1) throw new Error("每個因子組合只有 1 筆資料，沒有重複觀察值，無法估計誤差。請增加每組資料量，或取消「包含交互作用」。");
  const sseFull = full.sse;
  const mse = sseFull / dfE;
  const ssA = sse({ A: false, B: true, AB: o.interaction }).sse - sseFull;
  const ssB = sse({ A: true, B: false, AB: o.interaction }).sse - sseFull;
  const ssAB = o.interaction ? sse({ A: true, B: true, AB: false }).sse - sseFull : 0;
  const dfA = a - 1;
  const dfB = b - 1;
  const dfAB = (a - 1) * (b - 1);
  const effects = [
    { key: "A", label: `${o.nameA} (主效應 A)`, ss: Math.max(0, ssA), df: dfA },
    { key: "B", label: `${o.nameB} (主效應 B)`, ss: Math.max(0, ssB), df: dfB },
    ...(o.interaction ? [{ key: "AB", label: `${o.nameA} × ${o.nameB} (交互作用)`, ss: Math.max(0, ssAB), df: dfAB }] : []),
  ].map((e) => {
    const ms = e.ss / e.df;
    const F = ms / mse;
    const p = fSf(F, e.df, dfE);
    return { ...e, ms, F, p, peta: partialEtaSquared(e.ss, sseFull), sig: p < o.alpha };
  });

  const cellMeans = cells.map((row) => row.map((c) => mean(c)));
  const residuals: number[] = [];
  for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) for (const v of cells[i][j]) residuals.push(v - cellMeans[i][j]);
  const cellSizes = cells.flatMap((row, i) => row.map((c, j) => ({ name: `${levelsA[i]} × ${levelsB[j]}`, n: c.length })));
  const minCell = Math.min(...cellSizes.map((c) => c.n));
  const balanced = cellSizes.every((c) => c.n === cellSizes[0].n);

  const checks = compact<AssumptionCheck>([
    sampleSizeCheck(`最小組合 (n = ${minCell})`, minCell, 1, 10),
    {
      id: "balanced",
      category: "balance",
      title: "各組合樣本數平衡 Balanced cells",
      passed: balanced,
      severity: balanced ? "info" : "warning",
      statistic: cellSizes.map((c) => `${c.name}: ${c.n}`).join("； "),
      description: balanced ? "每個因子組合的樣本數相同（balanced design）。" : "各組合樣本數不相同（unbalanced），本工具使用 Type III 平方和，結果仍可解讀，但對變異數差異較敏感。",
      action: balanced ? undefined : "盡量收集相近的樣本數；解讀主效應時要小心。",
    },
    normalityCheck("殘差 Residuals", residuals, o.settings, "對資料取對數／轉換後再分析，或使用 Aligned Rank Transform ANOVA", "normality-resid"),
    leveneCheck(cells.flat(), o.settings, "對資料做轉換，或使用穩健的 (robust) ANOVA"),
    outlierCheck("殘差 Residuals", residuals, o.settings),
    independenceCheck("每個人只能屬於一個因子組合。"),
  ]);

  const sigEffects = effects.filter((e) => e.sig);
  const effText = (e: (typeof effects)[number]) => `${e.label}：F(${e.df}, ${dfE}) = ${fmtNum(e.F)}, p = ${fmtP(e.p)}`;
  const conclusion = `在顯著水平 α = ${o.alpha} 下，${effects.map((e) => `${e.sig ? "✔ " : "✘ "}${effText(e)}`).join("；")}。${
    sigEffects.length
      ? `具統計顯著性的效應：${sigEffects.map((e) => e.label).join("、")}。${effects.find((e) => e.key === "AB" && e.sig) ? "交互作用顯著，代表一個因素的影響會因另一個因素而不同，解讀主效應時要小心，請先看交互作用圖。" : ""}`
      : "沒有任何效應達到統計顯著。"
  }`;
  const head = effects[effects.length - 1];
  const sstTotal = yy;
  const charts: ChartSpec[] = [
    {
      id: "interaction",
      kind: "lines",
      title: `交互作用圖 Interaction plot（${o.nameA} × ${o.nameB}）`,
      yLabel: `平均 ${o.outcome}`,
      xLabel: o.nameA,
      categories: levelsA,
      showLegend: true,
      series: levelsB.map((lb, j) => ({
        name: `${o.nameB}: ${lb}`,
        values: levelsA.map((_, i) => cellMeans[i][j]),
        errors: levelsA.map((_, i) => (cells[i][j].length > 1 ? tInv(1 - o.alpha / 2, cells[i][j].length - 1) * (sd(cells[i][j]) / Math.sqrt(cells[i][j].length)) : 0)),
      })),
    },
    { id: "box", kind: "boxplot", title: "各因子組合箱形圖 Box plot by combination", yLabel: o.outcome, groups: levelsA.flatMap((la, i) => levelsB.map((lb, j) => ({ name: `${la} × ${lb}`, values: cells[i][j] }))) },
    { id: "qq", kind: "qq", title: "殘差 Q-Q 圖 Normal Q-Q plot of residuals", points: qqPoints(residuals) },
  ];
  // marginal means
  const margA = levelsA.map((_, i) => mean(cells[i].flat()));
  const margB = levelsB.map((_, j) => mean(cells.flatMap((r) => r[j])));
  const matrixRows = levelsA.map((la, i) => [la, ...levelsB.map((_, j) => `${fmtNum(cellMeans[i][j])} (n=${cells[i][j].length})`), fmtNum(margA[i])]);
  matrixRows.push(["邊際平均 Marginal", ...margB.map((v) => fmtNum(v)), fmtNum(ybar)]);

  return {
    testType: "two-way-anova",
    nameZh: "雙因子變異數分析",
    nameEn: "Two-way ANOVA",
    question: `「${o.nameA}」與「${o.nameB}」是否分別影響「${o.outcome}」${o.interaction ? "，兩者之間又是否有交互作用？" : "？"}`,
    n: N,
    alpha: o.alpha,
    alternative: "two-sided",
    headline: {
      statLabel: o.interaction ? "F (A×B)" : "F (A)",
      statValue: fmtNum(o.interaction ? head.F : effects[0].F),
      df: `${(o.interaction ? head : effects[0]).df}, ${dfE}`,
      p: o.interaction ? head.p : effects[0].p,
      pText: fmtP(o.interaction ? head.p : effects[0].p),
      significant: sigEffects.length > 0,
    },
    stats: [
      { label: "總樣本數 Total N", value: fmtInt(N) },
      { label: `因子 A「${o.nameA}」水平數`, value: String(a) },
      { label: `因子 B「${o.nameB}」水平數`, value: String(b) },
      { label: "整體平均 Overall mean", value: fmtNum(ybar) },
      { label: "誤差 MS (MSE) / df", value: `${fmtNum(mse)} / ${dfE}` },
      ...effects.flatMap((e) => [
        { label: `${e.label} — F (df ${e.df}, ${dfE})`, value: fmtNum(e.F) },
        { label: `${e.label} — p 值 p-value`, value: fmtP(e.p), note: e.sig ? "顯著" : "不顯著" },
        { label: `${e.label} — Partial η²`, value: fmtNum(e.peta), note: `大小：${interpretEta(e.peta)}` },
      ]),
    ],
    tables: [
      {
        title: "ANOVA 表 ANOVA table（Type III SS）",
        columns: ["來源 Source", "SS", "df", "MS", "F", "p", "Partial η²"],
        rows: [
          ...effects.map((e) => [e.label, fmtNum(e.ss), String(e.df), fmtNum(e.ms), fmtNum(e.F), fmtP(e.p), fmtNum(e.peta)]),
          ["誤差 Error", fmtNum(sseFull), String(dfE), fmtNum(mse), "", "", ""],
          ["總計 Total (corrected)", fmtNum(sstTotal), String(N - 1), "", "", "", ""],
        ],
        note: o.interaction ? undefined : "未包含交互作用：交互作用的變異已併入誤差項。",
      },
      {
        title: `組平均數矩陣 Group means matrix（列：${o.nameA}，欄：${o.nameB}）`,
        columns: [`${o.nameA} \\ ${o.nameB}`, ...levelsB, "邊際平均"],
        rows: matrixRows,
      },
    ],
    assumptions: checks,
    charts,
    interpretation: interpretationFrom({
      conclusion,
      sig: sigEffects.length > 0,
      effectText: interpretEta(Math.max(...effects.map((e) => e.peta))),
      ciText: "請參考交互作用圖中的誤差線",
      checks,
      extraNext: ["先看交互作用圖：若各線大致平行，代表沒有交互作用；若線交叉或斜率不同，代表兩個因素的影響互相依賴。"],
    }),
    groupSizes: cellSizes,
  };
}
