# TRON 地址 OCR 糾錯與模糊比對系統

OCR 辨識 TRON 地址後，驗證正確性並提供辨識信心分數。若有錯誤，找出最可能的正確地址。

## 核心策略

1. **Base58Check checksum 糾錯**（主要）— 不需要地址庫
2. **Tronscan 地址庫輔助**（次要）— 用已知地址驗證和排序
3. **TronGrid 鏈上驗證** — 確認候選地址是否為活躍帳戶

## 支援的錯誤類型

| 錯誤類型 | 說明 | 搜尋空間 | 速度 |
|----------|------|---------|------|
| 非 Base58 字符 | `0`→`o`, `O`→`o`, `I`→`1`, `l`→`1` | 自動修正 | < 1ms |
| 空格/不可見字符 | OCR 產生的多餘空格 | 自動清理 | < 1ms |
| 單字符替換 | 1 個字辨識錯誤 | 34 × 57 = 1,938 | ~20ms |
| 雙字符替換 | 2 個字辨識錯誤 | ~1.8M | ~12s |
| 多 1 個字 | OCR 重複辨識 | 35 | ~3ms |
| 少 1 個字 | OCR 漏辨識 | 35 × 58 = 2,030 | ~17ms |
| 多 2 個字 | OCR 重複辨識 2 字 | C(36,2) = 630 | ~13ms |
| 少 2 個字 | OCR 漏辨識 2 字 | ~1.8M | ~13s |

## 架構

```
OCR 辨識結果 (可能有錯的完整地址)
        │
        ▼
┌─────────────────────┐
│ 1. 格式標準化       │  清理空格、統一非 Base58 字符
└────────┬────────────┘
         ▼
┌─────────────────────┐    通過 → 信心度高
│ 2. Checksum 驗證    │──────────→ TronGrid 查帳戶確認
└────────┬────────────┘
         │ 不通過
         ▼
┌─────────────────────┐
│ 3. OCR 糾錯引擎     │  依長度差異選擇策略：
│  ├ 長度正確: 替換   │  - 單/雙字符替換（OCR 混淆優先）
│  ├ 多 1-2 字: 刪除  │  - 逐位置嘗試刪除
│  └ 少 1-2 字: 插入  │  - 逐位置嘗試插入 Base58 字符
└────────┬────────────┘
         ▼
┌─────────────────────┐
│ 4. Checksum 過濾    │  只保留 checksum 通過的候選
└────────┬────────────┘
         ▼
┌─────────────────────┐
│ 5. 地址庫比對排序   │  已知地址加分、活躍度排序
└────────┬────────────┘
         ▼
┌─────────────────────┐
│ 6. TronGrid 驗證    │  查詢候選是否為鏈上活躍帳戶
└────────┬────────────┘
         ▼
    排序後的候選清單 + 信心分數
```

## 目錄結構

```
/tron
├── src/
│   ├── index.ts                      # 入口，啟動 API 服務
│   ├── api/
│   │   ├── app.ts                    # Express 設定
│   │   └── routes/
│   │       └── verify.ts             # POST /api/v1/verify 路由
│   ├── core/
│   │   ├── address-validator.ts      # Base58Check 編解碼 + checksum 驗證
│   │   ├── ocr-corrector.ts          # OCR 糾錯引擎（核心）
│   │   └── ocr-confusion-matrix.ts   # OCR 常見混淆字符對照表
│   ├── services/
│   │   ├── trongrid-client.ts        # TronGrid API 客戶端
│   │   ├── address-db.ts             # 地址庫管理（Tronscan 資料）
│   │   └── scoring.ts                # 信心分數計算
│   └── types/
│       └── index.ts                  # TypeScript 型別定義
├── data/
│   └── known-addresses.json          # Tronscan 下載的已知地址
├── scripts/
│   └── fetch-addresses.ts            # 從 Tronscan 批量下載地址
├── package.json
├── tsconfig.json
└── .env.example
```

## 快速開始

```bash
# 安裝依賴
npm install

# 啟動 API 服務
npm start

# 下載已知地址庫（可選）
TRONSCAN_API_KEY=xxx npm run fetch-addresses
```

## API

### POST /api/v1/verify

驗證 TRON 地址並糾錯。

**Request:**
```json
{
  "address": "T9yD14Nj9jAxAB4dbGeiX9h8unkKLxmGkn"
}
```

**Response:**
```json
{
  "input": "T9yD14Nj9jAxAB4dbGeiX9h8unkKLxmGkn",
  "checksumValid": false,
  "verified": [
    {
      "address": "T9yD14Nj9j7xAB4dbGeiX9h8unkKLxmGkn",
      "confidence": 0.8,
      "editDistance": 1,
      "corrections": [
        {
          "position": 10,
          "from": "A",
          "to": "7",
          "type": "substitution"
        }
      ],
      "isKnownAddress": false,
      "accountInfo": {
        "address": "T9yD14Nj9j7xAB4dbGeiX9h8unkKLxmGkn",
        "balance": 294765804,
        "txCount": 0,
        "isActive": true
      }
    }
  ],
  "unverified": [],
  "bestMatch": "T9yD14Nj9j7xAB4dbGeiX9h8unkKLxmGkn",
  "overallConfidence": 0.8
}
```

### Response 欄位說明

| 欄位 | 說明 |
|------|------|
| `verified` | 鏈上確認存在的候選地址（可信，應優先採用） |
| `unverified` | 僅 checksum 通過、鏈上不存在的候選（僅供參考） |
| `bestMatch` | 最佳候選，優先從 `verified` 選取，fallback 到 `unverified` |
| `overallConfidence` | `bestMatch` 的信心分數 |

### Correction Types

| type | 說明 |
|------|------|
| `substitution` | 字符替換（原始字符被替換為正確字符） |
| `deletion` | 刪除多餘字符（OCR 重複辨識） |
| `insertion` | 插入缺失字符（OCR 漏辨識） |

## 信心分數計算

```
score = checksum_valid       (+0.5)
      + edit_distance_bonus  (0 edits: +0.4, 1 edit: +0.2, 2 edits: +0.0)
      + ocr_confusion_bonus  (每個混淆對: +0.1, 最多 +0.2)
      + known_address_bonus  (+0.2)
      + active_account_bonus (+0.1)
```

最高分 1.0（checksum 通過 + 無修改 + 已知地址 + 鏈上活躍）。

## 環境變數

| 變數 | 說明 | 必要 |
|------|------|------|
| `TRONGRID_API_KEY` | TronGrid API Key（提高 rate limit） | 否（有免費公開額度） |
| `TRONSCAN_API_KEY` | Tronscan API Key（下載地址庫用） | 否 |
| `PORT` | API 服務埠 | 否（預設 3000） |

## 依賴

- **express** — API 框架
- **bs58check** — Base58Check 編解碼
- **axios** — HTTP 客戶端（TronGrid/Tronscan）
- **typescript** / **ts-node** — TypeScript 支援
