# 空拍預演

起飛前,在寫實 3D 城市裡依機型畫角飛一遍,並依拍攝地的當地時間預覽日照與陰影。

## 快速開始

```bash
npm install
cp .env.example .env.local   # 填入金鑰
npm run dev
```

> 目前「Google 寫實(直連)」已暫停,寫實 3D 改走 Google(ion),只需要 Cesium ion token。要恢復直連時,取消 `src/main.ts` 中所有標記為 `[Google 直連停用]` 的註解。Google 金鑰現在只用於地址搜尋(選用)。

### 取得 Google 金鑰

1. 在 Google Cloud Console 建立專案並綁定帳單(個人用量通常在免費額度內)。
2. 啟用 **Map Tiles API**(3D 場景必要)與 **Geocoding API**(地址搜尋,選用)。
3. 建立 API key,並在「應用程式限制」設定 HTTP referrer,例如 `http://localhost:5173/*`;另外設定每日配額上限。
4. 把 key 填入 `.env.local` 的 `VITE_GOOGLE_MAPS_KEY`。這個 key 會打包進前端,所以一定要設定 referrer 限制。

選用:在 `VITE_CESIUM_ION_TOKEN` 填入 Cesium ion token,可以使用另外兩種來源:

- **Google(ion)**:同一份 Google 寫實 3D,改走 Cesium ion 串流,不需要 Google 金鑰。ion 免費方案只限個人、非商用。
- **Cesium OSM**:OSM 建物量體 + 世界地形。

頂列可以切換來源。無法使用的來源會標 ⚠,滑鼠移上去或點一下就會顯示原因。小地圖一律和 3D 來源同一家:Google 3D 配 Google 2D,OSM 配 OSM。

## 操作

鍵盤配置與 DJI 美國手(Mode 2)相同:WASD 就是左搖桿、方向鍵就是右搖桿。頂列的「⌨ 操作說明」可以隨時展開這張表。

| 按鍵 | 功能 |
| --- | --- |
| W / S | 上升 / 下降(左搖桿) |
| A / D | 左 / 右轉向(左搖桿) |
| ↑ / ↓ | 前進 / 後退(右搖桿) |
| ← / → | 左 / 右平移(右搖桿) |
| Q / E、滾輪 | 雲台上仰 / 下壓 |
| F | 收藏目前畫面 |
| G | 三分構圖格線 |
| V | 切換 16:9 / 4:3 |
| C | 速度模式 C / N / S |
| L | 切換鏡頭(多鏡頭機型) |
| M | 顯示 / 隱藏小地圖 |

小地圖:右上 ⤢ 切換大小,拖曳可自由查看(⌖ 回到無人機);點地圖上任一點會詢問是否把起飛點換到那裡。

時間面板右側的「陰影：開／關」可即時切換場景陰影,方便辨別 3D 模型表面的陰影條紋。

也支援標準遊戲手把(同樣配置,LB/RB 控制雲台)。

## 前往地點

建議先到 Google 地圖搜尋並開啟地點,複製瀏覽器網址列中帶有經緯度的完整網址,貼入頂列搜尋框並按 Enter。搜尋框下方的介紹可隱藏或重新顯示。地點頁面的網址會使用地標釘的精確座標;「分享」產生的短網址(`maps.app.goo.gl/…`)不含座標,請先開啟它,再複製網址列上的完整網址。也可直接輸入座標(`25.0339, 121.5645`),或在啟用 Geocoding API 後輸入地址。

## 準確度

預覽僅供參考:3D 模型有數公尺誤差,樹木與新建物可能缺漏,陰影只計算幾何、不含雲量。起飛前請確認當地法規與禁航區。

## 開發

```bash
npm test          # 單元測試
npm run typecheck
npm run build
```

架構與規格:`docs/superpowers/specs/2026-09-30-drone-planner-design.md`
