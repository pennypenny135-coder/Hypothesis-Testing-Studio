export type TestType =
  | "one-sample-t"
  | "paired-t"
  | "one-sample-z"
  | "one-way-anova"
  | "two-way-anova"
  | "rm-anova"
  | "independent-t"
  | "two-proportion-z";

export type Alternative = "two-sided" | "greater" | "less";
export type Severity = "info" | "warning" | "error";
export type FilterOp = "eq" | "neq" | "gt" | "lt" | "gte" | "lte" | "contains";

export interface Filter {
  id: string;
  column: string;
  op: FilterOp;
  value: string;
}

export interface AssumptionSettings {
  runNormality: boolean;
  runOutliers: boolean;
  runLevene: boolean;
  normalityAlpha: number;
  leveneAlpha: number;
  outlierMultiplier: number;
}

export type SlotKey =
  | "outcome"
  | "before"
  | "after"
  | "group"
  | "factorA"
  | "factorB"
  | "pairingId"
  | "subjectId"
  | "timeVar";

export interface AnalysisConfig {
  testType: TestType;
  alpha: number;
  alternative: Alternative;
  outcome: string | null;
  before: string | null;
  after: string | null;
  group: string | null;
  factorA: string | null;
  factorB: string | null;
  pairingId: string | null;
  subjectId: string | null;
  timeVar: string | null;
  group1: string | null;
  group2: string | null;
  targetValue: number | null;
  popSd: number | null;
  zMode: "mean" | "proportion";
  equalVar: "welch" | "student";
  successValue: "1" | "0";
  includeInteraction: boolean;
  sphericityCorrection: "auto" | "gg" | "none";
  filters: Filter[];
  assumptions: AssumptionSettings;
}

export interface Issue {
  severity: Severity;
  message: string;
  fix?: string;
}

export interface AssumptionCheck {
  id: string;
  category: "normality" | "variance" | "independence" | "sphericity" | "outliers" | "missing" | "sample" | "pairing" | "coding" | "balance" | "other";
  title: string;
  passed: boolean;
  severity: Severity;
  description: string;
  statistic?: string;
  action?: string;
  alternative?: string;
}

export interface StatRow {
  label: string;
  value: string;
  note?: string;
}

export interface ResultTable {
  title: string;
  columns: string[];
  rows: string[][];
  note?: string;
}

export type ChartSpec =
  | {
      id: string;
      kind: "histogram";
      title: string;
      xLabel: string;
      series: { name: string; values: number[] }[];
      refLine?: { value: number; label: string };
    }
  | { id: string; kind: "boxplot"; title: string; yLabel: string; groups: { name: string; values: number[] }[] }
  | { id: string; kind: "qq"; title: string; points: [number, number][] }
  | {
      id: string;
      kind: "bars";
      title: string;
      yLabel: string;
      categories: string[];
      values: number[];
      errors?: number[];
      refLine?: { value: number; label: string };
      percent?: boolean;
    }
  | {
      id: string;
      kind: "lines";
      title: string;
      yLabel: string;
      xLabel?: string;
      categories: string[];
      series: { name: string; values: (number | null)[]; errors?: number[]; emphasis?: boolean }[];
      showLegend?: boolean;
    }
  | { id: string; kind: "scatter"; title: string; xLabel: string; yLabel: string; points: [number, number][]; diagonal: boolean }
  | { id: string; kind: "normalCurve"; title: string; z: number; alt: Alternative; alpha: number }
  | {
      id: string;
      kind: "ci";
      title: string;
      xLabel: string;
      items: { name: string; estimate: number; low: number; high: number }[];
      nullValue: number;
    };

export interface AnalysisResult {
  testType: TestType;
  nameZh: string;
  nameEn: string;
  question: string;
  n: number;
  alpha: number;
  alternative: Alternative;
  headline: {
    statLabel: string;
    statValue: string;
    df: string;
    p: number;
    pText: string;
    significant: boolean;
  };
  stats: StatRow[];
  tables: ResultTable[];
  assumptions: AssumptionCheck[];
  charts: ChartSpec[];
  interpretation: {
    conclusion: string;
    business: string;
    cautions: string[];
    nextSteps: string[];
  };
  groupSizes: { name: string; n: number }[];
  missingReport: { variable: string; total: number; missing: number; invalid: number }[];
  rowsTotal: number;
  rowsUsed: number;
  drill: { columns: string[]; rows: (string | number)[][] };
  config: AnalysisConfig;
  generatedAt: string;
  warnings: string[];
}

export type AnalysisOutcome =
  | { ok: true; result: AnalysisResult }
  | { ok: false; message: string; issues: Issue[] };

export interface Readiness {
  ok: boolean;
  issues: Issue[];
  groupSizes: { name: string; n: number }[];
  missingTotal: number;
  rowsUsed: number;
}

export interface Recommendation {
  testType: TestType | null;
  reason: string;
  matched: string[];
}

export type StatsWorkerRequest =
  | { id: number; type: "setData"; dataset: import("./excel").Dataset }
  | { id: number; type: "run"; config: AnalysisConfig };

export type StatsWorkerResponse =
  | { id: number; type: "ready" }
  | { id: number; type: "result"; outcome: AnalysisOutcome }
  | { id: number; type: "error"; message: string };
