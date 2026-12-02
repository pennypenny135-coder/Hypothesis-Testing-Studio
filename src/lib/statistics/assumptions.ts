import type { AssumptionCheck, AssumptionSettings } from "@/types/statistics";
import { fSf, mean, median, normCdf, normInv, quantileSorted, sortedCopy } from "./basic";
import { fmtNum, fmtP } from "@/lib/formatting";

const C1 = [0, 0.221157, -0.147981, -2.07119, 4.434685, -2.706056];
const C2 = [0, 0.042981, -0.293762, -1.752461, 5.682633, -3.582633];
const C3 = [0.544, -0.39978, 0.025054, -6.714e-4];
const C4 = [1.3822, -0.77857, 0.062767, -0.0020322];
const C5 = [-1.5861, -0.31082, -0.083751, 0.0038915];
const C6 = [-0.4803, -0.082676, 0.0030302];
const G = [-2.273, 0.459];

function poly(cc: number[], x: number): number {
  let r = 0;
  for (let i = cc.length - 1; i >= 0; i--) r = r * x + cc[i];
  return r;
}

/** Shapiro-Wilk W test (Royston 1992 / AS R94). Returns null if not computable. */
export function shapiroWilk(input: number[]): { w: number; p: number; n: number } | null {
  let x = sortedCopy(input.filter((v) => Number.isFinite(v)));
  let n = x.length;
  if (n < 3) return null;
  if (n > 5000) {
    const step = (n - 1) / 4999;
    const src = x;
    x = Array.from({ length: 5000 }, (_, i) => src[Math.round(i * step)]);
    n = 5000;
  }
  const range = x[n - 1] - x[0];
  if (range < 1e-12) return null;
  const nn2 = Math.floor(n / 2);
  const a = new Array<number>(nn2 + 1).fill(0);
  if (n === 3) {
    a[1] = Math.SQRT1_2;
  } else {
    const an25 = n + 0.25;
    const m = new Array<number>(nn2 + 1).fill(0);
    let summ2 = 0;
    for (let i = 1; i <= nn2; i++) {
      m[i] = normInv((i - 0.375) / an25);
      summ2 += m[i] * m[i];
    }
    summ2 *= 2;
    const ssumm2 = Math.sqrt(summ2);
    const rsn = 1 / Math.sqrt(n);
    const a1 = poly(C1, rsn) - m[1] / ssumm2;
    let i1: number;
    let fac: number;
    if (n > 5) {
      i1 = 3;
      const a2 = -m[2] / ssumm2 + poly(C2, rsn);
      fac = Math.sqrt((summ2 - 2 * m[1] * m[1] - 2 * m[2] * m[2]) / (1 - 2 * a1 * a1 - 2 * a2 * a2));
      a[2] = a2;
    } else {
      i1 = 2;
      fac = Math.sqrt((summ2 - 2 * m[1] * m[1]) / (1 - 2 * a1 * a1));
    }
    a[1] = a1;
    for (let i = i1; i <= nn2; i++) a[i] = -m[i] / fac;
  }
  const mu = mean(x);
  let ssd = 0;
  for (const v of x) ssd += (v - mu) * (v - mu);
  let b = 0;
  for (let i = 1; i <= nn2; i++) b += a[i] * (x[n - i] - x[i - 1]);
  const w = Math.min(1, (b * b) / ssd);
  let p: number;
  if (n === 3) {
    p = 1.90985931710274 * (Math.asin(Math.sqrt(w)) - 1.0471975511966);
    p = Math.max(0, Math.min(1, p));
  } else {
    const y = Math.log(1 - w);
    if (n <= 11) {
      const gamma = poly(G, n);
      if (y >= gamma) {
        p = 1e-99;
      } else {
        const yy = -Math.log(gamma - y);
        const mm = poly(C3, n);
        const s = Math.exp(poly(C4, n));
        p = 1 - normCdf((yy - mm) / s);
      }
    } else {
      const xx = Math.log(n);
      const mm = poly(C5, xx);
      const s = Math.exp(poly(C6, xx));
      p = 1 - normCdf((y - mm) / s);
    }
  }
  return { w, p: Math.max(0, Math.min(1, p)), n };
}

/** Brown-Forsythe (median-centred Levene) test */
export function levene(groups: number[][]): { f: number; df1: number; df2: number; p: number } | null {
  const gs = groups.filter((g) => g.length > 0);
  const k = gs.length;
  const N = gs.reduce((s, g) => s + g.length, 0);
  if (k < 2 || N - k < 1) return null;
  const z = gs.map((g) => {
    const med = median(g);
    return g.map((v) => Math.abs(v - med));
  });
  const grand = mean(z.flat());
  let ssb = 0;
  let ssw = 0;
  for (const zi of z) {
    const m = mean(zi);
    ssb += zi.length * (m - grand) * (m - grand);
    for (const v of zi) ssw += (v - m) * (v - m);
  }
  if (ssw <= 1e-12) return { f: 0, df1: k - 1, df2: N - k, p: 1 };
  const f = ssb / (k - 1) / (ssw / (N - k));
  return { f, df1: k - 1, df2: N - k, p: fSf(f, k - 1, N - k) };
}

export function iqrOutliers(x: number[], mult = 1.5) {
  const s = sortedCopy(x);
  const q1 = quantileSorted(s, 0.25);
  const q3 = quantileSorted(s, 0.75);
  const iqr = q3 - q1;
  const lower = q1 - mult * iqr;
  const upper = q3 + mult * iqr;
  const outliers = x.filter((v) => v < lower || v > upper);
  return { q1, q3, iqr, lower, upper, outliers, count: outliers.length };
}

export function qqPoints(x: number[]): [number, number][] {
  const s = sortedCopy(x);
  const n = s.length;
  return s.map((v, i) => [normInv((i + 1 - 0.375) / (n + 0.25)), v] as [number, number]);
}

// ---------- check builders ----------
export function normalityCheck(
  label: string,
  x: number[],
  s: AssumptionSettings,
  nonParametric: string,
  id = "normality",
): AssumptionCheck | null {
  if (!s.runNormality) return null;
  const sw = shapiroWilk(x);
  const title = `常態性 Normality — ${label}`;
  if (!sw) {
    return {
      id,
      category: "normality",
      title,
      passed: false,
      severity: "info",
      description: x.length < 3 ? "樣本數少於 3，無法執行 Shapiro-Wilk 檢定。" : "所有數值完全相同，無法執行 Shapiro-Wilk 檢定。",
      action: "請增加樣本數，或確認資料是否輸入正確。",
    };
  }
  const ok = sw.p >= s.normalityAlpha;
  const big = x.length >= 30;
  return {
    id,
    category: "normality",
    title,
    passed: ok,
    severity: ok ? "info" : big ? "warning" : "warning",
    statistic: `Shapiro-Wilk W = ${fmtNum(sw.w, 4)}, p = ${fmtP(sw.p)}, n = ${sw.n}`,
    description: ok
      ? "資料沒有明顯偏離常態分布，可以放心使用此檢定。"
      : big
        ? "資料與常態分布有顯著差異，但樣本數 ≥ 30 時，平均數的檢定通常仍相當穩健（中央極限定理）。"
        : "資料與常態分布有顯著差異，而樣本數不大，檢定結果可能不夠可靠。",
    action: ok ? undefined : "請查看 Q-Q plot 和直方圖，確認是偏態還是少數極端值造成。可考慮轉換數據（例如取對數）。",
    alternative: ok ? undefined : nonParametric,
  };
}

export function outlierCheck(label: string, x: number[], s: AssumptionSettings, id = "outliers"): AssumptionCheck | null {
  if (!s.runOutliers || x.length < 4) return null;
  const o = iqrOutliers(x, s.outlierMultiplier);
  const title = `離群值 Outliers (IQR) — ${label}`;
  if (o.count === 0) {
    return {
      id,
      category: "outliers",
      title,
      passed: true,
      severity: "info",
      statistic: `範圍 [${fmtNum(o.lower)}, ${fmtNum(o.upper)}]`,
      description: `未發現超出 Q1 − ${s.outlierMultiplier}×IQR 與 Q3 + ${s.outlierMultiplier}×IQR 的離群值。`,
    };
  }
  const ratio = o.count / x.length;
  return {
    id,
    category: "outliers",
    title,
    passed: false,
    severity: ratio > 0.05 ? "warning" : "info",
    statistic: `${o.count} 個離群值（${(ratio * 100).toFixed(1)}%），正常範圍 [${fmtNum(o.lower)}, ${fmtNum(o.upper)}]`,
    description: "發現可能的離群值。離群值會拉高或拉低平均數與標準差，影響結果。",
    action: "先檢查這些數值是否輸入錯誤；如果是真實數據，請同時比較有／無離群值的結果。",
    alternative: "使用不受離群值影響的非參數檢定，或用中位數 (median) 描述數據。",
  };
}

export function leveneCheck(groups: number[][], s: AssumptionSettings, alternative: string, id = "levene"): AssumptionCheck | null {
  if (!s.runLevene) return null;
  const r = levene(groups);
  if (!r) return null;
  const ok = r.p >= s.leveneAlpha;
  return {
    id,
    category: "variance",
    title: "變異數同質性 Equal variance (Levene / Brown-Forsythe)",
    passed: ok,
    severity: ok ? "info" : "warning",
    statistic: `F(${r.df1}, ${r.df2}) = ${fmtNum(r.f)}, p = ${fmtP(r.p)}`,
    description: ok ? "各組的離散程度相近，變異數同質性假設成立。" : "各組的離散程度有顯著差異，變異數同質性假設可能不成立。",
    action: ok ? undefined : "改用對變異數差異較穩健的方法。",
    alternative: ok ? undefined : alternative,
  };
}

export function sampleSizeCheck(label: string, n: number, min: number, recommended: number, id = "sample-size"): AssumptionCheck {
  if (n < min) {
    return {
      id,
      category: "sample",
      title: `樣本數 Sample size — ${label}`,
      passed: false,
      severity: "error",
      statistic: `n = ${n}`,
      description: `樣本數只有 ${n}，少於最低要求 ${min}，無法進行可靠的檢定。`,
      action: `請補充資料，至少需要 ${min} 筆，建議 ${recommended} 筆或以上。`,
    };
  }
  if (n < recommended) {
    return {
      id,
      category: "sample",
      title: `樣本數 Sample size — ${label}`,
      passed: false,
      severity: "warning",
      statistic: `n = ${n}`,
      description: `樣本數 ${n} 偏少（建議 ${recommended} 筆以上），檢定力 (power) 可能不足，也較受常態性影響。`,
      action: "解讀「沒有顯著差異」時要特別小心；可能只是因為資料不夠多。",
    };
  }
  return {
    id,
    category: "sample",
    title: `樣本數 Sample size — ${label}`,
    passed: true,
    severity: "info",
    statistic: `n = ${n}`,
    description: "樣本數足夠。",
  };
}

export function independenceCheck(extra?: string): AssumptionCheck {
  return {
    id: "independence",
    category: "independence",
    title: "獨立性 Independence",
    passed: true,
    severity: "info",
    description: `此假設無法由資料自動檢驗，請自行確認：每一筆觀察值之間互不影響（例如同一個人不會在不同組別重複出現）。${extra ?? ""}`,
    action: "如果同一批人被重複測量，應改用 Paired t-test 或 Repeated Measures ANOVA。",
  };
}

export function missingCheck(totalMissing: number, rowsTotal: number, details: string): AssumptionCheck {
  return {
    id: "missing",
    category: "missing",
    title: "缺失值 Missing values",
    passed: totalMissing === 0,
    severity: totalMissing === 0 ? "info" : totalMissing / Math.max(1, rowsTotal) > 0.1 ? "warning" : "info",
    statistic: `缺失 / 無效 ${totalMissing} 筆（共 ${rowsTotal} 行）`,
    description: totalMissing === 0 ? "所用欄位沒有缺失值。" : `分析時已自動排除含缺失或無效數值的資料列。${details}`,
    action: totalMissing === 0 ? undefined : "如果缺失並非隨機（例如特定客戶沒有填寫），結果可能有偏差，請留意。",
  };
}

export function balanceCheck(sizes: { name: string; n: number }[]): AssumptionCheck | null {
  if (sizes.length < 2) return null;
  const ns = sizes.map((s) => s.n);
  const mx = Math.max(...ns);
  const mn = Math.min(...ns);
  const ratio = mx / Math.max(1, mn);
  return {
    id: "balance",
    category: "balance",
    title: "組別樣本數平衡 Group balance",
    passed: ratio <= 1.5,
    severity: ratio > 3 ? "warning" : "info",
    statistic: sizes.map((s) => `${s.name}: ${s.n}`).join("； "),
    description: ratio <= 1.5 ? "各組樣本數相近。" : `最大組別與最小組別的樣本數比例為 ${ratio.toFixed(1)} 倍，組別樣本數不平衡。`,
    action: ratio <= 1.5 ? undefined : "樣本數不平衡時，變異數不同的影響會更大，建議同時查看 Levene 檢定及使用 Welch 類方法。",
  };
}

export function compact<T>(arr: (T | null | undefined)[]): T[] {
  return arr.filter((x): x is T => x !== null && x !== undefined);
}
