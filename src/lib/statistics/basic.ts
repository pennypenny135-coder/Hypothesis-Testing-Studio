import jStat from "jstat";
import type { Alternative } from "@/types/statistics";

export function sum(x: number[]): number {
  let s = 0;
  for (const v of x) s += v;
  return s;
}

export function mean(x: number[]): number {
  return x.length ? sum(x) / x.length : NaN;
}

export function variance(x: number[]): number {
  const n = x.length;
  if (n < 2) return NaN;
  const m = mean(x);
  let s = 0;
  for (const v of x) s += (v - m) * (v - m);
  return s / (n - 1);
}

export function sd(x: number[]): number {
  return Math.sqrt(variance(x));
}

export function sortedCopy(x: number[]): number[] {
  return [...x].sort((a, b) => a - b);
}

/** quantile on a sorted array, type-7 (same as Excel QUARTILE.INC / R default) */
export function quantileSorted(s: number[], p: number): number {
  const n = s.length;
  if (!n) return NaN;
  if (n === 1) return s[0];
  const h = (n - 1) * p;
  const lo = Math.floor(h);
  const hi = Math.ceil(h);
  return s[lo] + (h - lo) * (s[hi] - s[lo]);
}

export function median(x: number[]): number {
  return quantileSorted(sortedCopy(x), 0.5);
}

// ---------- distributions ----------
export function tCdf(t: number, df: number): number {
  return jStat.studentt.cdf(t, df);
}
export function tInv(p: number, df: number): number {
  return jStat.studentt.inv(p, df);
}
export function normCdf(z: number): number {
  return jStat.normal.cdf(z, 0, 1);
}
export function normInv(p: number): number {
  return jStat.normal.inv(p, 0, 1);
}
export function fSf(f: number, d1: number, d2: number): number {
  if (!Number.isFinite(f) || f < 0) return NaN;
  return Math.max(0, 1 - jStat.centralF.cdf(f, d1, d2));
}
export function chiSf(x: number, df: number): number {
  return Math.max(0, 1 - jStat.chisquare.cdf(x, df));
}
export function tukeyP(q: number, k: number, df: number): number {
  return Math.min(1, Math.max(0, 1 - jStat.tukey.cdf(q, k, df)));
}
export function tukeyInv(p: number, k: number, df: number): number {
  return jStat.tukey.inv(p, k, df);
}

export function pFromT(t: number, df: number, alt: Alternative): number {
  if (alt === "two-sided") return Math.min(1, 2 * tCdf(-Math.abs(t), df));
  if (alt === "greater") return tCdf(-t, df);
  return tCdf(t, df);
}

export function pFromZ(z: number, alt: Alternative): number {
  if (alt === "two-sided") return Math.min(1, 2 * normCdf(-Math.abs(z)));
  if (alt === "greater") return normCdf(-z);
  return normCdf(z);
}

// ---------- linear algebra ----------
export function solveLinear(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
    if (Math.abs(M[piv][col]) < 1e-10) throw new Error("設計矩陣不可逆（有些組別組合沒有資料或欄位完全共線）");
    [M[col], M[piv]] = [M[piv], M[col]];
    for (let r = col + 1; r < n; r++) {
      const f = M[r][col] / M[col][col];
      if (f === 0) continue;
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i][n];
    for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j];
    x[i] = s / M[i][i];
  }
  return x;
}

export function determinant(A: number[][]): number {
  const n = A.length;
  const M = A.map((r) => [...r]);
  let det = 1;
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
    if (Math.abs(M[piv][col]) < 1e-300) return 0;
    if (piv !== col) {
      [M[col], M[piv]] = [M[piv], M[col]];
      det = -det;
    }
    det *= M[col][col];
    for (let r = col + 1; r < n; r++) {
      const f = M[r][col] / M[col][col];
      for (let c = col; c < n; c++) M[r][c] -= f * M[col][c];
    }
  }
  return det;
}

export function matMul(A: number[][], B: number[][]): number[][] {
  const n = A.length;
  const m = B[0].length;
  const k = B.length;
  const out = Array.from({ length: n }, () => new Array<number>(m).fill(0));
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    let s = 0;
    for (let t = 0; t < k; t++) s += A[i][t] * B[t][j];
    out[i][j] = s;
  }
  return out;
}

export function transpose(A: number[][]): number[][] {
  return A[0].map((_, j) => A.map((r) => r[j]));
}

export function trace(A: number[][]): number {
  let s = 0;
  for (let i = 0; i < A.length; i++) s += A[i][i];
  return s;
}
