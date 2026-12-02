import type { ColumnInfo, Dataset } from "@/types/excel";
import type { AnalysisConfig, AnalysisOutcome, AnalysisResult, TestType } from "@/types/statistics";
import { formatCell, isEmptyCell, levelLabel, toBinary, toNumber } from "@/lib/excel";
import { applyFilters, cellOf, findCol, resolveTwoGroups, sortedLevels, validateConfig } from "@/lib/validation";
import type { ResultCore } from "./common";
import { independentT, oneSampleT, pairedT } from "./tTest";
import { oneSampleZMean, oneSampleZProportion } from "./zTest";
import { oneWayAnova, twoWayAnova } from "./anova";
import { rmAnova } from "./repeatedMeasures";
import { twoProportionZ } from "./proportion";

interface Extracted {
  core: ResultCore;
  usedRows: number[];
  cols: ColumnInfo[];
  /** how each column is interpreted, for missing-value report */
  kinds: ("numeric" | "binary" | "any")[];
}

function mustCol(ds: Dataset, name: string | null): ColumnInfo {
  const c = findCol(ds, name);
  if (!c) throw new Error(`找不到欄位「${name ?? ""}」`);
  return c;
}

export function runAnalysis(ds: Dataset, cfg: AnalysisConfig): AnalysisOutcome {
  const ready = validateConfig(ds, cfg);
  if (!ready.ok) {
    const firstErr = ready.issues.find((i) => i.severity === "error");
    return { ok: false, message: firstErr ? `${firstErr.message}${firstErr.fix ? " " + firstErr.fix : ""}` : "資料未符合此測試的要求。", issues: ready.issues };
  }
  try {
    const idx = applyFilters(ds, cfg.filters);
    const ex = extract(ds, cfg, idx);
    const missingReport = ex.cols.map((c, i) => {
      let missing = 0;
      let invalid = 0;
      for (const r of idx) {
        const v = cellOf(ds, r, c);
        if (isEmptyCell(v)) missing++;
        else if (ex.kinds[i] === "numeric" && toNumber(v) === null) invalid++;
        else if (ex.kinds[i] === "binary" && toBinary(v) === null) invalid++;
      }
      return { variable: c.name, total: idx.length, missing, invalid };
    });
    const drillRows = ex.usedRows.slice(0, 10000).map((r) =>
      ex.cols.map((c) => {
        const v = cellOf(ds, r, c);
        const nv = typeof v === "number" ? v : null;
        return nv !== null ? nv : formatCell(v);
      }),
    );
    const result: AnalysisResult = {
      ...ex.core,
      config: cfg,
      missingReport,
      rowsTotal: idx.length,
      rowsUsed: ex.usedRows.length,
      drill: { columns: ex.cols.map((c) => c.name), rows: drillRows },
      generatedAt: new Date().toISOString(),
      warnings: ready.issues.filter((i) => i.severity === "warning").map((i) => i.message),
    };
    // add missing-value assumption (always)
    const totalMissing = missingReport.reduce((s, m) => s + m.missing + m.invalid, 0);
    result.assumptions = [
      ...result.assumptions,
      {
        id: "missing",
        category: "missing",
        title: "缺失值 Missing values",
        passed: totalMissing === 0,
        severity: totalMissing === 0 ? "info" : totalMissing / Math.max(1, idx.length) > 0.1 ? "warning" : "info",
        statistic: missingReport.map((m) => `${m.variable}: 缺失 ${m.missing}、無效 ${m.invalid}`).join("； "),
        description:
          totalMissing === 0
            ? `所用欄位在 ${idx.length} 行資料中沒有缺失值。`
            : `共 ${totalMissing} 個缺失／無效儲存格；分析使用 ${ex.usedRows.length} 行（原有 ${idx.length} 行）。含缺失值的資料列已自動排除。`,
        action: totalMissing === 0 ? undefined : "如果缺失並非隨機發生，結果可能有偏差，請留意。",
      },
    ];
    return { ok: true, result };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return {
      ok: false,
      message: `統計計算失敗：${msg}`,
      issues: [{ severity: "error", message: `統計計算失敗：${msg}`, fix: "請檢查所選欄位與資料是否符合此測試的要求；如問題持續，請嘗試縮小資料範圍或選擇其他測試。" }],
    };
  }
}

function extract(ds: Dataset, cfg: AnalysisConfig, idx: number[]): Extracted {
  const t: TestType = cfg.testType;
  const base = { alpha: cfg.alpha, alt: cfg.alternative, settings: cfg.assumptions };
  const num = (c: ColumnInfo, r: number) => toNumber(cellOf(ds, r, c));
  const bin = (c: ColumnInfo, r: number) => {
    const b = toBinary(cellOf(ds, r, c));
    if (b === null) return null;
    return cfg.successValue === "1" ? b : ((1 - b) as 0 | 1);
  };
  const lab = (c: ColumnInfo, r: number) => {
    const v = cellOf(ds, r, c);
    return isEmptyCell(v) ? null : levelLabel(v);
  };

  switch (t) {
    case "one-sample-t": {
      const o = mustCol(ds, cfg.outcome);
      const rows: number[] = [];
      const x: number[] = [];
      for (const r of idx) {
        const v = num(o, r);
        if (v !== null) {
          rows.push(r);
          x.push(v);
        }
      }
      return { core: oneSampleT(x, { ...base, mu: cfg.targetValue as number, name: o.name }), usedRows: rows, cols: [o], kinds: ["numeric"] };
    }
    case "one-sample-z": {
      const o = mustCol(ds, cfg.outcome);
      const rows: number[] = [];
      if (cfg.zMode === "mean") {
        const x: number[] = [];
        for (const r of idx) {
          const v = num(o, r);
          if (v !== null) {
            rows.push(r);
            x.push(v);
          }
        }
        return { core: oneSampleZMean(x, { ...base, mu: cfg.targetValue as number, sigma: cfg.popSd as number, name: o.name }), usedRows: rows, cols: [o], kinds: ["numeric"] };
      }
      const b: number[] = [];
      for (const r of idx) {
        const v = bin(o, r);
        if (v !== null) {
          rows.push(r);
          b.push(v);
        }
      }
      return { core: oneSampleZProportion(b, { ...base, p0: cfg.targetValue as number, name: o.name }), usedRows: rows, cols: [o], kinds: ["binary"] };
    }
    case "paired-t": {
      const id = mustCol(ds, cfg.pairingId);
      const bc = mustCol(ds, cfg.before);
      const ac = mustCol(ds, cfg.after);
      const seen = new Set<string>();
      let dups = 0;
      const before: number[] = [];
      const after: number[] = [];
      const rows: number[] = [];
      for (const r of idx) {
        const l = lab(id, r);
        if (l === null) continue;
        if (seen.has(l)) {
          dups++;
          continue;
        }
        seen.add(l);
        const b = num(bc, r);
        const a = num(ac, r);
        if (b !== null && a !== null) {
          before.push(b);
          after.push(a);
          rows.push(r);
        }
      }
      return {
        core: pairedT(before, after, { ...base, beforeName: bc.name, afterName: ac.name, pairing: { ids: seen.size, complete: before.length, duplicates: dups } }),
        usedRows: rows,
        cols: [id, bc, ac],
        kinds: ["any", "numeric", "numeric"],
      };
    }
    case "independent-t":
    case "two-proportion-z": {
      const prop = t === "two-proportion-z";
      const o = mustCol(ds, cfg.outcome);
      const g = mustCol(ds, cfg.group);
      const levels = new Map<string, number[]>();
      for (const r of idx) {
        const l = lab(g, r);
        if (l === null) continue;
        const ok = prop ? bin(o, r) !== null : num(o, r) !== null;
        if (!ok) continue;
        if (!levels.has(l)) levels.set(l, []);
        levels.get(l)!.push(r);
      }
      const two = resolveTwoGroups(sortedLevels(levels.keys()), cfg);
      if (!two) throw new Error("無法確定要比較的兩個組別");
      const rowsBy = two.map((n) => levels.get(n)!);
      const usedRows = rowsBy.flat();
      if (prop) {
        const pg = two.map((name, i) => ({ name, n: rowsBy[i].length, successes: rowsBy[i].reduce((s, r) => s + (bin(o, r) as number), 0) }));
        return { core: twoProportionZ(pg[0], pg[1], { ...base, outcome: o.name }), usedRows, cols: [g, o], kinds: ["any", "binary"] };
      }
      const vals = rowsBy.map((rs) => rs.map((r) => num(o, r) as number));
      return {
        core: independentT(vals[0], vals[1], { ...base, name1: two[0], name2: two[1], outcome: o.name, equalVar: cfg.equalVar }),
        usedRows,
        cols: [g, o],
        kinds: ["any", "numeric"],
      };
    }
    case "one-way-anova": {
      const o = mustCol(ds, cfg.outcome);
      const g = mustCol(ds, cfg.group);
      const map = new Map<string, number[]>();
      const usedRows: number[] = [];
      for (const r of idx) {
        const l = lab(g, r);
        const v = num(o, r);
        if (l === null || v === null) continue;
        if (!map.has(l)) map.set(l, []);
        map.get(l)!.push(v);
        usedRows.push(r);
      }
      const groups = sortedLevels(map.keys()).map((name) => ({ name, values: map.get(name)! }));
      return { core: oneWayAnova(groups, { alpha: cfg.alpha, settings: cfg.assumptions, outcome: o.name, groupVar: g.name }), usedRows, cols: [g, o], kinds: ["any", "numeric"] };
    }
    case "two-way-anova": {
      const o = mustCol(ds, cfg.outcome);
      const A = mustCol(ds, cfg.factorA);
      const B = mustCol(ds, cfg.factorB);
      const rows: { a: string; b: string; y: number }[] = [];
      const usedRows: number[] = [];
      for (const r of idx) {
        const a = lab(A, r);
        const b = lab(B, r);
        const y = num(o, r);
        if (a === null || b === null || y === null) continue;
        rows.push({ a, b, y });
        usedRows.push(r);
      }
      return {
        core: twoWayAnova(rows, sortedLevels(rows.map((r) => r.a)), sortedLevels(rows.map((r) => r.b)), {
          alpha: cfg.alpha,
          settings: cfg.assumptions,
          outcome: o.name,
          nameA: A.name,
          nameB: B.name,
          interaction: cfg.includeInteraction,
        }),
        usedRows,
        cols: [A, B, o],
        kinds: ["any", "any", "numeric"],
      };
    }
    case "rm-anova": {
      const s = mustCol(ds, cfg.subjectId);
      const tv = mustCol(ds, cfg.timeVar);
      const o = mustCol(ds, cfg.outcome);
      const subj = new Map<string, Map<string, { sum: number; n: number; rows: number[] }>>();
      const timeSet = new Set<string>();
      for (const r of idx) {
        const a = lab(s, r);
        const b = lab(tv, r);
        const y = num(o, r);
        if (a === null || b === null || y === null) continue;
        timeSet.add(b);
        if (!subj.has(a)) subj.set(a, new Map());
        const m = subj.get(a)!;
        if (!m.has(b)) m.set(b, { sum: 0, n: 0, rows: [] });
        const c = m.get(b)!;
        c.sum += y;
        c.n++;
        c.rows.push(r);
      }
      const levels = sortedLevels(timeSet);
      const ids: string[] = [];
      const matrix: number[][] = [];
      const usedRows: number[] = [];
      for (const [id, m] of subj) {
        if (levels.every((l) => m.has(l))) {
          ids.push(id);
          matrix.push(levels.map((l) => m.get(l)!.sum / m.get(l)!.n));
          for (const l of levels) usedRows.push(...m.get(l)!.rows);
        }
      }
      return {
        core: rmAnova(ids, levels, matrix, {
          alpha: cfg.alpha,
          settings: cfg.assumptions,
          outcome: o.name,
          timeName: tv.name,
          correction: cfg.sphericityCorrection,
          incomplete: subj.size - ids.length,
          totalSubjects: subj.size,
        }),
        usedRows,
        cols: [s, tv, o],
        kinds: ["any", "any", "numeric"],
      };
    }
  }
}
