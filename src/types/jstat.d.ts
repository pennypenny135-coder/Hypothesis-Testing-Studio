declare module "jstat" {
  interface Dist {
    cdf(x: number, ...params: number[]): number;
    pdf(x: number, ...params: number[]): number;
    inv(p: number, ...params: number[]): number;
  }
  interface JStatStatic {
    normal: Dist;
    studentt: Dist;
    centralF: Dist;
    chisquare: Dist;
    tukey: { cdf(q: number, nmeans: number, df: number): number; inv(p: number, nmeans: number, df: number): number };
  }
  const jStat: JStatStatic;
  export default jStat;
}
