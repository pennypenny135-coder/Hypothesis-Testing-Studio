"use client";

import { useMemo } from "react";
import type { ChartSpec } from "@/types/statistics";
import { useApp } from "@/hooks/useApp";
import { Button, Card, CardBody, CardHeader } from "@/components/ui/primitives";
import { buildOption } from "./chartOptions";
import { EChart } from "./EChart";
import { chartToPng } from "./exportPng";
import { downloadBlob } from "@/lib/formatting";

export function ChartCard({ spec, height = 340 }: { spec: ChartSpec; height?: number }) {
  const { dark, settings, notify } = useApp();
  const option = useMemo(() => buildOption(spec, { dark, style: settings.chartStyle }), [spec, dark, settings.chartStyle]);
  const download = async () => {
    try {
      const url = await chartToPng(spec, settings.chartStyle);
      const bin = atob(url.split(",")[1]);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      downloadBlob(new Blob([arr], { type: "image/png" }), `${spec.id}.png`);
    } catch {
      notify("error", "匯出圖表 PNG 失敗，請重新整理頁面後再試。");
    }
  };
  return (
    <Card>
      <CardHeader title={spec.title} actions={<Button size="sm" variant="ghost" onClick={download}>⬇ PNG</Button>} />
      <CardBody className="p-2">
        <EChart id={`${spec.id}`} title={spec.title} option={option} height={height} dark={dark} />
      </CardBody>
    </Card>
  );
}
