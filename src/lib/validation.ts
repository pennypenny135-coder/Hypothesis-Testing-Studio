import type { CellValue, ColumnInfo, Dataset } from "@/types/excel";
import type { AnalysisConfig, Filter, Issue, Readiness, Recommendation, Severity, TestType } from "@/types/statistics";
import { isEmptyCell, isNumericCol, levelLabel, naturalCompare, toBinary, toNumber } from "@/lib/excel";
import { TEST_NAMES } from "@/lib/formatting";

export function defaultConfig(alpha = 0.05): AnalysisConfig {
  return {
    testType: "one-sample-t",
    alpha,
    alternative: "two-sided",
    outcome: null,
    before: null,
    after: null,
    group: null,
    factorA: null,
    factorB: null,
    pairingId: null,
    subjectId: null,
    timeVar: null,
    group1: null,
    group2: null,
    targetValue: null,
    popSd: null,
    zMode: "mean",
    equalVar: "welch",
    successValue: "1",
    includeInteraction: true,
    sphericityCorrection: "auto",
    filters: [],
    assumptions: {
      runNormality: true,
      runOutliers: true,
      runLevene: true,
      normalityAlpha: 0.05,
      leveneAlpha: 0.05,
      outlierMultiplier: 1.5,
    },
  };
}

export function findCol(ds: Dataset | null, name: string | null): ColumnInfo | undefined {
  if (!ds || !name) return undefined;
  return ds.columns.find((c) => c.name === name);
}

export function cellOf(ds: Dataset, r: number, col: ColumnInfo): CellValue {
  return ds.rows[r][col.index];
}

function matchFilter(ds: Dataset, r: number, f: Filter, col: ColumnInfo): boolean {
  const v = cellOf(ds, r, col);
  const target = f.value.trim();
  switch (f.op) {
    case "eq":
    case "neq": {
      const a = levelLabel(v).toLowerCase();
      const bnum = toNumber(target);
      const anum = toNumber(v);
      const eq = anum !== null && bnum !== null ? anum === bnum : a === target.toLowerCase();
      return f.op === "eq" ? eq : !eq;
    }
    case "contains":
      return levelLabel(v).toLowerCase().includes(target.toLowerCase());
    default: {
      const a = toNumber(v);
      const b = toNumber(target);
      if (a === null || b === null) return false;
      if (f.op === "gt") return a > b;
      if (f.op === "lt") return a < b;
      if (f.op === "gte") return a >= b;
      return a <= b;
    }
  }
}

export function applyFilters(ds: Dataset, filters: Filter[]): number[] {
  const active = filters
    .map((f) => ({ f, col: findCol(ds, f.column) }))
    .filter((x): x is { f: Filter; col: ColumnInfo } => !!x.col && x.f.value.trim() !== "");
  const out: number[] = [];
  for (let r = 0; r < ds.rows.length; r++) {
    if (active.every((a) => matchFilter(ds, r, a.f, a.col))) out.push(r);
  }
  return out;
}

export function sortedLevels(labels: Iterable<string>): string[] {
  return Array.from(new Set(labels)).sort(naturalCompare);
}

export function resolveTwoGroups(levels: string[], cfg: AnalysisConfig): [string, string] | null {
  const g1 = cfg.group1;
  const g2 = cfg.group2;
  if (g1 && g2 && g1 !== g2 && levels.includes(g1) && levels.includes(g2)) return [g1, g2];
  if (levels.length === 2) return [levels[0], levels[1]];
  return null;
}

const SLOT_LABELS = {
  outcome: "結果變數 Outcome Variable",
  group: "分組變數 Group Variable",
  factorA: "因子 A Factor A",
  factorB: "因子 B Factor B",
  pairingId: "配對 ID Pairing ID",
  before: "前測欄位 Before",
  after: "後測欄位 After",
  subjectId: "受試者 ID Subject ID",
  timeVar: "時間／條件變數 Time / Condition",
};

export function validateConfig(ds: Dataset | null, cfg: AnalysisConfig): Readiness {
  const issues: Issue[] = [];
  const add = (severity: Severity, message: string, fix?: string) => issues.push({ severity, message, fix });
  const result = (groupSizes: { name: string; n: number }[] = [], missingTotal = 0, rowsUsed = 0): Readiness => ({
    ok: !issues.some((i) => i.severity === "error"),
    issues,
    groupSizes,
    missingTotal,
    rowsUsed,
  });
  if (!ds) {
    add("error", "尚未載入 Excel 資料。", "請先到「資料 Data」頁上載 .xlsx 檔案，或到儀表板下載範例檔案試用。");
    return result();
  }
  const idx = applyFilters(ds, cfg.filters);
  if (idx.length === 0) {
    add("error", "套用篩選條件後沒有任何資料列。", "請放寬或移除篩選條件 (Filters)。");
    return result();
  }

  const used: ColumnInfo[] = [];
  const need = (slot: keyof typeof SLOT_LABELS, kind: "numeric" | "binary" | "any"): ColumnInfo | null => {
    const label = SLOT_LABELS[slot];
    const name = cfg[slot];
    if (!name) {
      add("error", `尚未選擇${label}。`, `請把左側欄位拖到「${label}」，或在下拉選單中選擇。`);
      return null;
    }
    const col = findCol(ds, name);
    if (!col) {
      add("error", `找不到欄位「${name}」（${label}）。`, "目前載入的 Excel 沒有此欄位，請重新選擇欄位，或確認 worksheet 與 header row。");
      return null;
    }
    used.push(col);
    if (col.type === "Empty") {
      add("error", `欄位「${col.name}」完全沒有資料。`, "請選擇其他有資料的欄位。");
      return null;
    }
    if (kind === "numeric") {
      if (!isNumericCol(col)) {
        if (col.type === "Binary") {
          add("warning", `欄位「${col.name}」只有兩種值（0/1 或 Yes/No），比較適合用比例檢定。`, "如要比較平均數，請確認這是否真的是數值欄位。");
        } else if (col.numericCount > 0 && col.numericCount / col.nonEmpty >= 0.5) {
          add("error", `數值欄位「${col.name}」包含 ${col.nonNumeric} 個文字（非數值）儲存格，例如「${col.samples.find((s) => toNumber(s) === null) ?? "文字"}」。`, "請在 Excel 清理該欄（移除文字、備註或 N/A），再重新上載。");
          return null;
        } else if (col.type === "Date") {
          add("error", `欄位「${col.name}」是日期欄位，不能作為數值結果變數。`, "請選擇數值欄位（Number / Currency / Percentage）。");
          return null;
        } else {
          add("error", `欄位「${col.name}」不是數值欄位（類型：${col.type}）。`, "請選擇 Number、Currency 或 Percentage 類型的欄位。");
          return null;
        }
      } else if (col.nonNumeric > 0) {
        add("warning", `數值欄位「${col.name}」有 ${col.nonNumeric} 個非數值儲存格，這些資料列會被排除。`, "建議先在 Excel 清理資料。");
      }
    }
    if (kind === "binary" && col.type !== "Binary") {
      add(
        "error",
        `欄位「${col.name}」不是有效的二元欄位：二元結果必須只包含 1 / 0、Yes / No 或 TRUE / FALSE（目前偵測為 ${col.type}，有 ${col.distinct} 種不同值）。`,
        "請在 Excel 把結果轉換成 1/0 或 Yes/No，並確保沒有其他文字。",
      );
      return null;
    }
    if (col.type === "Date" && col.unparsedDates > 0) {
      add("warning", `日期欄位「${col.name}」有 ${col.unparsedDates} 筆無法解析的日期。`, "請統一日期格式為 yyyy-mm-dd。");
    }
    return col;
  };
  const dup = (a: ColumnInfo | null, b: ColumnInfo | null, la: string, lb: string) => {
    if (a && b && a.name === b.name) add("error", `「${la}」與「${lb}」不能選擇同一個欄位（${a.name}）。`, "請為兩個位置選擇不同欄位。");
  };

  const numVal = (col: ColumnInfo, r: number) => toNumber(cellOf(ds, r, col));
  const binVal = (col: ColumnInfo, r: number) => toBinary(cellOf(ds, r, col));
  const labelVal = (col: ColumnInfo, r: number): string | null => {
    const v = cellOf(ds, r, col);
    return isEmptyCell(v) ? null : levelLabel(v);
  };
  const countLevels = (rows: number[], col: ColumnInfo) => {
    const m = new Map<string, number>();
    for (const r of rows) {
      const l = labelVal(col, r);
      if (l !== null) m.set(l, (m.get(l) ?? 0) + 1);
    }
    return m;
  };
  const sizesFrom = (m: Map<string, number>) => sortedLevels(m.keys()).map((k) => ({ name: k, n: m.get(k)! }));
  const checkTarget = (): boolean => {
    if (cfg.targetValue === null || Number.isNaN(cfg.targetValue)) {
      add("error", "尚未輸入目標值 (Target value)。", "請在右側設定輸入要比較的目標數值。");
      return false;
    }
    return true;
  };
  const groupChecks = (sizes: { name: string; n: number }[], need2: boolean, outcomeIsNumeric: boolean) => {
    if (sizes.length < 2) {
      add("error", `分組變數只有 ${sizes.length} 個組別，無法比較。`, "請選擇有 2 個或以上組別的欄位，或檢查篩選條件。");
      return;
    }
    if (need2 && sizes.length > 2) {
      const r = resolveTwoGroups(sizes.map((s) => s.name), cfg);
      if (!r) {
        add("error", `此測試只能比較 2 個組別，但「分組變數」有 ${sizes.length} 個組別。`, `請在右側選擇 Group 1 / Group 2，或改用 ${outcomeIsNumeric ? "One-way ANOVA" : "其他方法"}。`);
        return;
      }
      add("info", `分組變數有 ${sizes.length} 個組別，只會比較 ${r[0]} 與 ${r[1]}。`);
    }
    const small = sizes.filter((s) => s.n < 2);
    if (small.length) add("error", `組別「${small.map((s) => s.name).join("、")}」只有 1 筆資料，每組至少需要 2 筆。`, "請合併組別、移除該組別或補充資料。");
    const ns = sizes.map((s) => s.n);
    if (Math.max(...ns) / Math.max(1, Math.min(...ns)) > 3) {
      add("warning", "組別樣本數不平衡（最大組別超過最小組別 3 倍）。", "解讀結果時請小心，建議使用 Welch 類方法並查看 Levene 檢定。");
    }
    if (sizes.length > 30) add("warning", `分組變數有 ${sizes.length} 個組別，似乎不是分類欄位。`, "請確認選擇了正確的分組欄位（例如部門、版本）。");
  };

  let groupSizes: { name: string; n: number }[] = [];
  const t: TestType = cfg.testType;

  if (t === "one-sample-t" || (t === "one-sample-z" && cfg.zMode === "mean")) {
    const o = need("outcome", "numeric");
    checkTarget();
    if (t === "one-sample-z") {
      if (cfg.popSd === null || !(cfg.popSd > 0)) add("error", "Z 檢定需要已知的母體標準差 σ（必須大於 0）。", "請在右側輸入母體標準差；如果不知道，請改用 One-sample t-test。");
    }
    if (o) {
      const n = idx.filter((r) => numVal(o, r) !== null).length;
      groupSizes = [{ name: o.name, n }];
      if (n < 2) add("error", `有效樣本數只有 ${n}，至少需要 2 筆。`, "請補充資料或檢查欄位是否選擇正確。");
      else if (n < 30) add("warning", `樣本數 ${n} 偏少（建議 ≥ 30）。`, "請留意常態性假設。");
    }
  } else if (t === "one-sample-z") {
    const o = need("outcome", "binary");
    if (cfg.targetValue === null || !(cfg.targetValue > 0 && cfg.targetValue < 1)) add("error", "目標比例必須介乎 0 與 1 之間（例如 5% 請輸入 0.05）。", "請在右側輸入目標比例。");
    if (o) {
      const n = idx.filter((r) => binVal(o, r) !== null).length;
      groupSizes = [{ name: o.name, n }];
      if (n < 10) add("error", `有效樣本數只有 ${n}，比例 Z 檢定至少需要 10 筆。`, "請補充資料。");
    }
  } else if (t === "paired-t") {
    const id = need("pairingId", "any");
    const b = need("before", "numeric");
    const a = need("after", "numeric");
    dup(b, a, SLOT_LABELS.before, SLOT_LABELS.after);
    if (id && b && a) {
      const seen = new Set<string>();
      let dups = 0;
      let complete = 0;
      for (const r of idx) {
        const l = labelVal(id, r);
        if (l === null) continue;
        if (seen.has(l)) {
          dups++;
          continue;
        }
        seen.add(l);
        if (numVal(b, r) !== null && numVal(a, r) !== null) complete++;
      }
      groupSizes = [{ name: "完整配對", n: complete }];
      if (dups > 0) add("warning", `配對 ID 有 ${dups} 個重複，只會使用每個 ID 的第一筆。`, "如果同一個 ID 有多次測量，請先在 Excel 計算平均或改用 Repeated Measures ANOVA。");
      if (complete < seen.size) add("warning", `有 ${seen.size - complete} 個配對缺少前測或後測數值，會被排除。`);
      if (complete < 3) add("error", `完整配對只有 ${complete} 組，至少需要 3 組。`, "請補充資料。");
    }
  } else if (t === "independent-t" || t === "two-proportion-z") {
    const prop = t === "two-proportion-z";
    const o = need("outcome", prop ? "binary" : "numeric");
    const g = need("group", "any");
    dup(o, g, SLOT_LABELS.outcome, SLOT_LABELS.group);
    if (o && g) {
      const ok = idx.filter((r) => (prop ? binVal(o, r) !== null : numVal(o, r) !== null));
      const m = countLevels(ok, g);
      const sizes = sizesFrom(m);
      groupChecks(sizes, true, !prop);
      const two = resolveTwoGroups(sizes.map((s) => s.name), cfg);
      groupSizes = two ? sizes.filter((s) => two.includes(s.name)) : sizes;
      if (prop && two) {
        for (const nm of two) {
          if ((m.get(nm) ?? 0) < 10) add("warning", `組別「${nm}」樣本數少於 10，比例檢定的近似可能不準確。`);
        }
      }
    }
  } else if (t === "one-way-anova") {
    const o = need("outcome", "numeric");
    const g = need("group", "any");
    dup(o, g, SLOT_LABELS.outcome, SLOT_LABELS.group);
    if (o && g) {
      const ok = idx.filter((r) => numVal(o, r) !== null);
      const sizes = sizesFrom(countLevels(ok, g));
      groupSizes = sizes;
      groupChecks(sizes, false, true);
      if (sizes.length === 2) add("warning", "只有 2 個組別。One-way ANOVA 可以執行，但建議改用 Independent two-sample t-test。", "兩組比較時 t 檢定更直接，也可選用 Welch 校正。");
    }
  } else if (t === "two-way-anova") {
    const o = need("outcome", "numeric");
    const A = need("factorA", "any");
    const B = need("factorB", "any");
    dup(A, B, SLOT_LABELS.factorA, SLOT_LABELS.factorB);
    dup(o, A, SLOT_LABELS.outcome, SLOT_LABELS.factorA);
    dup(o, B, SLOT_LABELS.outcome, SLOT_LABELS.factorB);
    if (o && A && B && A.name !== B.name) {
      const cells = new Map<string, number>();
      const la = new Set<string>();
      const lb = new Set<string>();
      for (const r of idx) {
        if (numVal(o, r) === null) continue;
        const x = labelVal(A, r);
        const y = labelVal(B, r);
        if (x === null || y === null) continue;
        la.add(x);
        lb.add(y);
        const k = `${x} × ${y}`;
        cells.set(k, (cells.get(k) ?? 0) + 1);
      }
      const A2 = sortedLevels(la);
      const B2 = sortedLevels(lb);
      groupSizes = [];
      for (const x of A2) for (const y of B2) groupSizes.push({ name: `${x} × ${y}`, n: cells.get(`${x} × ${y}`) ?? 0 });
      if (A2.length < 2) add("error", `因子 A「${A.name}」只有 ${A2.length} 個組別，至少需要 2 個。`, "請選擇有 2 個或以上組別的因子。");
      if (B2.length < 2) add("error", `因子 B「${B.name}」只有 ${B2.length} 個組別，至少需要 2 個。`, "請選擇有 2 個或以上組別的因子。");
      const empty = groupSizes.filter((s) => s.n === 0);
      if (empty.length) add("error", `因子組合「${empty.map((e) => e.name).join("、")}」沒有任何資料。`, "每個因子組合都需要至少 1 筆（建議 ≥ 5 筆）資料；請合併組別或補充資料。");
      else {
        const total = groupSizes.reduce((s, c) => s + c.n, 0);
        if (total - groupSizes.length < 1) add("error", "每個因子組合只有 1 筆資料，無法估計誤差。", "請每個組合至少收集 2 筆資料。");
        const ns = groupSizes.map((s) => s.n);
        if (Math.min(...ns) < 5) add("warning", "有些因子組合的樣本數少於 5，結果可能不穩定。");
        if (Math.max(...ns) !== Math.min(...ns)) add("info", "各組合樣本數不相同（unbalanced），將使用 Type III 平方和。");
      }
    }
  } else if (t === "rm-anova") {
    const s = need("subjectId", "any");
    const tv = need("timeVar", "any");
    const o = need("outcome", "numeric");
    dup(s, tv, SLOT_LABELS.subjectId, SLOT_LABELS.timeVar);
    dup(o, s, SLOT_LABELS.outcome, SLOT_LABELS.subjectId);
    dup(o, tv, SLOT_LABELS.outcome, SLOT_LABELS.timeVar);
    if (s && tv && o && s.name !== tv.name) {
      const timeLevels = new Set<string>();
      const subj = new Map<string, Set<string>>();
      for (const r of idx) {
        if (numVal(o, r) === null) continue;
        const a = labelVal(s, r);
        const b = labelVal(tv, r);
        if (a === null || b === null) continue;
        timeLevels.add(b);
        if (!subj.has(a)) subj.set(a, new Set());
        subj.get(a)!.add(b);
      }
      const k = timeLevels.size;
      const completeN = Array.from(subj.values()).filter((x) => x.size === k).length;
      groupSizes = sortedLevels(timeLevels).map((l) => ({ name: l, n: Array.from(subj.values()).filter((x) => x.has(l)).length }));
      if (k < 3) add("error", `時間／條件變數只有 ${k} 個水平，Repeated Measures ANOVA 需要 3 個或以上。`, k === 2 ? "只有 2 個時間點請改用 Paired t-test（需轉為寬表格式）。" : "請選擇正確的時間／條件欄位。");
      if (k >= 3) {
        if (completeN < subj.size) add("warning", `有 ${subj.size - completeN} 位受試者沒有完整的 ${k} 個時間點，會被整位排除。`, "請補齊資料。");
        if (completeN < 3) add("error", `完整受試者只有 ${completeN} 位，至少需要 3 位。`, "請補充資料或檢查 Subject ID 與時間變數是否選擇正確。");
        if (completeN > 0 && completeN <= k) add("warning", "受試者人數不多於時間點數，無法計算 Mauchly 球形性檢定。");
      }
    }
  }

  // missing values in used columns
  let missingTotal = 0;
  for (const c of used) {
    for (const r of idx) if (isEmptyCell(cellOf(ds, r, c))) missingTotal++;
  }
  if (missingTotal > 0) add("info", `所用欄位共有 ${missingTotal} 個缺失儲存格，相關資料列會自動排除。`);
  const rowsUsed = groupSizes.reduce((s, g) => s + g.n, 0);
  return result(groupSizes, missingTotal, rowsUsed);
}

export function recommendTest(ds: Dataset | null, cfg: AnalysisConfig): Recommendation {
  const o = findCol(ds, cfg.outcome);
  const isBinary = o?.type === "Binary";
  const matched: string[] = [];
  const has = (v: string | null) => !!v && !!findCol(ds, v);
  if (has(cfg.before) && has(cfg.after)) {
    matched.push("2 個數值欄位（前測、後測）");
    if (cfg.pairingId) matched.push("Pairing ID");
    return {
      testType: "paired-t",
      matched,
      reason: `你選了前測與後測兩個數值欄位${cfg.pairingId ? "並指定 Pairing ID" : "（請另外指定 Pairing ID）"}，同一批對象的兩次測量適合用「成對樣本 t 檢定」。`,
    };
  }
  if (has(cfg.subjectId) && has(cfg.timeVar) && o) {
    matched.push("結果變數", "Subject ID", "時間／條件變數");
    return { testType: "rm-anova", matched, reason: "同一批受試者在 3 個或以上時間點／條件下被重複測量，適合用「重複測量變異數分析」。" };
  }
  if (o && has(cfg.factorA) && has(cfg.factorB)) {
    matched.push("結果變數", "Factor A", "Factor B");
    return { testType: "two-way-anova", matched, reason: "1 個數值結果加上兩個分類因子，可同時檢查兩個因子的主效應與交互作用，適合用「雙因子變異數分析」。" };
  }
  if (o && has(cfg.group)) {
    matched.push("結果變數", "分組變數");
    const g = findCol(ds, cfg.group)!;
    if (isBinary) {
      return { testType: "two-proportion-z", matched, reason: "結果是二元（1/0、Yes/No），要比較不同組別的成功比例，適合用「兩比例 Z 檢定」。" };
    }
    if (ds) {
      const idx = applyFilters(ds, cfg.filters);
      const levels = new Set<string>();
      for (const r of idx) {
        const v = cellOf(ds, r, g);
        if (!isEmptyCell(v) && toNumber(cellOf(ds, r, o)) !== null) levels.add(levelLabel(v));
      }
      if (levels.size >= 3) return { testType: "one-way-anova", matched, reason: `數值結果搭配 ${levels.size} 個獨立組別，適合用「單因子變異數分析 (One-way ANOVA)」。` };
      return { testType: "independent-t", matched, reason: `數值結果搭配 ${levels.size} 個獨立組別，適合用「獨立雙樣本 t 檢定」。` };
    }
  }
  if (o) {
    matched.push("結果變數");
    if (isBinary) {
      return { testType: "one-sample-z", matched: [...matched, "目標比例"], reason: "只有 1 個二元結果欄位，要與目標比例比較，適合用「單樣本 Z 檢定（比例）」。" };
    }
    if (cfg.popSd !== null && cfg.popSd > 0) {
      return { testType: "one-sample-z", matched: [...matched, "已知母體標準差", "目標值"], reason: "你提供了已知的母體標準差 σ 和目標值，適合用「單樣本 Z 檢定」。" };
    }
    return { testType: "one-sample-t", matched: [...matched, "目標值"], reason: "只有 1 個數值欄位，要與目標值比較（母體標準差未知），適合用「單樣本 t 檢定」。" };
  }
  return { testType: null, matched, reason: "請先把欄位拖到下方的位置（例如結果變數），App 會自動建議合適的檢定。" };
}

export function testLabel(t: TestType): string {
  return `${TEST_NAMES[t].zh} ${TEST_NAMES[t].en}`;
}
