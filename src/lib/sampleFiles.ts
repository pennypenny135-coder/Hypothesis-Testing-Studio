import * as XLSX from "xlsx";
import type { AnalysisConfig, TestType } from "@/types/statistics";
import { TEST_LIBRARY } from "./testLibrary";
import { downloadBlob } from "./formatting";

type Row = (string | number)[];

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normal(r: () => number, m: number, s: number): number {
  const u = Math.max(1e-9, r());
  const v = r();
  return m + s * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const round = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
const id = (prefix: string, i: number, w = 3) => `${prefix}${String(i + 1).padStart(w, "0")}`;

interface Sample {
  header: string[];
  rows: Row[];
  expected: [string, string][];
}

export const SAMPLE_PRESETS: Record<TestType, Partial<AnalysisConfig>> = {
  "one-sample-t": { testType: "one-sample-t", outcome: "處理時間", targetValue: 10, alternative: "less", alpha: 0.05 },
  "paired-t": { testType: "paired-t", pairingId: "員工ID", before: "訓練前分數", after: "訓練後分數", alternative: "greater", alpha: 0.05 },
  "one-sample-z": { testType: "one-sample-z", zMode: "mean", outcome: "訂單金額", targetValue: 500, popSd: 100, alternative: "two-sided", alpha: 0.05 },
  "one-way-anova": { testType: "one-way-anova", outcome: "銷售額", group: "銷售團隊", alpha: 0.05 },
  "two-way-anova": { testType: "two-way-anova", outcome: "表現分數", factorA: "部門", factorB: "性別", includeInteraction: true, alpha: 0.05 },
  "rm-anova": { testType: "rm-anova", subjectId: "客戶ID", timeVar: "月份", outcome: "滿意度", sphericityCorrection: "auto", alpha: 0.05 },
  "independent-t": { testType: "independent-t", outcome: "轉換金額", group: "版本", equalVar: "welch", alternative: "two-sided", alpha: 0.05 },
  "two-proportion-z": { testType: "two-proportion-z", outcome: "Converted", group: "版本", successValue: "1", alternative: "two-sided", alpha: 0.05 },
};

function build(test: TestType): Sample {
  const r = rng(20240 + test.length * 7);
  switch (test) {
    case "one-sample-t": {
      const rows: Row[] = [];
      for (let i = 0; i < 60; i++) rows.push([round(Math.max(3, normal(r, 9.2, 1.6)), 1)]);
      return {
        header: ["處理時間"],
        rows,
        expected: [
          ["建議選擇的 Outcome", "處理時間"],
          ["建議選擇的 Group / Factor / Pairing ID", "不需要（只有一個數值欄位）"],
          ["目標值 Target value", "10（分鐘）"],
          ["建議 alpha", "0.05"],
          ["建議 alternative hypothesis", "Less than（想證明平均處理時間低於 10 分鐘）"],
          ["預期結果方向", "樣本平均約 9.2 分鐘，低於目標 10 分鐘；預期達到統計顯著（p < 0.05）。"],
          ["解讀提示", "請同時查看 Cohen's d 及 95% 信賴區間；Shapiro-Wilk 應顯示資料大致常態。"],
        ],
      };
    }
    case "paired-t": {
      const rows: Row[] = [];
      for (let i = 0; i < 45; i++) {
        const b = Math.min(95, Math.max(30, normal(r, 62, 8)));
        const a = Math.min(100, Math.max(30, b + normal(r, 7, 5)));
        rows.push([id("E", i), Math.round(b), Math.round(a)]);
      }
      return {
        header: ["員工ID", "訓練前分數", "訓練後分數"],
        rows,
        expected: [
          ["建議選擇的 Outcome", "Before = 訓練前分數；After = 訓練後分數"],
          ["建議選擇的 Group / Factor / Pairing ID", "Pairing ID = 員工ID"],
          ["建議 alpha", "0.05"],
          ["建議 alternative hypothesis", "Greater than（After − Before > 0，即分數有提升）"],
          ["預期結果方向", "培訓後平均分數約高 7 分；預期顯著（p < 0.001），效應量為大。"],
          ["解讀提示", "留意沒有對照組時，不能肯定進步全部來自培訓；請查看差異直方圖是否大致對稱。"],
        ],
      };
    }
    case "one-sample-z": {
      const rows: Row[] = [];
      for (let i = 0; i < 200; i++) {
        rows.push([id("C", i), Math.round(Math.max(50, normal(r, 520, 100))), r() < 0.09 ? 1 : 0]);
      }
      return {
        header: ["客戶ID", "訂單金額", "Converted"],
        rows,
        expected: [
          ["建議選擇的 Outcome", "Mean Z-test：訂單金額；Proportion Z-test：Converted"],
          ["建議選擇的 Group / Factor / Pairing ID", "不需要"],
          ["目標值", "Mean Z-test：目標 500，已知母體 SD = 100；Proportion Z-test：目標比例 0.05"],
          ["建議 alpha", "0.05"],
          ["建議 alternative hypothesis", "Mean：Two-tailed；Proportion：Greater than（轉換率高於 5%）"],
          ["預期結果方向", "平均訂單金額約 520，略高於 500；轉換率約 9%，高於 5%。"],
          ["解讀提示", "母體標準差必須是真正已知的數值；比例檢定請確認 n×p₀ ≥ 10。"],
        ],
      };
    }
    case "one-way-anova": {
      const teams: [string, number][] = [["Team A", 118000], ["Team B", 128000], ["Team C", 142000]];
      const rows: Row[] = [];
      let k = 0;
      for (let i = 0; i < 35; i++) {
        for (const [t, m] of teams) rows.push([id("E", k++), t, Math.round(Math.max(40000, normal(r, m, 16000)) / 500) * 500]);
      }
      return {
        header: ["員工ID", "銷售團隊", "銷售額"],
        rows,
        expected: [
          ["建議選擇的 Outcome", "銷售額"],
          ["建議選擇的 Group / Factor / Pairing ID", "Group variable = 銷售團隊（3 組，每組 35 人）"],
          ["建議 alpha", "0.05"],
          ["建議 alternative hypothesis", "不適用（ANOVA 為整體檢定）"],
          ["預期結果方向", "Team C 平均最高、Team A 最低；預期 ANOVA 顯著，Tukey HSD 顯示 A–C 差異最明顯。"],
          ["解讀提示", "請看 Eta-squared 了解分組解釋了多少變異，並檢查 Levene 檢定。"],
        ],
      };
    }
    case "two-way-anova": {
      const means: Record<string, [number, number]> = { Sales: [78, 72], Marketing: [70, 82], Support: [74, 75] };
      const rows: Row[] = [];
      let k = 0;
      for (let i = 0; i < 22; i++) {
        for (const d of Object.keys(means)) {
          (["Male", "Female"] as const).forEach((g, gi) => {
            rows.push([id("E", k++), d, g, Math.round(Math.min(100, normal(r, means[d][gi], 6)))]);
          });
        }
      }
      return {
        header: ["員工ID", "部門", "性別", "表現分數"],
        rows,
        expected: [
          ["建議選擇的 Outcome", "表現分數"],
          ["建議選擇的 Group / Factor / Pairing ID", "Factor A = 部門（3 組）；Factor B = 性別（2 組）"],
          ["建議 alpha", "0.05"],
          ["建議 alternative hypothesis", "不適用；請勾選「包含交互作用」"],
          ["預期結果方向", "Sales 部門男性較高，Marketing 部門女性較高 → 預期 部門 × 性別 的交互作用顯著。"],
          ["解讀提示", "交互作用顯著時，請先看交互作用圖，不要單獨解讀主效應。每個組合 22 筆。"],
        ],
      };
    }
    case "rm-anova": {
      const rows: Row[] = [];
      for (let i = 0; i < 36; i++) {
        const base = normal(r, 6.8, 0.7);
        [0, 0.6, 1.2].forEach((eff, t) => {
          rows.push([id("C", i), `Month ${t + 1}`, round(Math.min(10, Math.max(1, base + eff + normal(r, 0, 0.4))), 1)]);
        });
      }
      return {
        header: ["客戶ID", "月份", "滿意度"],
        rows,
        expected: [
          ["建議選擇的 Outcome", "滿意度"],
          ["建議選擇的 Group / Factor / Pairing ID", "Subject ID = 客戶ID；Time / Condition = 月份（3 個時間點）"],
          ["建議 alpha", "0.05"],
          ["建議 alternative hypothesis", "不適用"],
          ["預期結果方向", "平均滿意度由約 6.8 逐月升至約 8.0；預期顯著，Partial η² 為大。"],
          ["解讀提示", "請留意 Mauchly 球形性檢定；如不成立，結果會以 Greenhouse-Geisser 校正為準。"],
        ],
      };
    }
    case "independent-t": {
      const rows: Row[] = [];
      for (let i = 0; i < 45; i++) {
        rows.push([id("C", i * 2), "A", Math.round(Math.max(200, normal(r, 1150, 240)) / 10) * 10]);
        rows.push([id("C", i * 2 + 1), "B", Math.round(Math.max(200, normal(r, 1390, 300)) / 10) * 10]);
      }
      return {
        header: ["客戶ID", "版本", "轉換金額"],
        rows,
        expected: [
          ["建議選擇的 Outcome", "轉換金額"],
          ["建議選擇的 Group / Factor / Pairing ID", "Group variable = 版本（A、B 各 45 筆）"],
          ["建議 alpha", "0.05"],
          ["建議 alternative hypothesis", "Two-tailed（是否有差異）；方法選 Welch's t-test"],
          ["預期結果方向", "版本 B 平均約高 240；預期顯著（p < 0.01），Cohen's d 約 0.9。"],
          ["解讀提示", "兩組標準差不同（A≈240、B≈300），故建議使用 Welch's t-test。"],
        ],
      };
    }
    case "two-proportion-z": {
      const mk = (n: number, s: number) => {
        const a: number[] = Array.from({ length: n }, (_, i) => (i < s ? 1 : 0));
        for (let i = a.length - 1; i > 0; i--) {
          const j = Math.floor(r() * (i + 1));
          [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
      };
      const A = mk(220, 22);
      const B = mk(220, 38);
      const rows: Row[] = [];
      for (let i = 0; i < 220; i++) {
        rows.push([id("C", i * 2), "A", A[i]]);
        rows.push([id("C", i * 2 + 1), "B", B[i]]);
      }
      return {
        header: ["客戶ID", "版本", "Converted"],
        rows,
        expected: [
          ["建議選擇的 Outcome", "Converted（1 = 轉換）"],
          ["建議選擇的 Group / Factor / Pairing ID", "Group variable = 版本（A、B 各 220 筆）"],
          ["建議 alpha", "0.05"],
          ["建議 alternative hypothesis", "Two-tailed；Success value = 1"],
          ["預期結果方向", "A 版本轉換率約 10%，B 版本約 17%；預期顯著（p ≈ 0.03）。"],
          ["解讀提示", "請同時看比例差異的信賴區間、相對風險及勝算比，並評估每個轉換的商業價值。"],
        ],
      };
    }
  }
}

export function buildSampleWorkbook(test: TestType): { wb: XLSX.WorkBook; fileName: string } {
  const doc = TEST_LIBRARY[test];
  const s = build(test);
  const wb = XLSX.utils.book_new();
  const data = XLSX.utils.aoa_to_sheet([s.header, ...s.rows]);
  data["!cols"] = s.header.map((h) => ({ wch: Math.max(12, h.length * 2 + 4) }));
  XLSX.utils.book_append_sheet(wb, data, "Data");

  const readMe: (string | number)[][] = [
    ["項目 Item", "內容 Content"],
    ["測試名稱 Test name", `${doc.nameZh} ${doc.nameEn}`],
    ["中文名稱", doc.nameZh],
    ["英文名稱", doc.nameEn],
    ["用途", doc.what],
    ["資料格式說明", doc.dataFormat],
    ["建議樣本數", doc.recommendedN],
    ["資料列數", s.rows.length],
    [],
    ["欄位說明 Column description"],
    ["欄位名稱", "意義", "資料類型", "必填欄位"],
    ...doc.columns.map((c) => [c.name, c.meaning, c.type, c.required]),
    [],
    ["常見錯誤 Common mistakes"],
    ...doc.mistakes.map((m, i) => [`${i + 1}`, m]),
    [],
    ["備註", "此檔案由 Excel Hypothesis Testing Studio 在瀏覽器內產生，數據為模擬資料，僅供示範。"],
  ];
  const rm = XLSX.utils.aoa_to_sheet(readMe);
  rm["!cols"] = [{ wch: 28 }, { wch: 80 }, { wch: 18 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, rm, "Read Me");

  const exp = XLSX.utils.aoa_to_sheet([["項目 Item", "建議 / 預期 Suggestion"], ...s.expected]);
  exp["!cols"] = [{ wch: 36 }, { wch: 90 }];
  XLSX.utils.book_append_sheet(wb, exp, "Expected Analysis");
  return { wb, fileName: doc.sampleFile };
}

export function downloadSample(test: TestType) {
  const { wb, fileName } = buildSampleWorkbook(test);
  const out = XLSX.write(wb, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
  downloadBlob(new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), fileName);
}

export function sampleAsFile(test: TestType): File {
  const { wb, fileName } = buildSampleWorkbook(test);
  const out = XLSX.write(wb, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
  return new File([out], fileName, { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
