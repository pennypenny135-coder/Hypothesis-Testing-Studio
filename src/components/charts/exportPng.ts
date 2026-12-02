import type { ChartSpec } from "@/types/statistics";
import type { ChartStyle } from "@/types/analysis";
import { buildOption } from "./chartOptions";
import { loadECharts } from "./EChart";
import { downloadBlob } from "@/lib/formatting";

/** Render a chart off-screen (light theme, white background) and return a PNG data URL. */
export async function chartToPng(spec: ChartSpec, style: ChartStyle): Promise<string> {
  const echarts = await loadECharts();
  const el = document.createElement("div");
  el.style.cssText = "position:fixed;left:-10000px;top:0;width:960px;height:520px";
  document.body.appendChild(el);
  const chart = echarts.init(el, undefined, { renderer: "canvas", width: 960, height: 520 });
  try {
    chart.setOption({ ...buildOption(spec, { dark: false, style }), animation: false, backgroundColor: "#ffffff" }, true);
    return chart.getDataURL({ type: "png", pixelRatio: 2, backgroundColor: "#ffffff" });
  } finally {
    chart.dispose();
    el.remove();
  }
}

function dataUrlToBlob(url: string): Blob {
  const bin = atob(url.split(",")[1]);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: "image/png" });
}

export async function exportAllChartPngs(
  specs: ChartSpec[],
  style: ChartStyle,
  prefix: string,
  onProgress: (v: number, label: string) => void,
): Promise<number> {
  let i = 0;
  for (const s of specs) {
    onProgress(Math.round((i / Math.max(1, specs.length)) * 100), `產生圖表 PNG：${s.title}`);
    const url = await chartToPng(s, style);
    downloadBlob(dataUrlToBlob(url), `${prefix}_${s.id}.png`);
    i++;
    await new Promise((r) => setTimeout(r, 300));
  }
  onProgress(100, "完成");
  return specs.length;
}
