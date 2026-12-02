import type { AnalysisConfig, TestType } from "./statistics";

export type ViewId = "dashboard" | "data" | "builder" | "results" | "learn" | "saved" | "settings";

export interface SavedAnalysis {
  id?: number;
  name: string;
  description: string;
  testType: TestType;
  fileName: string;
  sheetName: string;
  headerRow: number;
  config: AnalysisConfig;
  createdAt: string;
  updatedAt: string;
}

export interface RecentFile {
  id?: number;
  fileName: string;
  size: number;
  sheetNames: string[];
  sheetName: string;
  headerRow: number;
  lastOpened: string;
  /** raw file kept locally in IndexedDB (never uploaded) so it can be reopened */
  blob?: Blob;
}

export type ChartStyle = "classic" | "vivid" | "mono";

export interface AppSettings {
  defaultAlpha: number;
  chartStyle: ChartStyle;
  theme: "light" | "dark" | "system";
  keepRecentFiles: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  defaultAlpha: 0.05,
  chartStyle: "classic",
  theme: "system",
  keepRecentFiles: true,
};
