# 空拍實景模擬網站 — 設計規格


## Context
使用者想在起飛前就知道「這樣飛、這個角度、這個時間會拍到什麼」。以公開 3D 城市模型 + 模擬相機視角 + 日照計算做到。產品分「體驗模式」(沉浸、自由飛、不談參數)與「規劃模式」(專業參數 + 輸出),共用同一 3D 引擎;體驗中收藏的畫面可一鍵轉為規劃方案。

**已確認前提**:先做個人自用,但**架構須保留日後雲端儲存、線上分享給他人、商用的彈性**;全球、寫實場景;桌機瀏覽器為主;機型 DJI Mini / Air / Mavic 系列;輸出 = 拍攝單 + DJI 航點 KMZ。專案目錄 `/Users/heng-ancheng/drone-planner` 目前為空。

## 技術選型
- **Vite + TypeScript + CesiumJS**,純前端、無後端
- **Google Photorealistic 3D Tiles**(Map Tiles API,key 放 `.env.local` 的 `VITE_GOOGLE_MAPS_KEY`,不進 repo)
- 失敗退路:Cesium OSM Buildings + 衛星影像 + 提示
- 日照:Cesium `viewer.clock` + `shadows` 做光影;SunCalc 算方位角/高度角、黃金/藍調時刻
- 測試:Vitest

## 架構
```
src/
  engine/   scene.ts(Viewer/Tiles/地形) drone.ts(狀態+飛行物理) camera.ts(FOV/雲台/比例)
            sun.ts(時間→太陽、光影) shot.ts(Shot 型別與運算)
  modes/    explore/  plan/
  export/   shotsheet.ts  wpml.ts
  profiles/ drones.ts(Mini 4 Pro、Air 3、Mavic 3 等 FOV/感光元件/限高)
  state/    project.ts(單一 Shot[] store、JSON 匯入匯出、URL hash)
  storage/  ProjectStore 介面 + LocalProjectStore(第 1 期唯一實作)
  sources/  SceneSource 介面 + GooglePhotorealistic / CesiumOsm 實作
```

## 為雲端/商用預留的彈性(現在只定介面,不實作雲端)
- **儲存抽象**:`ProjectStore { list(); get(id); save(project); delete(id) }`,皆為 async。現在只有 `LocalProjectStore`(IndexedDB/localStorage);日後加 `CloudProjectStore`(如 Supabase/Firebase)不需改 UI 與 engine。
- **專案資料可上雲**:`Project = { id(uuid), schemaVersion, name, ownerId?, createdAt, updatedAt, droneProfileId, shots, dateTime }`;純 JSON 可序列化,有版本號供日後遷移。`ownerId` 先留空,日後接登入。
- **分享**:第 1 期用 URL hash 分享「視角」;日後分享「整份專案」走 `CloudProjectStore` 產生的短連結,URL 格式預留 `/p/:id`。
- **場景資料來源抽象**:`SceneSource` 介面讓 Google 3D Tiles 可替換(OSM Buildings、Cesium ion、未來其他供應商),避免被單一供應商條款或計價綁死。
- **API key**:前端 key 以 HTTP referrer 限制網域 + 設定每日配額;上線時換成部署網域專用 key。不需後端代理。
- **商用條款注意(Google Map Tiles API)**:
  - 商用可行,但需綁帳單、依用量計費,且畫面必須顯示 Google 標誌與資料歸屬(attribution)——UI 需保留歸屬區塊,不可遮蔽。
  - 條款限制快取/儲存 tiles 內容:**縮圖/拍攝單截圖不上傳到雲端長期儲存**。雲端只存 Shot 參數,縮圖在檢視時由場景重新渲染;本機暫存縮圖視為使用者個人用途。此點在做雲端版前需再核對最新條款。
- 程式碼分層維持 engine 不依賴 storage/UI,日後若要做 SaaS 或 App 容易拆分。
- 資料持久化一律經 `ProjectStore`,不直接碰 localStorage。
- `Shot = { id, lat, lon, altAGL, heading, gimbalPitch, profileId, action: photo|videoStart|videoStop|none, holdSec, dateTime, thumbnail? }`
- 模式切換不重載場景;兩模式讀寫同一 store。

## 共同 UI
地點搜尋(geocoder/貼座標)、日期+時刻滑桿(即時光影、標示日出/黃金/藍調時刻)、右上「體驗 ⇄ 規劃」切換。

## 體驗模式
- 全螢幕第一人稱;DJI Mode 2 風格鍵位:WASD 平移、QE 旋轉、Space/Shift 升降、滾輪雲台;Gamepad API 手把
- 極簡 HUD:AGL/海拔、距起飛點、太陽方向羅盤;可切換三分格線
- `F`/⭐ 收藏 → 存 Shot + 縮圖到底部膠卷列
- 超過限高(預設 120m AGL)HUD 轉橘色提醒,不阻擋
- 「用這些畫面做計畫」:收藏 Shot 依最近鄰排序成航點 → 切至規劃模式

## 規劃模式
- 左:3D 俯視,顯示各機位視錐、航線、太陽方位線;右:選中機位的相機預覽
- 側欄 Shot 列表,可精確編輯所有欄位
- 每機位提示:逆光/順光(太陽與相機方向夾角)
- 輸出:拍攝單(截圖+參數,列印為 PDF)、DJI WPML/KMZ

## 航點匯出注意
DJI Fly(Mini/Air)官方不支援匯入 KMZ;做法是在 DJI Fly 建空航點任務後替換手機內對應 `.kmz`。App 內附換檔教學,並標示此方式可能因 DJI 更新失效。拍攝單為保證可用的輸出。

## 準確度與錯誤處理
- AGL 以地形高 + geoid 修正換算;WPML 轉為 DJI 所需高度基準
- UI 註明:3D Tiles 有數公尺誤差、樹木/新建物可能缺漏、陰影不含雲量
- API key 失效/超額 → 退路場景 + 提示;無 WebGL2 → 說明頁

## 分期
1. 核心場景:3D Tiles、機型相機視角、時間軸+日照陰影、URL 狀態
2. 體驗模式:飛行控制、HUD、收藏膠卷列
3. 規劃模式:機位編輯、視錐、順逆光、拍攝單
4. WPML/KMZ 匯出 + 換檔教學
5.(未來)雲端:登入、`CloudProjectStore`、專案分享連結、部署

首份實作計畫涵蓋第 1、2 期。

## 驗證
- Vitest:`LocalProjectStore` 存取與 schemaVersion 讀寫、太陽位置(對照 NOAA 已知值)、FOV 換算、AGL/海拔轉換、Shot→WPML XML 結構與座標、航點排序
- `npm run dev` 後以內建瀏覽器實際飛行、拖時間軸看陰影變化、收藏→轉規劃,截圖確認
- 需要使用者自行申請 Google Map Tiles API key 放入 `.env.local`
