"use client";

import { useRef } from "react";
import { useApp } from "@/hooks/useApp";
import type { ChartStyle } from "@/types/analysis";
import { Alert, Button, Card, CardBody, CardHeader, Field, Select } from "@/components/ui/primitives";
import { clearAllLocalData, storageErrorMessage } from "@/lib/storage";

export function SettingsView() {
  const { settings, updateSettings, analyses, notify, refreshRecent, config, updateConfig } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);

  const clearAll = async () => {
    if (!window.confirm("確定要清除所有本機資料？包括已儲存的分析、最近檔案與設定。此動作無法還原。")) return;
    try {
      await clearAllLocalData();
      await analyses.refresh();
      await refreshRecent();
      notify("success", "已清除所有本機資料。");
    } catch (e) {
      notify("error", storageErrorMessage(e, "清除"));
    }
  };

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold">⚙️ 設定 / Settings</h2>
      <Card>
        <CardHeader title="預設值 / Defaults" />
        <CardBody className="grid gap-4 sm:grid-cols-3">
          <Field label="預設顯著水平 Default alpha">
            <Select
              value={String(settings.defaultAlpha)}
              onChange={(e) => {
                const a = Number(e.target.value);
                updateSettings({ defaultAlpha: a });
                updateConfig({ alpha: a });
              }}
            >
              <option value="0.05">0.05</option>
              <option value="0.01">0.01</option>
              <option value="0.1">0.10</option>
            </Select>
          </Field>
          <Field label="圖表風格 Default chart style">
            <Select value={settings.chartStyle} onChange={(e) => updateSettings({ chartStyle: e.target.value as ChartStyle })}>
              <option value="classic">Classic 經典</option>
              <option value="vivid">Vivid 鮮明</option>
              <option value="mono">Mono 單色（適合列印）</option>
            </Select>
          </Field>
          <Field label="主題 Theme">
            <Select value={settings.theme} onChange={(e) => updateSettings({ theme: e.target.value as "light" | "dark" | "system" })}>
              <option value="system">跟隨系統 System</option>
              <option value="light">亮色 Light</option>
              <option value="dark">深色 Dark</option>
            </Select>
          </Field>
          <label className="flex cursor-pointer items-center gap-2 text-sm sm:col-span-3">
            <input type="checkbox" checked={settings.keepRecentFiles} onChange={(e) => updateSettings({ keepRecentFiles: e.target.checked })} />
            在本機（IndexedDB）保存最近使用的 Excel 檔案，方便重新開啟（不會上傳）
          </label>
          <p className="text-xs text-slate-500 sm:col-span-3">目前分析使用的 alpha：{config.alpha}</p>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="分析設定匯出／匯入 / Export & import configurations" />
        <CardBody className="flex flex-wrap gap-2">
          <Button onClick={analyses.exportAll} disabled={analyses.items.length === 0}>⬇ 匯出全部分析設定 JSON（{analyses.items.length}）</Button>
          <Button onClick={() => fileRef.current?.click()}>⬆ 匯入分析設定 JSON</Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) await analyses.importJson(await f.text());
              if (fileRef.current) fileRef.current.value = "";
            }}
          />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="私隱與本機資料 / Privacy & local data" />
        <CardBody className="space-y-3">
          <Alert tone="success" title="🔒 所有資料只在本機處理">
            Excel 內容、分析設定及統計結果不會上傳到任何伺服器。分析設定、最近檔案及偏好設定只儲存在你瀏覽器的 IndexedDB。
          </Alert>
          <Button variant="danger" onClick={() => void clearAll()}>
            🗑 清除所有本機資料 Clear local data
          </Button>
        </CardBody>
      </Card>
    </div>
  );
}
