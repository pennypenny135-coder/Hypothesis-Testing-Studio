export type CellValue = string | number | boolean | Date | null;

export type ColumnType = "Text" | "Number" | "Currency" | "Percentage" | "Date" | "Binary" | "Empty";

export interface ColumnInfo {
  /** position inside Dataset.rows[i] */
  index: number;
  /** Excel column letter (A, B, ... AA) */
  letter: string;
  /** raw header text */
  header: string;
  /** unique display name (duplicates become "name (B)") */
  name: string;
  type: ColumnType;
  samples: string[];
  missing: number;
  nonEmpty: number;
  numericCount: number;
  nonNumeric: number;
  dateCount: number;
  unparsedDates: number;
  distinct: number;
}

export interface Dataset {
  fileName: string;
  sheetName: string;
  headerRow: number;
  columns: ColumnInfo[];
  rows: CellValue[][];
  totalRows: number;
  truncated: boolean;
  warnings: string[];
}

export type ExcelErrorCode = "corrupt" | "empty" | "no-sheet" | "no-header" | "memory" | "unknown";

export type ExcelWorkerRequest =
  | { id: number; type: "load"; buffer: ArrayBuffer }
  | { id: number; type: "parse"; sheet: string; headerRow: number | null };

export type ExcelWorkerResponse =
  | { id: number; type: "progress"; value: number; label: string }
  | { id: number; type: "loaded"; sheetNames: string[] }
  | {
      id: number;
      type: "parsed";
      headerRow: number;
      columns: ColumnInfo[];
      rows: CellValue[][];
      totalRows: number;
      truncated: boolean;
      warnings: string[];
      sheetRowCount: number;
    }
  | { id: number; type: "error"; code: ExcelErrorCode; message: string };
