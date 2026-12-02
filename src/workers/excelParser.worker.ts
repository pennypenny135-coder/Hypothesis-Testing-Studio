/// <reference lib="webworker" />
import * as XLSX from "xlsx";
import type { CellValue, ExcelErrorCode, ExcelWorkerRequest, ExcelWorkerResponse } from "@/types/excel";
import { MAX_ROWS, TRUNCATE_WARNING, detectColumns, detectHeaderRow, isEmptyCell, type FormatHint } from "@/lib/excel";

const ctx = self as unknown as DedicatedWorkerGlobalScope;
let workbook: XLSX.WorkBook | null = null;

function post(msg: ExcelWorkerResponse) {
  ctx.postMessage(msg);
}

function fail(id: number, code: ExcelErrorCode, message: string) {
  post({ id, type: "error", code, message });
}

function isMemoryError(e: unknown): boolean {
  const m = e instanceof Error ? `${e.name} ${e.message}` : String(e);
  return /memory|allocation|Invalid array length|RangeError/i.test(m);
}

ctx.onmessage = (ev: MessageEvent<ExcelWorkerRequest>) => {
  const req = ev.data;
  try {
    if (req.type === "load") {
      post({ id: req.id, type: "progress", value: 5, label: "讀取 Excel 檔案…" });
      workbook = XLSX.read(req.buffer, { type: "array", cellDates: true, cellStyles: false, cellNF: true });
      if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
        fail(req.id, "empty", "這個 Excel 檔案沒有任何 worksheet。請確認檔案內容後重新上載。");
        return;
      }
      post({ id: req.id, type: "progress", value: 100, label: "完成讀取" });
      post({ id: req.id, type: "loaded", sheetNames: workbook.SheetNames });
      return;
    }
    if (req.type === "parse") {
      if (!workbook) {
        fail(req.id, "unknown", "尚未載入 Excel 檔案，請先上載檔案。");
        return;
      }
      const ws = workbook.Sheets[req.sheet];
      if (!ws) {
        fail(req.id, "no-sheet", "找不到所選的 worksheet。請從下拉選單重新選擇一個 worksheet。");
        return;
      }
      post({ id: req.id, type: "progress", value: 15, label: "轉換 worksheet 內容…" });
      // make row/column indexes absolute (A1-based) even if the used range starts later
      if (ws["!ref"]) {
        const rng = XLSX.utils.decode_range(ws["!ref"]);
        ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: rng.e });
      }
      const aoa = XLSX.utils.sheet_to_json<CellValue[]>(ws, { header: 1, raw: true, defval: null, blankrows: true });
      if (aoa.length === 0 || aoa.every((r) => r.every((v) => isEmptyCell(v)))) {
        fail(req.id, "empty", "這個 worksheet 沒有任何資料。請選擇其他 worksheet，或確認 Excel 內有資料。");
        return;
      }
      post({ id: req.id, type: "progress", value: 40, label: "偵測 header row…" });
      const headerRow = req.headerRow ?? detectHeaderRow(aoa);
      if (headerRow > aoa.length) {
        fail(req.id, "no-header", `第 ${headerRow} 行超出 worksheet 範圍（共 ${aoa.length} 行）。請把 header row 改為較小的數字。`);
        return;
      }
      const headerValues = aoa[headerRow - 1] ?? [];
      if (headerValues.every((v) => isEmptyCell(v))) {
        fail(req.id, "no-header", `第 ${headerRow} 行沒有任何欄位標題。請在「Header row」改選有標題的行（通常是第 1 行）。`);
        return;
      }
      const dataAll: CellValue[][] = [];
      let totalRows = 0;
      for (let i = headerRow; i < aoa.length; i++) {
        const r = aoa[i];
        if (r.every((v) => isEmptyCell(v))) continue;
        totalRows++;
        if (dataAll.length < MAX_ROWS) dataAll.push(r);
      }
      if (dataAll.length === 0) {
        fail(req.id, "empty", `第 ${headerRow} 行之後沒有任何資料。請確認 header row 是否選擇正確。`);
        return;
      }
      post({ id: req.id, type: "progress", value: 60, label: "分析欄位類型…" });
      // determine used columns
      let width = headerValues.length;
      for (const r of dataAll) width = Math.max(width, r.length);
      const keep: number[] = [];
      for (let c = 0; c < width; c++) {
        const hasHeader = !isEmptyCell(headerValues[c]);
        let hasData = false;
        if (!hasHeader) {
          for (const r of dataAll) {
            if (!isEmptyCell(r[c])) {
              hasData = true;
              break;
            }
          }
        }
        if (hasHeader || hasData) keep.push(c);
      }
      const rows = dataAll.map((r) => keep.map((c) => (isEmptyCell(r[c]) ? null : (r[c] as CellValue))));
      const headers = keep.map((c) => headerValues[c] ?? null);
      // number-format hints (currency / percent)
      const hints: FormatHint[] = keep.map((c) => {
        for (let r = headerRow; r < Math.min(aoa.length, headerRow + 30); r++) {
          const cell = ws[XLSX.utils.encode_cell({ r, c })] as XLSX.CellObject | undefined;
          const z = cell?.z;
          if (typeof z === "string") {
            if (z.includes("%")) return "percent";
            if (/[$¥€£]|HK\$|\[\$/.test(z)) return "currency";
          }
        }
        return undefined;
      });
      const columns = detectColumns(headers, rows, keep, hints);
      post({ id: req.id, type: "progress", value: 95, label: "完成欄位偵測…" });
      const warnings: string[] = [];
      const truncated = totalRows > MAX_ROWS;
      if (truncated) warnings.push(TRUNCATE_WARNING);
      post({
        id: req.id,
        type: "parsed",
        headerRow,
        columns,
        rows,
        totalRows,
        truncated,
        warnings,
        sheetRowCount: aoa.length,
      });
    }
  } catch (e) {
    if (isMemoryError(e)) {
      fail(req.id, "memory", "瀏覽器記憶體不足，無法處理此 Excel。建議把檔案拆分成較小的檔案，或刪除不需要的欄位與 worksheet 後再試。");
    } else if (req.type === "load") {
      fail(req.id, "corrupt", "無法讀取此 Excel 檔案，檔案可能已損毀或不是有效的 .xlsx。請用 Excel 重新另存為 .xlsx 後再上載。");
    } else {
      fail(req.id, "unknown", `解析 worksheet 時發生錯誤：${e instanceof Error ? e.message : String(e)}。請嘗試選擇其他 worksheet 或 header row。`);
    }
  }
};

export {};
