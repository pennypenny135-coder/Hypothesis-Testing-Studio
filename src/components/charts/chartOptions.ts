import type { EChartsCoreOption } from "echarts/core";
import type { ChartSpec } from "@/types/statistics";
import type { ChartStyle } from "@/types/analysis";
import { iqrOutliers } from "@/lib/statistics/assumptions";
import { normInv, quantileSorted, sortedCopy } from "@/lib/statistics/basic";
import { fmtNum } from "@/lib/formatting";

const PALETTES: Record<ChartStyle, string[]> = {
  classic: ["#4f46e5", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#14b8a6", "#f97316"],
  vivid: ["#2563eb", "#e11d48", "#16a34a", "#d97706", "#7c3aed", "#0891b2", "#db2777", "#65a30d"],
  mono: ["#1e293b", "#64748b", "#94a3b8", "#334155", "#475569", "#cbd5e1", "#0f172a", "#78716c"],
};

interface RenderApi {
  value: (i: number) => number;
  coord: (v: number[]) => number[];
  size: (v: number[]) => number[];
  style: (o?: object) => object;
}

export interface Theme {
  dark: boolean;
  style: ChartStyle;
}

function base(theme: Theme, title: string) {
  const text = theme.dark ? "#cbd5e1" : "#334155";
  const grid = theme.dark ? "#1e293b" : "#e2e8f0";
  return {
    text,
    grid,
    common: {
      backgroundColor: "transparent",
      color: PALETTES[theme.style],
      textStyle: { color: text },
      title: { show: false, text: title },
      tooltip: { trigger: "item", confine: true },
      animationDuration: 400,
    },
  };
}

function axisStyle(text: string, grid: string) {
  return {
    axisLabel: { color: text },
    axisLine: { lineStyle: { color: grid } },
    splitLine: { lineStyle: { color: grid } },
    nameTextStyle: { color: text },
  };
}

function errorSeries(name: string, data: number[][], color: string): object {
  return {
    type: "custom",
    name,
    z: 10,
    silent: true,
    tooltip: { show: false },
    data,
    encode: { x: 0, y: [1, 2] },
    renderItem: (_p: unknown, api: RenderApi) => {
      const x = api.value(0);
      const lo = api.coord([x, api.value(1)]);
      const hi = api.coord([x, api.value(2)]);
      const w = Math.max(4, api.size([1, 0])[0] * 0.12);
      const st = api.style({ stroke: color, fill: undefined, lineWidth: 1.6 });
      return {
        type: "group",
        children: [
          { type: "line", shape: { x1: lo[0], y1: lo[1], x2: hi[0], y2: hi[1] }, style: st },
          { type: "line", shape: { x1: lo[0] - w, y1: lo[1], x2: lo[0] + w, y2: lo[1] }, style: st },
          { type: "line", shape: { x1: hi[0] - w, y1: hi[1], x2: hi[0] + w, y2: hi[1] }, style: st },
        ],
      };
    },
  };
}

function histogramBins(all: number[], series: number[][]) {
  const s = sortedCopy(all);
  const n = s.length;
  const min = s[0];
  const max = s[n - 1];
  const bins = Math.max(5, Math.min(30, Math.ceil(Math.log2(Math.max(2, n)) + 1)));
  const width = (max - min) / bins || 1;
  const counts = series.map((vals) => {
    const c = new Array<number>(bins).fill(0);
    for (const v of vals) c[Math.min(bins - 1, Math.floor((v - min) / width))]++;
    return c;
  });
  return { min, max, bins, width, counts };
}

export function buildOption(spec: ChartSpec, theme: Theme): EChartsCoreOption {
  const { text, grid, common } = base(theme, spec.title);
  const colors = PALETTES[theme.style];
  const ax = axisStyle(text, grid);

  switch (spec.kind) {
    case "histogram": {
      const all = spec.series.flatMap((s) => s.values);
      const h = histogramBins(all, spec.series.map((s) => s.values));
      const multi = spec.series.length > 1;
      const pad = h.width;
      const refVals = spec.refLine ? [spec.refLine.value] : [];
      const xmin = Math.min(h.min, ...refVals) - pad * 0.5;
      const xmax = Math.max(h.max, ...refVals) + pad * 1.5;
      return {
        ...common,
        legend: multi ? { top: 0, textStyle: { color: text } } : { show: false },
        grid: { left: 52, right: 24, top: multi ? 36 : 24, bottom: 48 },
        tooltip: { trigger: "item", confine: true },
        xAxis: { type: "value", min: xmin, max: xmax, name: spec.xLabel, nameLocation: "middle", nameGap: 30, ...ax, splitLine: { show: false } },
        yAxis: { type: "value", name: "次數 Count", ...ax },
        series: spec.series.map((s, si) => ({
          type: "custom",
          name: s.name,
          data: h.counts[si].map((c, i) => [h.min + i * h.width, h.min + (i + 1) * h.width, c]),
          encode: { x: [0, 1], y: 2 },
          tooltip: { formatter: (p: { value: number[] }) => `${s.name}<br/>[${fmtNum(p.value[0])}, ${fmtNum(p.value[1])})：${p.value[2]} 筆` },
          renderItem: (_p: unknown, api: RenderApi) => {
            const top = api.coord([api.value(0), api.value(2)]);
            const bot = api.coord([api.value(1), 0]);
            return {
              type: "rect",
              shape: { x: top[0] + 0.5, y: top[1], width: Math.max(1, bot[0] - top[0] - 1), height: bot[1] - top[1] },
              style: api.style({ fill: colors[si % colors.length], opacity: multi ? 0.55 : 0.85, stroke: colors[si % colors.length] }),
            };
          },
          ...(si === 0 && spec.refLine
            ? {
                markLine: {
                  symbol: "none",
                  silent: true,
                  lineStyle: { color: "#ef4444", type: "dashed", width: 2 },
                  label: { formatter: spec.refLine.label, color: text },
                  data: [{ xAxis: spec.refLine.value }],
                },
              }
            : {}),
        })),
      };
    }
    case "boxplot": {
      const names = spec.groups.map((g) => g.name);
      const boxes: number[][] = [];
      const outl: number[][] = [];
      spec.groups.forEach((g, i) => {
        const s = sortedCopy(g.values);
        const o = iqrOutliers(g.values, 1.5);
        const inliers = s.filter((v) => v >= o.lower && v <= o.upper);
        const lo = inliers.length ? inliers[0] : s[0];
        const hi = inliers.length ? inliers[inliers.length - 1] : s[s.length - 1];
        boxes.push([lo, quantileSorted(s, 0.25), quantileSorted(s, 0.5), quantileSorted(s, 0.75), hi]);
        for (const v of o.outliers) outl.push([i, v]);
      });
      return {
        ...common,
        grid: { left: 60, right: 24, top: 24, bottom: names.length > 6 ? 90 : 48 },
        tooltip: { trigger: "item", confine: true },
        xAxis: { type: "category", data: names, ...ax, axisLabel: { color: text, interval: 0, rotate: names.length > 6 ? 35 : 0 } },
        yAxis: { type: "value", name: spec.yLabel, scale: true, ...ax },
        series: [
          { type: "boxplot", name: "Box", data: boxes, itemStyle: { color: colors[1] + "55", borderColor: colors[0], borderWidth: 1.6 } },
          { type: "scatter", name: "離群值 Outliers", data: outl, symbolSize: 6, itemStyle: { color: "#ef4444" } },
        ],
      };
    }
    case "qq": {
      const pts = spec.points;
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      const q1x = quantileSorted(xs, 0.25);
      const q3x = quantileSorted(xs, 0.75);
      const q1y = quantileSorted(ys, 0.25);
      const q3y = quantileSorted(ys, 0.75);
      const slope = (q3y - q1y) / (q3x - q1x || 1);
      const b = q1y - slope * q1x;
      const x0 = Math.min(...xs);
      const x1 = Math.max(...xs);
      return {
        ...common,
        grid: { left: 60, right: 24, top: 24, bottom: 48 },
        xAxis: { type: "value", name: "理論分位數 Theoretical quantiles", nameLocation: "middle", nameGap: 30, scale: true, ...ax, splitLine: { show: false } },
        yAxis: { type: "value", name: "樣本分位數 Sample quantiles", scale: true, ...ax },
        series: [
          { type: "scatter", data: pts, symbolSize: 6, itemStyle: { color: colors[0], opacity: 0.8 } },
          { type: "line", data: [[x0, slope * x0 + b], [x1, slope * x1 + b]], symbol: "none", lineStyle: { color: "#ef4444", type: "dashed" }, silent: true, tooltip: { show: false } },
        ],
      };
    }
    case "bars": {
      const fmt = (v: number) => (spec.percent ? `${(v * 100).toFixed(1)}%` : fmtNum(v));
      const errs = spec.errors ?? [];
      return {
        ...common,
        grid: { left: 64, right: 24, top: 24, bottom: spec.categories.length > 6 ? 90 : 48 },
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true, valueFormatter: (v: unknown) => fmt(Number(v)) },
        xAxis: { type: "category", data: spec.categories, ...ax, axisLabel: { color: text, interval: 0, rotate: spec.categories.length > 6 ? 35 : 0 } },
        yAxis: { type: "value", name: spec.yLabel, ...ax, axisLabel: { color: text, formatter: (v: number) => (spec.percent ? `${(v * 100).toFixed(0)}%` : String(v)) } },
        series: [
          {
            type: "bar",
            name: spec.yLabel,
            data: spec.values.map((v, i) => ({ value: v, itemStyle: { color: colors[i % colors.length] } })),
            barMaxWidth: 64,
            label: { show: true, position: "insideTop", color: "#fff", formatter: (p: { value: number }) => fmt(p.value) },
          },
          ...(errs.some((e) => e > 0) ? [errorSeries("誤差線 Error bars", spec.values.map((v, i) => [i, v - errs[i], v + errs[i]]), theme.dark ? "#e2e8f0" : "#0f172a")] : []),
        ],
      };
    }
    case "lines": {
      const many = spec.series.length > 12;
      return {
        ...common,
        legend: spec.showLegend ? { top: 0, textStyle: { color: text } } : { show: false },
        grid: { left: 60, right: 24, top: spec.showLegend ? 40 : 24, bottom: 56 },
        tooltip: { trigger: many ? "item" : "axis", confine: true },
        xAxis: { type: "category", data: spec.categories, name: spec.xLabel, nameLocation: "middle", nameGap: 32, boundaryGap: !many, ...ax },
        yAxis: { type: "value", name: spec.yLabel, scale: true, ...ax },
        animation: !many,
        series: spec.series.flatMap((s, i) => {
          const color = s.emphasis ? "#ef4444" : colors[i % colors.length];
          const line = {
            type: "line",
            name: s.name,
            data: s.values,
            symbol: s.emphasis || !many ? "circle" : "none",
            symbolSize: s.emphasis ? 9 : 6,
            lineStyle: many && !s.emphasis ? { width: 1, opacity: 0.35, color: theme.dark ? "#94a3b8" : "#64748b" } : { width: s.emphasis ? 3.5 : 2, color },
            itemStyle: { color },
            z: s.emphasis ? 5 : 2,
          };
          const out: object[] = [line];
          if (s.errors) {
            out.push(errorSeries(`${s.name} CI`, s.values.map((v, k) => [k, (v ?? 0) - (s.errors?.[k] ?? 0), (v ?? 0) + (s.errors?.[k] ?? 0)]), color));
          }
          return out;
        }),
      };
    }
    case "scatter": {
      const xs = spec.points.map((p) => p[0]);
      const ys = spec.points.map((p) => p[1]);
      const lo = Math.min(...xs, ...ys);
      const hi = Math.max(...xs, ...ys);
      return {
        ...common,
        grid: { left: 60, right: 24, top: 24, bottom: 48 },
        xAxis: { type: "value", name: spec.xLabel, nameLocation: "middle", nameGap: 30, min: Math.floor(lo), max: Math.ceil(hi), ...ax, splitLine: { show: false } },
        yAxis: { type: "value", name: spec.yLabel, min: Math.floor(lo), max: Math.ceil(hi), ...ax },
        series: [
          { type: "scatter", data: spec.points, symbolSize: 7, itemStyle: { color: colors[0], opacity: 0.75 } },
          ...(spec.diagonal ? [{ type: "line", data: [[lo, lo], [hi, hi]], symbol: "none", lineStyle: { color: "#ef4444", type: "dashed" }, silent: true, tooltip: { show: false }, name: "y = x" }] : []),
        ],
      };
    }
    case "normalCurve": {
      const zc = normInv(1 - spec.alpha / (spec.alt === "two-sided" ? 2 : 1));
      const pdf = (x: number) => Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI);
      const xs: number[] = [];
      for (let x = -4.5; x <= 4.5001; x += 0.05) xs.push(Number(x.toFixed(2)));
      const inRej = (x: number) => (spec.alt === "two-sided" ? Math.abs(x) >= zc : spec.alt === "greater" ? x >= zc : x <= -zc);
      const zMark = Math.max(-4.4, Math.min(4.4, spec.z));
      return {
        ...common,
        legend: { top: 0, textStyle: { color: text } },
        grid: { left: 52, right: 24, top: 36, bottom: 48 },
        tooltip: { trigger: "axis", confine: true },
        xAxis: { type: "value", min: -4.5, max: 4.5, name: "Z", nameLocation: "middle", nameGap: 28, ...ax, splitLine: { show: false } },
        yAxis: { type: "value", name: "密度 Density", ...ax },
        series: [
          { type: "line", name: "H₀ 下的標準常態分布", data: xs.map((x) => [x, pdf(x)]), symbol: "none", lineStyle: { color: colors[0], width: 2 } },
          {
            type: "line",
            name: `拒絕域 Rejection region (α = ${spec.alpha})`,
            data: xs.map((x) => (inRej(x) ? [x, pdf(x)] : [x, null])),
            symbol: "none",
            lineStyle: { width: 0 },
            areaStyle: { color: "#ef4444", opacity: 0.35 },
            connectNulls: false,
          },
          {
            type: "line",
            name: `觀察到的 Z = ${fmtNum(spec.z, 2)}`,
            data: [],
            markLine: {
              symbol: "none",
              silent: true,
              lineStyle: { color: "#f59e0b", width: 3 },
              label: { formatter: `Z = ${fmtNum(spec.z, 2)}`, color: text },
              data: [{ xAxis: zMark }],
            },
            itemStyle: { color: "#f59e0b" },
            tooltip: { show: false },
          },
        ],
      };
    }
    case "ci": {
      const lo = Math.min(...spec.items.map((i) => i.low), spec.nullValue);
      const hi = Math.max(...spec.items.map((i) => i.high), spec.nullValue);
      const pad = (hi - lo) * 0.2 || 0.1;
      return {
        ...common,
        grid: { left: 110, right: 40, top: 24, bottom: 54 },
        xAxis: { type: "value", min: lo - pad, max: hi + pad, name: spec.xLabel, nameLocation: "middle", nameGap: 32, ...ax, splitLine: { show: false } },
        yAxis: { type: "category", data: spec.items.map((i) => i.name), ...ax },
        series: [
          {
            type: "custom",
            data: spec.items.map((it, i) => [it.low, it.high, i, it.estimate]),
            encode: { x: [0, 1], y: 2 },
            renderItem: (_p: unknown, api: RenderApi) => {
              const l = api.coord([api.value(0), api.value(2)]);
              const h = api.coord([api.value(1), api.value(2)]);
              const e = api.coord([api.value(3), api.value(2)]);
              const st = api.style({ stroke: colors[0], fill: undefined, lineWidth: 3 });
              return {
                type: "group",
                children: [
                  { type: "line", shape: { x1: l[0], y1: l[1], x2: h[0], y2: h[1] }, style: st },
                  { type: "line", shape: { x1: l[0], y1: l[1] - 7, x2: l[0], y2: l[1] + 7 }, style: st },
                  { type: "line", shape: { x1: h[0], y1: h[1] - 7, x2: h[0], y2: h[1] + 7 }, style: st },
                  { type: "circle", shape: { cx: e[0], cy: e[1], r: 6 }, style: { fill: colors[0] } },
                ],
              };
            },
          },
          {
            type: "scatter",
            data: spec.items.map((it, i) => [it.estimate, i]),
            symbolSize: 1,
            tooltip: { formatter: (p: { dataIndex: number }) => {
              const it = spec.items[p.dataIndex];
              return `${it.name}<br/>估計值 ${fmtNum(it.estimate, 4)}<br/>區間 [${fmtNum(it.low, 4)}, ${fmtNum(it.high, 4)}]`;
            } },
            markLine: { symbol: "none", silent: true, lineStyle: { color: "#ef4444", type: "dashed" }, label: { formatter: `無差異 (${spec.nullValue})`, color: text }, data: [{ xAxis: spec.nullValue }] },
          },
        ],
      };
    }
  }
}
