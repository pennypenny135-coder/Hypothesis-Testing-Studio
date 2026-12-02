import { format, isValid, parse } from "date-fns";
import type { CellValue, ColumnInfo, ColumnType } from "@/types/excel";

export const MAX_ROWS = 10000;
export const TRUNCATE_WARNING = "Excel 資料超過 10,000 行，只會處理首 10,000 行。";

export function columnLetter(i: number): string {
  let s = "";
  let n = i;
  while (n >= 0) {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  }
  return s;
}

export function isEmptyCell(v: CellValue | undefined): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === "string") return v.trim() === "";
  return false;
}

const CURRENCY_RE = /^[-+]?\s*(HK\$|US\$|NT\$|RMB|CNY|HKD|USD|[$¥￥€£])/i;
const CURRENCY_SUFFIX_RE = /(元|港元|HKD|USD|RMB)$/i;

export function hasCurrencySymbol(s: string): boolean {
  const t = s.trim();
  return CURRENCY_RE.test(t) || CURRENCY_SUFFIX_RE.test(t);
}

export function toNumber(v: CellValue | undefined): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (v === null || v === undefined || typeof v === "boolean" || v instanceof Date) return null;
  let s = String(v).trim();
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) {
    neg = true;
    s = s.slice(1, -1).trim();
  }
  if (s.startsWith("-") || s.startsWith("+")) {
    if (s[0] === "-") neg = !neg;
    s = s.slice(1).trim();
  }
  s = s.replace(/^(HK\$|US\$|NT\$|RMB|CNY|HKD|USD|[$¥￥€£])\s*/i, "");
  s = s.replace(/\s*(元|港元|HKD|USD|RMB)$/i, "");
  const pct = s.endsWith("%");
  if (pct) s = s.slice(0, -1);
  s = s.replace(/[,，\s]/g, "");
  if (!/^(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
  let n = Number(s);
  if (!Number.isFinite(n)) return null;
  if (neg) n = -n;
  if (pct) n /= 100;
  return n;
}

const YES = new Set(["1", "true", "yes", "y", "是", "有", "t", "成功", "已轉換"]);
const NO = new Set(["0", "false", "no", "n", "否", "無", "无", "沒有", "f", "失敗", "未轉換"]);

export function toBinary(v: CellValue | undefined): 0 | 1 | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return v === 1 ? 1 : v === 0 ? 0 : null;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v instanceof Date) return null;
  const s = String(v).trim().toLowerCase();
  if (YES.has(s)) return 1;
  if (NO.has(s)) return 0;
  return null;
}

const DATE_FORMATS = ["yyyy-MM-dd", "yyyy/MM/dd", "yyyy.MM.dd", "dd/MM/yyyy", "dd-MM-yyyy", "yyyy-MM-dd HH:mm:ss", "yyyy-MM-dd HH:mm", "yyyy/MM/dd HH:mm:ss"];
const DATELIKE_RE = /^(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})([ T]\d{1,2}:\d{2}(:\d{2})?)?$/;

export function isDateLikeString(s: string): boolean {
  return DATELIKE_RE.test(s.trim());
}

export function parseDateString(s: string): Date | null {
  const t = s.trim().replace("T", " ");
  if (!DATELIKE_RE.test(t)) return null;
  for (const f of DATE_FORMATS) {
    const d = parse(t, f, new Date(2000, 0, 1));
    if (isValid(d)) return d;
  }
  return null;
}

export function formatCell(v: CellValue | undefined): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) {
    if (!isValid(v)) return "Invalid Date";
    const hasTime = v.getHours() !== 0 || v.getMinutes() !== 0 || v.getSeconds() > 1;
    return format(v, hasTime ? "yyyy-MM-dd HH:mm" : "yyyy-MM-dd");
  }
  if (typeof v === "number") return String(Number(v.toPrecision(12)));
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  return String(v);
}

/** Level label used when a column is used as a grouping variable. */
export function levelLabel(v: CellValue | undefined): string {
  return formatCell(v).trim();
}

export function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, "zh-Hant", { numeric: true, sensitivity: "base" });
}

function rowStats(row: CellValue[] | undefined) {
  let nonEmpty = 0;
  let strings = 0;
  if (row) {
    for (const v of row) {
      if (!isEmptyCell(v)) {
        nonEmpty++;
        if (typeof v === "string" && toNumber(v) === null) strings++;
      }
    }
  }
  return { nonEmpty, strings };
}

/** Returns 1-based header row. Defaults to 1. */
export function detectHeaderRow(aoa: CellValue[][]): number {
  const limit = Math.min(aoa.length, 15);
  let maxWidth = 0;
  for (let i = 0; i < limit; i++) maxWidth = Math.max(maxWidth, rowStats(aoa[i]).nonEmpty);
  if (maxWidth === 0) return 1;
  for (let i = 0; i < limit; i++) {
    const s = rowStats(aoa[i]);
    if (s.nonEmpty >= Math.max(1, Math.ceil(maxWidth * 0.5)) && s.strings / s.nonEmpty >= 0.6) {
      return i + 1;
    }
  }
  return 1;
}

export type FormatHint = "currency" | "percent" | undefined;

export function detectColumns(
  headers: CellValue[],
  rows: CellValue[][],
  excelIndexes: number[],
  hints: FormatHint[],
): ColumnInfo[] {
  const cols: ColumnInfo[] = [];
  const usedNames = new Map<string, number>();
  for (let c = 0; c < headers.length; c++) {
    let nonEmpty = 0;
    let numeric = 0;
    let currency = 0;
    let percent = 0;
    let dateOk = 0;
    let dateLike = 0;
    let binaryOk = 0;
    const distinct = new Set<string>();
    const samples: string[] = [];
    for (let r = 0; r < rows.length; r++) {
      const v = rows[r][c];
      if (isEmptyCell(v)) continue;
      nonEmpty++;
      if (samples.length < 5) samples.push(formatCell(v));
      if (distinct.size <= 50) distinct.add(formatCell(v).trim().toLowerCase());
      const b = toBinary(v);
      if (b !== null) binaryOk++;
      if (v instanceof Date) {
        if (isValid(v)) dateOk++;
        dateLike++;
        continue;
      }
      const n = toNumber(v);
      if (n !== null) {
        numeric++;
        if (typeof v === "string") {
          if (hasCurrencySymbol(v)) currency++;
          if (v.trim().endsWith("%")) percent++;
        }
        continue;
      }
      if (typeof v === "string") {
        if (isDateLikeString(v)) {
          dateLike++;
          if (parseDateString(v)) dateOk++;
        }
      }
    }
    const rawHeader = isEmptyCell(headers[c]) ? "" : formatCell(headers[c]).trim();
    const letter = columnLetter(excelIndexes[c]);
    let name = rawHeader || `欄 ${letter}`;
    const seen = usedNames.get(name);
    if (seen !== undefined) {
      name = `${name} (${letter})`;
    }
    usedNames.set(rawHeader || `欄 ${letter}`, 1);
    usedNames.set(name, 1);

    let type: ColumnType;
    if (nonEmpty === 0) type = "Empty";
    else if (binaryOk === nonEmpty && distinct.size <= 2) type = "Binary";
    else if (numeric / nonEmpty >= 0.9) {
      if (hints[c] === "percent" || percent / Math.max(1, numeric) >= 0.5) type = "Percentage";
      else if (hints[c] === "currency" || currency / Math.max(1, numeric) >= 0.5) type = "Currency";
      else type = "Number";
    } else if (dateLike / nonEmpty >= 0.8) type = "Date";
    else type = "Text";

    cols.push({
      index: c,
      letter,
      header: rawHeader,
      name,
      type,
      samples,
      missing: rows.length - nonEmpty,
      nonEmpty,
      numericCount: numeric,
      nonNumeric: nonEmpty - numeric,
      dateCount: dateOk,
      unparsedDates: type === "Date" ? nonEmpty - dateOk : 0,
      distinct: distinct.size,
    });
  }
  return cols;
}

export const NUMERIC_TYPES: ColumnType[] = ["Number", "Currency", "Percentage"];

export function isNumericCol(c: ColumnInfo): boolean {
  return NUMERIC_TYPES.includes(c.type);
}
