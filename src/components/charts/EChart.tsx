"use client";

import { useEffect, useRef, useState } from "react";
import type { EChartsCoreOption } from "echarts/core";
import { registerChart, unregisterChart } from "@/lib/export";

interface Props {
  id: string;
  title: string;
  option: EChartsCoreOption;
  height?: number;
  dark: boolean;
}

type EChartsModule = typeof import("echarts/core");

let echartsPromise: Promise<EChartsModule> | null = null;
export function loadECharts(): Promise<EChartsModule> {
  if (!echartsPromise) {
    echartsPromise = (async () => {
      const core = await import("echarts/core");
      const charts = await import("echarts/charts");
      const comps = await import("echarts/components");
      const renderers = await import("echarts/renderers");
      core.use([
        charts.BarChart,
        charts.LineChart,
        charts.ScatterChart,
        charts.BoxplotChart,
        charts.CustomChart,
        comps.GridComponent,
        comps.TooltipComponent,
        comps.LegendComponent,
        comps.MarkLineComponent,
        comps.TitleComponent,
        comps.GraphicComponent,
        renderers.CanvasRenderer,
      ]);
      return core;
    })();
  }
  return echartsPromise;
}

export function EChart({ id, title, option, height = 320, dark }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const inst = useRef<ReturnType<EChartsModule["init"]> | null>(null);
  const [failed, setFailed] = useState(false);
  const optRef = useRef(option);
  useEffect(() => {
    optRef.current = option;
  });

  useEffect(() => {
    let disposed = false;
    let ro: ResizeObserver | null = null;
    loadECharts()
      .then((echarts) => {
        if (disposed || !ref.current) return;
        const chart = echarts.init(ref.current, undefined, { renderer: "canvas" });
        inst.current = chart;
        chart.setOption(optRef.current, true);
        registerChart(id, {
          title,
          getPng: () => chart.getDataURL({ type: "png", pixelRatio: 2, backgroundColor: dark ? "#0f172a" : "#ffffff" }),
        });
        ro = new ResizeObserver(() => chart.resize());
        ro.observe(ref.current);
      })
      .catch(() => setFailed(true));
    return () => {
      disposed = true;
      ro?.disconnect();
      unregisterChart(id);
      inst.current?.dispose();
      inst.current = null;
    };
  }, [id, title, dark]);

  useEffect(() => {
    inst.current?.setOption(option, true);
  }, [option]);

  if (failed) {
    return <div className="flex items-center justify-center text-sm text-rose-600" style={{ height }}>圖表載入失敗，請重新整理頁面。</div>;
  }
  return <div ref={ref} style={{ height, width: "100%" }} role="img" aria-label={title} />;
}
