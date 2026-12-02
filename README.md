# Excel Hypothesis Testing Studio｜Excel 假設檢定工作室

一個**純前端**的 Web App：上載 Excel，不需要懂統計、SPSS、R 或 Excel Data Analysis ToolPak，就可以透過簡單的拖拉與選項完成常見假設檢定。App 會根據你選擇的欄位自動建議合適的 test，並用簡單的**繁體中文（重要術語附英文）**解釋測試目的、資料格式、假設、結果及商業含義。

> 🔒 **所有 Excel 資料、分析設定及統計結果只在你的瀏覽器內處理，不會上傳到任何第三方伺服器。**

---

## 功能列表

- 上載 `.xlsx`，選擇 worksheet 與 header row（自動偵測，預設第 1 行，可手動更改）
- Excel 解析在 **Web Worker** 進行；上載、解析、計算、匯出期間顯示**進度條**
- 最多讀取 10,000 行；超過時顯示「Excel 資料超過 10,000 行，只會處理首 10,000 行。」
- 自動忽略完全空白的行；支援中文、英文及混合欄位名；重複欄位名顯示為「欄位名 (B)」
- 欄位偵測：Excel column letter、Header、類型（Text / Number / Currency / Percentage / Date / Binary / Empty）、前 5 筆 sample、缺失值數量、是否已被使用
- **Test Builder**：分析問題選擇器、`@dnd-kit` 拖放欄位、**自動測試建議**（含原因、資料是否符合、缺失值、每組樣本數、如何修正）
- **8 個假設檢定**，每個都有完整中英文解說、資料格式、H₀/H₁、假設、常見錯誤、解讀指引
- **假設檢查**：Shapiro-Wilk、Levene（Brown-Forsythe）、IQR 離群值、Mauchly 球形性、Greenhouse-Geisser / Huynh-Feldt、缺失值報告、組別樣本數報告；以 Info / Warning / Error 標示並提供建議行動及替代方法
- **圖表（Apache ECharts）**：直方圖、箱形圖、Q-Q 圖、平均數長條圖（含誤差線）、交互作用圖、折線圖、散點圖、常態曲線（拒絕域）、信賴區間圖
- **結果頁**：Summary / 統計結果 / 圖表 / 假設檢查 / 解讀 / 匯出；資料明細使用 **virtualized table**
- **匯出**：Excel 報告（SheetJS）、圖表 PNG、Analysis configuration JSON
- **Sample Excel**：每個測試可在瀏覽器即時產生（含 `Data`、`Read Me`、`Expected Analysis` 三張工作表）；亦可一鍵載入並自動設定欄位
- **Analysis configuration** 儲存在 IndexedDB（Dexie）：儲存、重新命名、複製、刪除、載入、匯出／匯入 JSON
- 篩選器 (Filters)、預設 alpha、圖表風格、Light / Dark mode、清除本機資料
- 完整錯誤處理（繁體中文，說明問題與解決方法）

## 支援的統計測試與資料格式

| # | 測試 | 資料格式 | Sample 檔名 |
|---|---|---|---|
| 1 | 單樣本 t 檢定 One-sample t-test | 1 個數值欄位 + 目標值 | `one_sample_t_test_sample.xlsx` |
| 2 | 成對樣本 t 檢定 Paired t-test | Pairing ID ｜ 前測 ｜ 後測（寬表） | `paired_t_test_sample.xlsx` |
| 3 | 單樣本 Z 檢定 One-sample Z-test | A：數值欄 + 已知 σ + 目標值；B：二元欄 + 目標比例 | `one_sample_z_test_sample.xlsx` |
| 4 | 單因子 ANOVA One-way ANOVA（Tukey HSD） | 數值結果 ＋ 分組欄（≥ 3 組） | `one_way_anova_sample.xlsx` |
| 5 | 雙因子 ANOVA Two-way ANOVA | 數值結果 ＋ 因子 A ＋ 因子 B | `two_way_anova_sample.xlsx` |
| 6 | 重複測量 ANOVA Repeated Measures ANOVA | Subject ID ｜ 時間／條件 ｜ 數值（長表） | `repeated_measures_anova_sample.xlsx` |
| 7 | 獨立雙樣本 t 檢定 Independent two-sample t-test | 數值結果 ＋ 分組欄（2 組） | `independent_two_sample_t_test_sample.xlsx` |
| 8 | 兩比例 Z 檢定 Two-proportion Z-test | 二元結果（1/0、Yes/No、TRUE/FALSE）＋ 分組欄（2 組） | `two_proportion_z_test_sample.xlsx` |

另外，單樣本 Z 檢定內建「比例 Z 檢定 (One-proportion Z-test)」模式。

### 自動建議規則

| 用戶選擇 | 建議 |
|---|---|
| 1 數值欄 + 目標值 | One-sample t-test |
| 1 數值欄 + 已知母體 SD + 目標值 | One-sample Z-test |
| 2 數值欄（前／後）+ Pairing ID | Paired t-test |
| 1 數值欄 + 2 組 | Independent two-sample t-test |
| 1 數值欄 + 3+ 組 | One-way ANOVA |
| 1 數值欄 + Factor A + Factor B | Two-way ANOVA |
| 1 數值欄 + 3+ 時間點 + Subject ID | Repeated Measures ANOVA |
| 二元欄 + 目標比例 | One-proportion Z-test |
| 二元欄 + 2 組 | Two-proportion Z-test |

## Sample file 下載說明

在「儀表板」或「測試建構」頁按 **Download Sample Excel**。檔案由 SheetJS 在瀏覽器即時產生（不放在 `public/`），使用固定亂數種子，每次下載內容相同。每個檔案包含：

- `Data`：模擬的真實感資料（列數均達規格要求，例如 two-proportion 為 440 行）
- `Read Me`：測試名稱、中英文名稱、用途、資料格式、欄位意義／類型／必填、建議樣本數、常見錯誤
- `Expected Analysis`：建議的 Outcome / Group / Factor / Pairing ID、alpha、alternative、預期結果方向、解讀提示

## 技術棧

Next.js (App Router) · TypeScript · Tailwind CSS v4 · 自製 shadcn 風格 UI primitives · SheetJS (`xlsx`) · jStat（常態、t、F、卡方、Studentized range 分布）· Apache ECharts · Dexie.js (IndexedDB) · `@dnd-kit/core` · date-fns · Web Workers

## 本機安裝步驟

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # 產生 production build
npm run start
```

需要 Node.js 18.18+（建議 20+）。

## Vercel deployment 步驟

1. 把專案推送到 GitHub / GitLab / Bitbucket。
2. 在 Vercel 按 **Add New → Project**，匯入該 repository。
3. Framework Preset 選 **Next.js**；Build Command 使用預設的 `npm run build`；不需要設定任何環境變數。
4. 按 **Deploy**。App 不使用資料庫、後端 API、authentication 或 cloud storage，因此不需要額外設定。

> `src/app/api/health/route.ts` 只是平台用的健康檢查端點，只回傳 `{ ok: true }`，不接觸任何資料。專案模板中遺留的 `src/db`、`drizzle`、`pg` 依賴並未被 App 使用，可在自己的 fork 中安全移除。

## 使用流程

1. **資料**：上載 `.xlsx` → 選擇 worksheet 與 header row → 檢查欄位類型與缺失值。
2. **測試建構**：選擇分析問題，或把欄位拖到「結果變數／分組變數／配對 ID…」→ 查看 App 的測試建議與資料檢查。
3. 在右側設定 alpha、對立假設、目標值、已知 σ、Group 1/2、Welch/Student、是否包含交互作用、球形性校正、篩選條件。
4. 按 **執行分析** → **結果**頁查看摘要、統計結果、圖表、假設檢查與白話解讀。
5. **匯出** Excel 報告 / 圖表 PNG / 設定 JSON，或儲存分析以便日後載入。

## 統計結果解讀

- **p-value**：如果實際上沒有差異，我們觀察到目前或更極端結果的概率。p < alpha（如 0.05）→ 具統計顯著性。
- **統計顯著 ≠ 效果大**：請同時查看 **effect size**（Cohen's d、Cohen's h、η²、partial η²）與 **confidence interval**。
- **Cohen's d** 約 0.2 小、0.5 中、0.8 大；**η²** 約 0.01 小、0.06 中、0.14 大。
- 「不顯著」不代表「沒有差異」，只代表目前資料不足以下結論。
- 先看假設檢查的 Warning / Error，再決定是否信任結果或改用替代方法（Welch、Mann-Whitney、Kruskal-Wallis、Wilcoxon、Friedman、Fisher exact、混合效應模型等）。

### 計算方法摘要

- t 檢定：Student / Welch（Welch–Satterthwaite df）；CI 為雙尾 (1−α) 信賴區間。
- Z 檢定：平均數使用已知 σ；比例使用 H₀ 下的標準誤；信賴區間為 Wald。
- 兩比例：合併比例計算 Z；差異 CI 為 unpooled Wald；RR、OR 使用對數 CI（出現 0 格時做 0.5 校正）。
- One-way ANOVA：標準 F 檢定 + Tukey HSD（Tukey-Kramer，支援不等樣本）。
- Two-way ANOVA：Type III 平方和（effect coding 迴歸），支援不平衡設計，可選是否包含交互作用。
- Repeated Measures ANOVA：受試者內 F 檢定、Mauchly 球形性檢定、Greenhouse-Geisser / Huynh-Feldt ε、Bonferroni 兩兩比較。
- Shapiro-Wilk：Royston (1992) 算法（n > 5000 時等距抽樣 5000 個分位）；Levene 使用中位數版本 (Brown-Forsythe)；離群值使用 1.5×IQR（可改為 3×）。

## Assumptions（未明確細節採用的預設）

- Alternative hypothesis 的方向以「Group 1 − Group 2」或「After − Before」或「樣本 − 目標值」定義。
- 信賴區間一律為雙尾 (1 − alpha) 區間（alpha = 0.05 → 95%），即使對立假設為單尾。
- 二元欄位的「成功值」預設為 1 / Yes / TRUE，可改為 0 / No / FALSE。
- 當分組變數超過 2 組而測試需要 2 組時，用戶須在 Group 1 / Group 2 中選擇要比較的兩組。
- 欄位判斷為 Binary 的條件：所有非空值皆為 1/0、Yes/No、TRUE/FALSE（含 是/否 等）且不同值 ≤ 2。
- 90% 以上非空值可轉為數字才視為數值欄位；含 `HK$`、`$`、`¥`、`%` 等符號的文字數字會被辨識為 Currency / Percentage。
- Repeated Measures ANOVA 只使用在所有時間點都有數值的受試者（complete cases）；同一受試者同一時間點的重複值取平均。
- Paired t-test 若配對 ID 重複，只取第一筆並顯示警告。
- Tukey HSD 在 ANOVA 不顯著時仍會顯示，但附註「僅供參考」。
- 「最近 Excel 檔案」預設把檔案（≤ 40 MB）保存在本機 IndexedDB，以便重新開啟；可在設定頁關閉或清除。
- 分析設定中的欄位以「欄位顯示名稱」記錄，載入到不同檔案時只要欄位名稱相同即可套用。

## 已知限制

- 只支援 `.xlsx`（不含 `.xls`、`.csv`）；每個 worksheet 最多處理首 10,000 行資料。
- 非參數檢定（Wilcoxon、Mann-Whitney、Kruskal-Wallis、Friedman）只作為建議，尚未內建計算。
- Repeated Measures ANOVA 僅支援單一受試者內因子（不含混合設計）。
- Two-way ANOVA 要求每個因子組合至少有 1 筆資料（建議 ≥ 5）。
- 單樣本比例 Z 檢定的信賴區間為 Wald 區間，小樣本時可能不準確。
- 極大檔案可能受瀏覽器記憶體限制；遇到時請拆分 Excel 或減少欄位。
- `xlsx` (SheetJS 社群版 0.18.5) 為 npm 上最新的穩定版本；本 App 只讀取你自己的本機檔案，不處理第三方不受信任的檔案來源。

## 資料私隱說明

- Excel 檔案只在瀏覽器內由 Web Worker 解析，統計計算也在本機完成。
- 沒有後端 API、資料庫、authentication、cloud storage 或分析／追蹤腳本。
- 分析設定、最近檔案與偏好設定儲存在瀏覽器 IndexedDB；可在「設定」頁一鍵清除。
- Sample Excel 與報告均在瀏覽器內即時產生。

## 常見問題

**Q：我不知道該用哪個測試？** 到「測試建構」選擇分析問題，或直接拖入欄位，App 會自動建議並說明原因。

**Q：為什麼顯示「無法執行」？** 看建議區下方的紅色提示，每個問題都附有「如何修正」。

**Q：結果顯著但效果量很小？** 樣本很大時，很小的差異也會顯著；請以效應量與信賴區間判斷商業意義。

**Q：假設檢查出現 Warning？** 查看建議行動與替代方法；樣本 ≥ 30 時 t 檢定與 ANOVA 對輕微非常態通常仍穩健。

**Q：我的檔案超過 10,000 行？** App 只讀首 10,000 行並顯示警告；請在 Excel 先抽樣或拆分。

**Q：換瀏覽器後找不到儲存的分析？** 資料儲存在各瀏覽器自己的 IndexedDB；請用「匯出 JSON」備份並在另一個瀏覽器匯入。

## 專案結構

```text
src/
  app/                 layout、page（及平台用 health route）
  components/          excel/ tests/ charts/ assumptions/ results/ learn/ views/ layout/ ui/
  lib/                 excel.ts、statistics/*、sampleFiles.ts、testLibrary.ts、storage.ts、validation.ts、export.ts、formatting.ts
  workers/             excelParser.worker.ts、statistics.worker.ts
  hooks/               useExcel、useStatistics、useAnalyses、useApp
  types/               excel.ts、statistics.ts、analysis.ts
```
