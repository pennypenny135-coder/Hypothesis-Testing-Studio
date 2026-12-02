export function cohensDOneSample(mean: number, mu: number, sd: number): number {
  return (mean - mu) / sd;
}

export function pooledSd(n1: number, s1: number, n2: number, s2: number): number {
  return Math.sqrt(((n1 - 1) * s1 * s1 + (n2 - 1) * s2 * s2) / (n1 + n2 - 2));
}

export function cohensDIndependent(m1: number, s1: number, n1: number, m2: number, s2: number, n2: number): number {
  return (m1 - m2) / pooledSd(n1, s1, n2, s2);
}

export function cohensDPaired(meanDiff: number, sdDiff: number): number {
  return meanDiff / sdDiff;
}

export function cohensH(p1: number, p2: number): number {
  return 2 * Math.asin(Math.sqrt(p1)) - 2 * Math.asin(Math.sqrt(p2));
}

export function etaSquared(ssEffect: number, ssTotal: number): number {
  return ssTotal > 0 ? ssEffect / ssTotal : 0;
}

export function partialEtaSquared(ssEffect: number, ssError: number): number {
  return ssEffect + ssError > 0 ? ssEffect / (ssEffect + ssError) : 0;
}

export function interpretD(d: number): string {
  const a = Math.abs(d);
  if (a < 0.2) return "極小 (negligible)";
  if (a < 0.5) return "小 (small)";
  if (a < 0.8) return "中等 (medium)";
  return "大 (large)";
}

export function interpretEta(e: number): string {
  if (e < 0.01) return "極小 (negligible)";
  if (e < 0.06) return "小 (small)";
  if (e < 0.14) return "中等 (medium)";
  return "大 (large)";
}

export function interpretH(h: number): string {
  return interpretD(h);
}
