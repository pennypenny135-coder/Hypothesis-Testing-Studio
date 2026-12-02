import type { SlotKey, TestType } from "@/types/statistics";

export interface ColumnDoc {
  name: string;
  meaning: string;
  type: string;
  required: string;
}

export interface TestDoc {
  id: TestType;
  nameZh: string;
  nameEn: string;
  /** 分析問題 selector label */
  ask: string;
  what: string;
  whenToUse: string[];
  businessQuestions: string[];
  dataFormat: string;
  columns: ColumnDoc[];
  example: string[][];
  h0: string;
  h1: string;
  assumptions: string[];
  ifViolated: string[];
  mistakes: string[];
  interpretation: string[];
  recommendedN: string;
  sampleFile: string;
  requiredSlots: SlotKey[];
  needs: string;
}

export const TEST_LIBRARY: Record<TestType, TestDoc> = {
  "one-sample-t": {
    id: "one-sample-t",
    nameZh: "單樣本 t 檢定",
    nameEn: "One-sample t-test",
    ask: "我的平均數是否達到某個目標值？",
    what: "單樣本 t 檢定用來比較「一組樣本的平均數」是否與一個已知的目標數值有顯著差異。母體標準差未知時最常用。",
    whenToUse: ["只有一組數值資料", "想知道平均數是否等於、高於或低於某個目標／標準", "母體標準差未知（絕大多數商業情況）"],
    businessQuestions: ["平均處理時間是否低於 10 分鐘？", "平均客戶滿意度是否高於 7 分？", "平均訂單金額是否等於目標值？"],
    dataFormat: "只需要 1 個數值欄位，每行一筆觀察值。",
    columns: [{ name: "處理時間", meaning: "每張工單的處理時間（分鐘）", type: "Number", required: "必填" }],
    example: [["處理時間"], ["8.5"], ["9.2"], ["10.1"], ["7.8"]],
    h0: "虛無假設 H₀：母體平均數 μ 等於目標值 μ₀（例如平均處理時間 = 10 分鐘）。",
    h1: "對立假設 H₁：μ ≠ μ₀（雙尾），或 μ > μ₀（大於），或 μ < μ₀（小於），取決於你的商業問題。",
    assumptions: ["資料是數值型", "觀察值彼此獨立", "資料大致呈常態分布（樣本數 ≥ 30 時較不重要）", "沒有嚴重的離群值 (outliers)"],
    ifViolated: ["資料嚴重偏態且樣本少：改用 Wilcoxon signed-rank 檢定", "有極端值：先檢查是否輸入錯誤，或同時報告中位數", "樣本數太少：先收集更多資料"],
    mistakes: ["把「沒有顯著差異」解讀成「平均數剛好等於目標」", "事後才看數據選擇單尾／雙尾", "忽略效應量，只看 p 值", "對 0/1 的轉換資料用 t 檢定（應用比例檢定）"],
    interpretation: ["看 p 值是否小於 α", "看平均差與信賴區間，判斷差異大小是否有商業意義", "看 Cohen's d：約 0.2 小、0.5 中、0.8 大"],
    recommendedN: "建議至少 30 筆；最少 2 筆",
    sampleFile: "one_sample_t_test_sample.xlsx",
    requiredSlots: ["outcome"],
    needs: "1 個數值欄位 + 目標值",
  },
  "paired-t": {
    id: "paired-t",
    nameZh: "成對樣本 t 檢定",
    nameEn: "Paired t-test",
    ask: "同一批人／項目前後有沒有改變？",
    what: "成對樣本 t 檢定比較「同一批對象」在兩個條件（例如前測／後測）下的平均差異。它看的是每一對的差值，而不是兩組的平均。",
    whenToUse: ["同一批人、產品或項目被測量兩次", "每個對象都有前、後兩個數值", "想知道介入（培訓、改版）有沒有效果"],
    businessQuestions: ["訓練前後員工分數是否有提升？", "新舊網頁的同一批用戶轉換率是否有差異？", "產品使用前後的滿意度是否有改變？"],
    dataFormat: "寬表格式：每行是一個對象，包含 Pairing ID、前測數值、後測數值三欄。",
    columns: [
      { name: "員工ID", meaning: "識別每位員工（配對 ID）", type: "Text", required: "必填" },
      { name: "訓練前分數", meaning: "培訓前的分數", type: "Number", required: "必填" },
      { name: "訓練後分數", meaning: "培訓後的分數", type: "Number", required: "必填" },
    ],
    example: [["員工ID", "訓練前分數", "訓練後分數"], ["E001", "62", "75"], ["E002", "58", "71"], ["E003", "65", "78"]],
    h0: "虛無假設 H₀：前後差值的母體平均數為 0（沒有改變）。",
    h1: "對立假設 H₁：差值平均數 ≠ 0（有改變），或 > 0（上升），或 < 0（下降）。",
    assumptions: ["每個對象都有完整的前、後兩個數值", "「差值」大致呈常態分布", "不同對象之間互相獨立", "差值沒有嚴重離群值"],
    ifViolated: ["差值嚴重偏態：改用 Wilcoxon signed-rank 檢定", "有缺漏配對：補齊資料，或排除不完整的配對", "沒有對照組：結果可能受自然成長影響，需小心因果推論"],
    mistakes: ["把前後資料當成兩個獨立組別，用了獨立 t 檢定", "配對 ID 重複或對不上", "沒有對照組就斷言是培訓造成的進步"],
    interpretation: ["看平均差異（After − Before）的方向與大小", "看 95% 信賴區間是否包含 0", "看 Cohen's d（以差值標準差標準化）"],
    recommendedN: "建議至少 30 對；最少 3 對",
    sampleFile: "paired_t_test_sample.xlsx",
    requiredSlots: ["pairingId", "before", "after"],
    needs: "Pairing ID + 前測數值欄 + 後測數值欄",
  },
  "one-sample-z": {
    id: "one-sample-z",
    nameZh: "單樣本 Z 檢定",
    nameEn: "One-sample Z-test",
    ask: "平均數或比例是否達到目標？（樣本大／母體 SD 已知）",
    what: "當母體標準差已知，或樣本量很大時，用 Z 檢定比較樣本平均數（或成功比例）與目標值。本工具支援「平均數 Z 檢定」與「比例 Z 檢定」。",
    whenToUse: ["母體標準差來自歷史資料或行業標準（已知）", "想比較轉換率等比例與目標值", "樣本數很大（例如 ≥ 100）"],
    businessQuestions: ["平均訂單金額是否與目標 HK$500 有顯著差異？", "轉換率是否顯著高於 5%？"],
    dataFormat: "A：1 個數值欄位 + 已知母體 SD + 目標值。 B：1 個二元欄位（1/0、Yes/No、TRUE/FALSE）+ 目標比例。",
    columns: [
      { name: "客戶ID", meaning: "客戶編號", type: "Text", required: "選填" },
      { name: "訂單金額", meaning: "每張訂單金額（Mean Z-test）", type: "Number / Currency", required: "Mean 模式必填" },
      { name: "Converted", meaning: "是否轉換（Proportion Z-test）", type: "Binary", required: "Proportion 模式必填" },
    ],
    example: [["客戶ID", "訂單金額", "Converted"], ["C001", "480", "1"], ["C002", "520", "0"], ["C003", "495", "1"]],
    h0: "虛無假設 H₀：母體平均數 = 目標值（或母體比例 = 目標比例）。",
    h1: "對立假設 H₁：不等於／大於／小於目標值（目標比例）。",
    assumptions: ["平均數模式：母體標準差真的已知", "樣本數夠大或資料大致常態", "比例模式：n·p₀ 與 n·(1−p₀) 都 ≥ 10", "觀察值互相獨立", "二元欄位只含 1/0、Yes/No、TRUE/FALSE"],
    ifViolated: ["不知道母體 SD：改用單樣本 t 檢定", "比例檢定樣本太少：改用精確二項檢定 (Exact binomial test)"],
    mistakes: ["把樣本標準差當成母體標準差輸入", "目標比例輸入 5 而不是 0.05", "二元欄位含有 N/A 或其他文字"],
    interpretation: ["看 Z 統計量與 p 值", "看信賴區間是否包含目標值", "看效應量（Cohen's d 或 Cohen's h）"],
    recommendedN: "建議至少 100 筆",
    sampleFile: "one_sample_z_test_sample.xlsx",
    requiredSlots: ["outcome"],
    needs: "1 個數值（或二元）欄位 + 目標值（+ 母體 SD）",
  },
  "one-way-anova": {
    id: "one-way-anova",
    nameZh: "單因子變異數分析",
    nameEn: "One-way ANOVA",
    ask: "3 個或以上組別的平均數有沒有差異？",
    what: "單因子 ANOVA 比較三個或以上獨立組別的平均數是否有顯著差異。如果整體顯著，再用 Tukey HSD 找出具體哪些組別不同。",
    whenToUse: ["1 個數值結果 + 1 個分組欄位（≥ 3 組）", "各組是不同的人／項目"],
    businessQuestions: ["三個銷售團隊的平均銷售額是否有差異？", "四個地區的客戶滿意度是否有差異？", "三種定價方案的轉換率是否有差異？"],
    dataFormat: "長表格式：每行一個對象，包含數值結果欄及分組欄。",
    columns: [
      { name: "員工ID", meaning: "員工編號", type: "Text", required: "選填" },
      { name: "銷售團隊", meaning: "分組變數（至少 3 組）", type: "Text", required: "必填" },
      { name: "銷售額", meaning: "結果變數", type: "Number / Currency", required: "必填" },
    ],
    example: [["員工ID", "銷售團隊", "銷售額"], ["E001", "Team A", "120,000"], ["E002", "Team A", "135,000"], ["E003", "Team B", "98,000"], ["E004", "Team C", "150,000"]],
    h0: "虛無假設 H₀：所有組別的母體平均數都相同。",
    h1: "對立假設 H₁：至少有一組的平均數與其他組不同。",
    assumptions: ["各組資料大致常態", "各組變異數相近 (Levene 檢定)", "觀察值互相獨立", "沒有嚴重離群值"],
    ifViolated: ["變異數不同：改用 Welch's ANOVA", "嚴重非常態：改用 Kruskal-Wallis 檢定", "組別樣本數差異大：特別留意變異數同質性"],
    mistakes: ["對多組資料重複做 t 檢定（會增加假陽性）", "ANOVA 顯著就以為所有組別都不同", "沒有看 Tukey 事後比較及效應量"],
    interpretation: ["看 F 與 p 值判斷整體是否有差異", "看 η² 知道分組解釋了多少變異", "看 Tukey HSD 表找出哪些組別有差異"],
    recommendedN: "每組建議至少 15–30 筆；每組最少 2 筆",
    sampleFile: "one_way_anova_sample.xlsx",
    requiredSlots: ["outcome", "group"],
    needs: "1 個數值欄位 + 1 個分組欄位（3+ 組）",
  },
  "two-way-anova": {
    id: "two-way-anova",
    nameZh: "雙因子變異數分析",
    nameEn: "Two-way ANOVA",
    ask: "兩個因素（及其交互作用）是否影響結果？",
    what: "雙因子 ANOVA 同時檢查兩個分類因素是否分別影響結果（主效應），以及兩個因素之間有沒有交互作用（一個因素的影響會否因另一個因素而不同）。",
    whenToUse: ["1 個數值結果 + 2 個分類因子", "想知道因素之間是否有「搭配效果」"],
    businessQuestions: ["部門與性別是否同時影響員工表現？", "廣告渠道與地區是否同時影響轉換率？", "產品類別與促銷活動是否影響銷售額？"],
    dataFormat: "長表格式：每行一個對象，包含數值結果、因子 A、因子 B。每個因子組合最好有足夠觀察值。",
    columns: [
      { name: "員工ID", meaning: "員工編號", type: "Text", required: "選填" },
      { name: "部門", meaning: "因子 A（≥ 2 組）", type: "Text", required: "必填" },
      { name: "性別", meaning: "因子 B（≥ 2 組）", type: "Text", required: "必填" },
      { name: "表現分數", meaning: "結果變數", type: "Number", required: "必填" },
    ],
    example: [["員工ID", "部門", "性別", "表現分數"], ["E001", "Sales", "Male", "78"], ["E002", "Sales", "Female", "85"], ["E003", "Marketing", "Male", "72"], ["E004", "Marketing", "Female", "88"]],
    h0: "虛無假設 H₀：因子 A 無主效應；因子 B 無主效應；A×B 無交互作用。",
    h1: "對立假設 H₁：至少一個效應存在（各效應分別檢驗）。",
    assumptions: ["殘差大致常態", "各因子組合的變異數相近", "觀察值互相獨立", "各組合有足夠且最好相近的樣本數"],
    ifViolated: ["有空白組合：合併類別或補充資料", "變異數不同：轉換數據或用穩健 ANOVA", "嚴重非常態：Aligned Rank Transform ANOVA"],
    mistakes: ["交互作用顯著時仍只解讀主效應", "組合內只有 1 筆資料", "忽略組別樣本不平衡"],
    interpretation: ["先看 A×B 交互作用是否顯著及交互作用圖", "再看各主效應的 F、p 值", "看 Partial η² 了解效果大小"],
    recommendedN: "每個組合建議至少 10–20 筆",
    sampleFile: "two_way_anova_sample.xlsx",
    requiredSlots: ["outcome", "factorA", "factorB"],
    needs: "1 個數值欄位 + 因子 A + 因子 B",
  },
  "rm-anova": {
    id: "rm-anova",
    nameZh: "重複測量變異數分析",
    nameEn: "Repeated Measures ANOVA",
    ask: "同一批對象在 3 個或以上時間點有沒有變化？",
    what: "重複測量 ANOVA 比較同一批人、產品或項目在三個或以上時間點／條件下的平均數是否有顯著變化。因為同一個對象被重複測量，它會把「個人差異」分離出來，更有檢定力。",
    whenToUse: ["同一批對象被測量 ≥ 3 次", "想看趨勢是否改變"],
    businessQuestions: ["同一批客戶在第 1、2、3 個月的滿意度是否有變化？", "同一批員工在 3 次評估的表現是否有改善？", "同一批產品在 4 個季度的銷售是否有差異？"],
    dataFormat: "長表格式：每行一次測量，包含 Subject ID、時間／條件、數值結果。每位受試者在每個時間點都有一行。",
    columns: [
      { name: "客戶ID", meaning: "受試者編號 (Subject ID)", type: "Text", required: "必填" },
      { name: "月份", meaning: "時間／條件（≥ 3 個水平）", type: "Text", required: "必填" },
      { name: "滿意度", meaning: "結果變數", type: "Number", required: "必填" },
    ],
    example: [["客戶ID", "月份", "滿意度"], ["C001", "Month 1", "7.2"], ["C001", "Month 2", "7.8"], ["C001", "Month 3", "8.4"], ["C002", "Month 1", "6.8"]],
    h0: "虛無假設 H₀：各時間點的母體平均數都相同。",
    h1: "對立假設 H₁：至少有兩個時間點的平均數不同。",
    assumptions: ["每位受試者在所有時間點都有數值（完整資料）", "殘差大致常態", "球形性 (sphericity)：各時間點兩兩差異的變異數相近", "沒有嚴重離群值"],
    ifViolated: ["球形性不成立：使用 Greenhouse-Geisser 校正（本工具自動處理）", "有缺漏：使用混合效應模型 (mixed model)", "嚴重非常態：Friedman 檢定"],
    mistakes: ["當成 One-way ANOVA（忽略同一個人重複出現）", "只有 2 個時間點仍用 RM ANOVA（應用 Paired t-test）", "沒有校正球形性"],
    interpretation: ["看 F 及（校正後）p 值", "看 Partial η² 了解變化量", "看平均趨勢圖與 Bonferroni 兩兩比較"],
    recommendedN: "建議至少 20–30 位受試者",
    sampleFile: "repeated_measures_anova_sample.xlsx",
    requiredSlots: ["subjectId", "timeVar", "outcome"],
    needs: "Subject ID + 時間／條件欄（≥ 3 水平）+ 數值欄",
  },
  "independent-t": {
    id: "independent-t",
    nameZh: "獨立雙樣本 t 檢定",
    nameEn: "Independent two-sample t-test",
    ask: "兩個獨立組別的平均數有沒有差異？",
    what: "獨立雙樣本 t 檢定比較兩個互相獨立的組別的平均數是否有顯著差異。預設使用 Welch 版本，不要求兩組變異數相等。",
    whenToUse: ["1 個數值結果 + 只有 2 個組別", "兩組是不同的人／項目"],
    businessQuestions: ["男性和女性的平均消費是否有差異？", "A/B 兩個版本的平均轉換金額是否有差異？", "新舊流程的處理時間是否有差異？"],
    dataFormat: "長表格式：每行一個對象，包含數值結果及只有 2 個組別的分組欄。",
    columns: [
      { name: "客戶ID", meaning: "客戶編號", type: "Text", required: "選填" },
      { name: "版本", meaning: "分組變數（2 組：A、B）", type: "Text", required: "必填" },
      { name: "轉換金額", meaning: "結果變數", type: "Number / Currency", required: "必填" },
    ],
    example: [["客戶ID", "版本", "轉換金額"], ["C001", "A", "1,200"], ["C002", "A", "980"], ["C003", "B", "1,450"], ["C004", "B", "1,320"]],
    h0: "虛無假設 H₀：兩組的母體平均數相同（μ₁ = μ₂）。",
    h1: "對立假設 H₁：μ₁ ≠ μ₂（雙尾），或 μ₁ > μ₂，或 μ₁ < μ₂。",
    assumptions: ["兩組各自大致常態（n ≥ 30 較不重要）", "變異數相等（Student）或不假設相等（Welch）", "兩組互相獨立", "沒有嚴重離群值"],
    ifViolated: ["變異數不同：使用 Welch's t-test（預設）", "嚴重非常態：Mann-Whitney U 檢定", "同一批人被測兩次：改用 Paired t-test"],
    mistakes: ["把配對資料當作獨立資料", "兩組樣本差異大卻不看 Levene 檢定", "只看 p 值而忽略差異有多大"],
    interpretation: ["看平均差與 95% 信賴區間", "看 p 值及 Cohen's d", "看箱形圖比較兩組分布"],
    recommendedN: "每組建議至少 30 筆；最少 2 筆",
    sampleFile: "independent_two_sample_t_test_sample.xlsx",
    requiredSlots: ["outcome", "group"],
    needs: "1 個數值欄位 + 分組欄位（2 組）",
  },
  "two-proportion-z": {
    id: "two-proportion-z",
    nameZh: "兩比例 Z 檢定",
    nameEn: "Two-proportion Z-test",
    ask: "兩個組別的成功比例（如轉換率）有沒有差異？",
    what: "兩比例 Z 檢定比較兩個獨立組別的「成功比例」是否有顯著差異，常用於 A/B 測試的轉換率比較。",
    whenToUse: ["結果是二元（成功／失敗）", "只有 2 個獨立組別"],
    businessQuestions: ["A/B 兩個網頁版本的轉換率是否有差異？", "兩個廣告活動的回覆率是否有差異？", "兩個地區的續約率是否有差異？"],
    dataFormat: "長表格式：每行一個對象，包含二元結果欄（1/0、Yes/No、TRUE/FALSE）及只有 2 個組別的分組欄。",
    columns: [
      { name: "客戶ID", meaning: "客戶編號", type: "Text", required: "選填" },
      { name: "版本", meaning: "分組變數（2 組）", type: "Text", required: "必填" },
      { name: "Converted", meaning: "是否轉換（1/0）", type: "Binary", required: "必填" },
    ],
    example: [["客戶ID", "版本", "Converted"], ["C001", "A", "1"], ["C002", "A", "0"], ["C003", "B", "1"], ["C004", "B", "1"]],
    h0: "虛無假設 H₀：兩組的母體成功比例相同（p₁ = p₂）。",
    h1: "對立假設 H₁：p₁ ≠ p₂（雙尾），或 p₁ > p₂，或 p₁ < p₂。",
    assumptions: ["結果只有兩種值（1/0、Yes/No、TRUE/FALSE）", "兩組互相獨立", "每個格子的期望次數 ≥ 5（建議 ≥ 10）"],
    ifViolated: ["樣本太少／期望次數低：Fisher's exact test", "同一批人兩次比較：McNemar 檢定"],
    mistakes: ["把轉換「金額」當作比例檢定（應用 t 檢定）", "忽略樣本數太少的風險", "只看相對差異而忽略絕對差異"],
    interpretation: ["看比例差異及信賴區間", "看相對風險 (RR) 與勝算比 (OR)", "結合每個轉換的價值評估業務影響"],
    recommendedN: "每組建議至少 200 筆",
    sampleFile: "two_proportion_z_test_sample.xlsx",
    requiredSlots: ["outcome", "group"],
    needs: "1 個二元欄位 + 分組欄位（2 組）",
  },
};

export const TEST_ORDER: TestType[] = [
  "one-sample-t",
  "paired-t",
  "one-sample-z",
  "independent-t",
  "one-way-anova",
  "two-way-anova",
  "rm-anova",
  "two-proportion-z",
];

export interface Concept {
  id: string;
  title: string;
  body: string[];
}

export const CONCEPTS: Concept[] = [
  { id: "what", title: "1. 假設檢定是什麼？ What is a hypothesis test?", body: ["假設檢定是一套用數據回答「是真的有差異，還是只是巧合？」的方法。我們先假設「沒有差異」，再看看目前的數據是否足夠令人懷疑這個假設。", "例如：新流程平均處理時間是 9.2 分鐘，目標是 10 分鐘。這 0.8 分鐘的差距是真的改善，還是抽樣造成的隨機波動？假設檢定就是幫你判斷這一點。"] },
  { id: "when", title: "2. 什麼時候使用？ When to use", body: ["當你只有「樣本」數據（不是全部客戶、全部訂單），卻想對「整體」下結論時。", "例如只抽查 60 張工單，想推論所有工單的處理時間；或 A/B 測試各只有數百位用戶，想判斷哪個版本較好。"] },
  { id: "question", title: "3. 它回答什麼商業問題？", body: ["「有沒有差異？」、「有沒有改善？」、「有沒有達標？」、「哪一組比較好？」、「兩個因素有沒有搭配效果？」。", "它不直接回答「為什麼」，也不保證因果關係。"] },
  { id: "format", title: "4. 需要什麼資料格式？ Data format", body: ["大多數測試使用「長表」：每行是一個對象，每欄是一個變數（例如：客戶ID｜版本｜轉換金額）。", "成對 t 檢定使用「寬表」：每行一個對象，兩個欄位是前後測量。每個測試的詳細格式可在該測試的 Learn 頁面及 Sample Excel 中查看。"] },
  { id: "h0", title: "5. 虛無假設是什麼？ Null hypothesis (H₀)", body: ["虛無假設是「沒有差異／沒有效果」的立場，例如「平均處理時間 = 10 分鐘」或「A、B 兩版本轉換率相同」。", "檢定的邏輯像法庭：先假設被告無罪（H₀），除非證據強到難以用巧合解釋，才推翻它。"] },
  { id: "h1", title: "6. 對立假設是什麼？ Alternative hypothesis (H₁)", body: ["對立假設是你想證明的說法。雙尾 (two-tailed)：只問「有沒有差異」；右尾 (greater)：問「是否更高」；左尾 (less)：問「是否更低」。", "請在看數據之前，依據商業問題決定方向。"] },
  { id: "p", title: "7. p 值是什麼？ p-value", body: ["p-value 是「如果實際上沒有差異，我們觀察到目前或更極端結果的概率」。", "例如 p = 0.03，代表如果 H₀ 為真，只有 3% 的機會見到這麼大（或更大）的差異。p 越小，越難用巧合解釋。", "p 值不是「H₀ 為真的概率」，也不是效果大小。"] },
  { id: "sig", title: "8. 什麼叫統計顯著？ Statistically significant", body: ["如果 p-value < alpha（顯著水平，通常 0.05），我們說結果具有統計顯著性。", "但統計顯著不代表效果一定大，也不代表有商業價值。樣本很大時，極小的差異也可以顯著。所以同時要查看 effect size 和 confidence interval。"] },
  { id: "ci", title: "9. 信賴區間是什麼？ Confidence interval", body: ["95% 信賴區間是對真實數值的一個「合理範圍」。例如平均差 [0.4, 1.2] 分鐘，表示真實的改善很可能介乎 0.4 至 1.2 分鐘。", "如果差異的信賴區間不包含 0，通常與 p < 0.05 的結論一致。區間越窄，估計越精準。"] },
  { id: "effect", title: "10. 效應量是什麼？ Effect size", body: ["效應量描述「差異有多大」，不受樣本量影響。Cohen's d：0.2 小、0.5 中、0.8 大。Eta-squared (η²)：0.01 小、0.06 中、0.14 大。", "例如 p 很小但 d = 0.05，代表差異雖然「真實」，卻小到可能沒有實際意義。"] },
  { id: "assumptions", title: "11. 有什麼假設？ Assumptions", body: ["常見假設：資料獨立、大致常態、各組變異數相近、沒有嚴重離群值、（重複測量）球形性。", "App 會自動執行 Shapiro-Wilk（常態）、Levene（變異數）、IQR（離群值）、Mauchly（球形性）檢查，並用「Info / Warning / Error」標示嚴重程度。"] },
  { id: "violated", title: "12. 假設不成立時怎麼辦？", body: ["不要慌。先看嚴重程度：樣本夠大時，t 檢定與 ANOVA 對輕微非常態相當穩健。", "變異數不同 → 用 Welch；嚴重非常態或有極端值 → 用非參數檢定（Wilcoxon、Mann-Whitney、Kruskal-Wallis、Friedman）；球形性不成立 → Greenhouse-Geisser 校正。"] },
  { id: "mistakes", title: "13. 常見錯誤是什麼？ Common mistakes", body: ["只看 p 值；把「不顯著」當成「沒有差異」；看到結果才選單尾；對多組資料重複做 t 檢定；把配對資料當獨立資料；忽略離群值和樣本量；把相關當成因果。"] },
  { id: "interpret", title: "14. 如何解讀結果？ How to interpret", body: ["四步：① 看 p 值與 α → 有沒有統計證據；② 看效應量 → 差異多大；③ 看信賴區間 → 合理範圍；④ 看假設檢查 → 結果是否可靠。最後，把數字翻譯成商業語言：這個差異值不值得行動？"] },
  { id: "normality", title: "補充：常態性與 Q-Q plot", body: ["Shapiro-Wilk 檢定的 p 值小於 0.05，代表資料與常態分布有顯著差異。Q-Q plot 中點越貼近對角線，越接近常態。", "樣本很大時，Shapiro-Wilk 太敏感，輕微偏離也會顯著；請配合圖表判斷。"] },
  { id: "anova", title: "補充：ANOVA 與事後比較", body: ["ANOVA 把總變異分成「組間」與「組內」。如果組間變異遠大於組內變異，F 值就會大，p 值就會小，代表至少有一組不同。", "ANOVA 顯著後，用 Tukey HSD 比較每對組別，並自動控制「多重比較」造成的假陽性。"] },
];
