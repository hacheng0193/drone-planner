# 規劃模式飛行操控與航線預覽 — 設計規格

## Context
規劃模式目前是三欄：左側機位清單／表單（320px）、中間 3D 俯視航線圖、右側「相機預覽」。右側預覽只是依機位數值擺放的靜態畫面，無法操控；要用飛的調整構圖必須切回體驗模式，左側清單就看不到。窄螢幕（≤900px）時預覽只剩約 320×180，且被 Cesium／Google 版權標示幾乎蓋滿。

使用者要的是：
1. 在規劃模式中直接在大空拍畫面飛行（沿用體驗模式的 WASD／搖桿／觸控），同時看得到左側機位清單，飛到滿意位置後一鍵覆寫選取機位或新增為機位。
2. 「預覽航線」：照實際匯出給 DJI 的任務行為模擬飛一遍，用相機視角播放，可暫停、拖動、加速。

**本期不做**：電池／總時間可行性評估、離地高度與建物碰撞警示（之後另開功能）。

## 決策摘要
- 版面：**主畫面＋子母畫面**。空拍畫面為主區域，俯視圖縮成角落小視窗，可互換。
- 飛行實作：**沿用 ExploreMode**（方案 1），規劃模式不再停用飛行控制，只決定畫面區域。
- 模擬規則：**對齊 `wpml.ts` 匯出行為**。
- 飛行速度：存進專案 `Project.flightSpeed`，匯出與預覽共用。

## 1. 版面與規劃模式中的飛行

### 桌面版（>900px）
```
┌ topbar ─────────────────────────────────────────────┐
│ 清單/編輯 │                                           │
│ (320px)   │         大空拍畫面（可飛行，HUD 照常）    │
│ #1 #2 #3  │                                           │
│ 表單…     │  [更新此機位] [新增為機位] [▶ 預覽航線]   │
│ 匯出…     │                        ┌────────────┐     │
│           │                        │ 俯視圖 PiP │⇄   │
│           │                        └────────────┘     │
├ 時間面板（66px）────────────────────────────────────┤
```

- **飛行**：規劃模式下 `ExploreMode` 保持 active。`ExploreMode.layout()` 改為可接受外部提供的「可用區域」（側欄右側、topbar 下、時間面板上）；未提供時維持現行全寬行為。HUD 與觸控搖桿原本即依 `--camera-*` CSS 變數對齊畫面，會隨之移動。規劃模式不顯示體驗模式的 minimap（由 PiP 取代）。
- **選取機位**：呼叫 `explore.applyView(shot)`，無人機移至機位，時間、鏡頭、比例一併套用。
- **偏離提示**：無人機位置或朝向和選取機位不同時，畫面上顯示「已偏離 #N」與兩個按鈕：
  - **更新此機位**：以 `captureShot` 取得的位置、高度、離地高度、機頭、雲台、鏡頭、比例覆寫選取機位；保留 `id`、`action`、`holdSec`、`time`。因朝向為手動調整，清除 `target`（與現行「手動改角度會解除目標」規則一致）。
  - **還原**：再次 `applyView(selected)`。
- **新增為機位**：以目前畫面建立新機位，插在選取機位之後並選取它。規劃模式下 F 鍵改為此功能（體驗模式 F 仍為收藏）。
- **子母畫面（PiP）**：`PlanScene` 縮成右下角小視窗，新增一個無人機標記，飛行時即時更新位置（節流）。按 ⇄ 與主畫面互換：
  - 俯視圖為主畫面時：拖曳機位、在地圖指定目標／起飛點照常可用；空拍畫面縮進 PiP、只能看，飛行輸入暫停。
  - 開始「在地圖指定目標／起飛點」時自動把俯視圖換成主畫面。
- **版權標示**：主畫面與 PiP 的 Cesium credits 改為精簡單行小字；Google／Cesium logo 依 ToS 保持可見，不隱藏。

### 窄螢幕／手機（≤900px）
- 清單為抽屜，沿用現有「機位與匯出」切換鈕。
- 空拍畫面佔滿可用區域，觸控搖桿照常顯示。
- PiP 縮小置於右上角，避開觸控搖桿。
- 三個操作按鈕收成畫面上方一排小按鈕。

### 移除
- 左右對半版面（`planPreviewRect`）與「相機預覽」標籤。

## 2. 航線預覽

### 模擬模組 `src/engine/missionSim.ts`（純函式）
```ts
buildMission(shots: readonly Shot[], takeoff: GeoPosition | null | undefined, speed: number): Mission
sampleMission(mission: Mission, t: number): MissionSample
// MissionSample = { lat, lon, height, heading, pitch, lensIndex,
//                   phase: 'approach' | 'fly' | 'action' | 'hover', index: number, recording: boolean }
// Mission 含 duration、各航段起訖時間、各航點抵達時間（供時間軸刻度與跳轉）
```

規則（對齊 `wpml.ts`）：
- **航段**：相鄰航點間直線（ECEF 線性插值，對應 `useStraightLine`）。每段從靜止加速、減速停於航點（對應 `toPointAndStop…`）：梯形速度曲線，加速度常數 `2 m/s²`，最高速為專案飛行速度；距離不足以達最高速時為三角形曲線。
- **機頭**：航段中依距離進度平滑內插，取較短方向（350°→10° 為 +20°），對應 `smoothTransition` + `followBadArc`。
- **雲台俯仰**：航段中線性內插（`usePointSetting`）。
- **抵達航點**：依序
  1. 動作：`photo` 佔 1 秒（phase `action`，播放器閃白並標示「拍照」）；`videoStart` / `videoStop` 切換 `recording`（瞬間）；`none` 無。
  2. 懸停 `holdSec` 秒（phase `hover`）。
- **起飛段**：有 `takeoff` 時，先由起飛點垂直上升至航點 1 高度，再水平直線飛至航點 1，phase 為 `approach`，時間軸標記為「近似」（實際行為取決於 DJI 範本設定）。無 `takeoff` 時由航點 1 開始（t=0 即抵達航點 1）。
- **鏡頭**：抵達航點時切換為該機位的 `lensIndex`。由於匯出一律使用廣角（`payloadLensIndex: wide`），非廣角機位在播放時顯示「實際任務將使用廣角」提示。
- **0 距離航段**：不移動，只轉向；轉向時間取 `max(0.5s, |Δheading| / 90°/s)`，避免除以零。
- **時間界限**：`sampleMission` 將 t 限制在 `[0, duration]`。
- **場景時間**：由第一個機位的 `time` 起算，加上模擬經過秒數。

### 播放器 `src/modes/plan/MissionPlayer.ts`
- 「▶ 預覽航線」：暫停 ExploreMode 輸入，每幀以 `sampleMission` 設定主 Viewer 相機（位置、朝向、FOV）與場景時間；PiP 無人機標記同步移動。
- 空拍畫面底部控制列：`▶/⏸`、時間軸（航點刻度、起飛段不同色）、`經過 / 總長`（mm:ss）、`1× 2× 4×`、`✕ 結束`。
- 左上狀態標籤：「→ #3 · 4.2 m/s」「#3 拍照」「#3 懸停 1.5s」；錄影中顯示 ● REC。
- 快捷鍵：空白鍵播放／暫停、Esc 結束。拖動時間軸可跳轉；點清單機位跳到該航點抵達時刻。
- 播放中修改機位或速度：重建 Mission，保留目前時間（超出則夾到新的 duration）。
- 結束：回到目前選取機位（`applyView`），恢復飛行輸入。
- 0 個機位時按鈕停用。

### 飛行速度
- `Project.flightSpeed?: number`，範圍 0.1–15 m/s，預設 3。
- **不升 `SCHEMA_VERSION`**：比照 `takeoff`，為選填欄位；`parseProject` 讀取時缺值或超出範圍視為 3，舊專案與舊版匯出檔都能讀。
- `AppStore` 新增 `setFlightSpeed`。匯出面板的速度輸入框改為讀寫此值；匯出時使用它。

## 3. 錯誤處理與邊界情況
- 播放中切回體驗模式、切換專案、離開規劃模式：播放自動停止（`LatestOnly` 模式，舊動畫幀不會再生效）。
- 0 個機位：預覽停用。1 個機位：有起飛點則模擬起飛段＋該航點；否則只模擬抵達動作與懸停。
- 錄影未配對（有開始無停止）：預覽照常，● REC 亮到結束；匯出的既有檢查仍會阻擋。
- 無人機瞬移中或地面高度未載入時按更新／新增：沿用 `captureShot` 的 busy 錯誤，以 toast 提示。
- 互換 PiP 或結束播放時，若選取機位已刪除，改選清單第一個。

## 4. 測試
- `tests/engine/missionSim.test.ts`：
  - 總時長＝各航段＋動作＋懸停
  - 梯形／三角形速度曲線的距離與時間
  - 航段中點的位置、機頭、雲台
  - 較短方向轉向（350°→10°）
  - 錄影狀態切換
  - 起飛段（上升＋水平）
  - 0 距離航段
  - t 超出範圍時夾限
- `tests/state/project.test.ts`：`flightSpeed` 預設值與範圍檢查。
- `tests/export/`：匯出使用專案速度。
- 規劃版面計算（主畫面／PiP 位置、互換、窄螢幕）拆成純函式並單元測試，取代 `planPreviewRect`。
- 瀏覽器實測（桌面與手機尺寸）：規劃模式飛行、更新／新增機位、PiP 互換、完整播放航線預覽，附截圖。

## 5. 改動檔案
| 檔案 | 改動 |
|---|---|
| `src/engine/missionSim.ts`（新） | 模擬計算 |
| `src/modes/plan/MissionPlayer.ts`（新） | 播放器與控制列 |
| `src/modes/plan/layout.ts` | 改寫為主畫面＋PiP 版面計算 |
| `src/modes/plan/PlanMode.ts` | 版面、PiP 互換、更新／新增機位、偏離提示、整合播放器 |
| `src/modes/plan/PlanScene.ts` | 無人機標記、小視窗尺寸 |
| `src/modes/explore/ExploreMode.ts` | `layout()` 可接受外部可用區域；規劃模式 F 鍵 |
| `src/main.ts` | 規劃模式不再停用 ExploreMode；接上回呼 |
| `src/state/project.ts`、`src/state/appStore.ts` | `flightSpeed` |
| `src/export/ExportPanel.ts` | 速度讀寫專案值 |
| `src/styles.css`、`src/i18n/*` | 版面、精簡版權標示、新文字 |
