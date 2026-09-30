# 核心場景 + 體驗模式 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 做出第 1、2 期:可以在寫實 3D 城市中,依機型相機畫角自由飛行、拖時間軸看日照光影、收藏畫面並以連結分享視角的網頁。

**Architecture:** Vite + TypeScript 純前端。`src/engine` 放與 UI 無關的純邏輯(座標、FOV、日照、時區、飛行物理)與 Cesium 薄封裝;`src/sources` 以 `SceneSource` 介面抽象 3D 資料來源;`src/storage` 以 `ProjectStore` 介面抽象儲存(本期只有 localStorage 實作,日後可換雲端);`src/state` 管專案資料與 URL 狀態;`src/modes/explore` 是體驗模式;`src/ui` 是共用 UI 元件。純邏輯全部以 Vitest 做 TDD,Cesium/DOM 部分以瀏覽器實測驗證。

**Tech Stack:** CesiumJS 1.145、Google Photorealistic 3D Tiles(Map Tiles API)、suncalc 2.x、@photostructure/tz-lookup 11.x、Vite 8、Vitest 5、TypeScript(strict)。

**Spec:** `docs/superpowers/specs/2026-09-30-drone-planner-design.md`

## Global Constraints

- Node ≥ 20;套件版本:`cesium@1.145`、`suncalc@2`、`@photostructure/tz-lookup@11`、`vite@8`、`vitest@5`、`typescript@5`。
- **suncalc v2 的角度單位是「度」,方位角以北為 0、順時針**(與 v1 的弧度/以南為 0 不同),不可再轉換。
- 無後端。所有專案持久化一律經 `ProjectStore` 介面,UI 與 engine 不得直接呼叫 `localStorage`(唯一例外:`main.ts` 把 `window.localStorage` 傳給 `LocalProjectStore`)。
- `src/engine/*` 不得 import `src/ui`、`src/modes`、`src/storage`、`src/state`。
- API key 只能從 `.env.local`(`VITE_GOOGLE_MAPS_KEY`、`VITE_CESIUM_ION_TOKEN`)經 `import.meta.env` 讀取,`.env.local` 永不 commit。
- Cesium 的 credit/歸屬區(畫面左下,含 Google 標誌)必須保持可見、不可被 HUD 或面板遮蔽(Google Map Tiles 條款)。
- 內部高度一律為 WGS84 橢球高(公尺);HUD 顯示「H = 相對起飛點高度」與「AGL = 離地高度」。
- 限高預設 120 m AGL,超過只提醒(HUD 轉橘色),不阻擋。
- UI 文字使用繁體中文。
- 每個 commit 訊息結尾加上:`Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`

**與規格的欄位對應(刻意調整)**:`Shot` 延伸 `ViewState`,所以規格中的 `gimbalPitch`→`pitch`、`dateTime`→`time`,並另外加上 `height`(橢球高)、`lensIndex`、`aspect`。`Project` 多一個 `lastView` 欄位。本期不做規劃模式、模式切換鈕、航點排序與匯出(第 3、4 期)。

## Review Focus

1. **跨時區地點**:使用者人在台灣,規劃東京或紐約的拍攝時,時間軸必須是「拍攝地的當地時間」(含夏令時間),而不是瀏覽器所在時區 → Task 3 時區測試(台北、紐約夏/冬令、DST 跳時缺口)。
2. **在輸入框打字不能讓無人機飛**:包括注音輸入法組字中、下拉選單、日期欄位;切換視窗後按鍵不能「卡住」→ Task 4 `isTypingTarget` 測試;Task 9 keyboard 的 blur/visibilitychange 清空與瀏覽器實測。
3. **分頁切到背景再回來**:幀間隔可能好幾秒,無人機不能因此瞬移 → Task 4 `MAX_STEP_SECONDS` 截斷測試。
4. **地面高度未知**(圖磚還沒載入、或傳送到玉山這類高山):HUD 要顯示 `--`、不能用錯的地面高度把無人機夾到錯誤位置、也不能讓它出生在地底 → Task 4 `clampToGround(undefined)` 測試、Task 10 `hudModel` 的 `--` 測試、Task 9 teleport 先取最精細地面高度。
5. **localStorage 被縮圖塞滿**:存檔失敗時必須讓使用者看到提示,不能默默遺失 → Task 5 `StorageFullError` 測試、Task 6 `onSaveError`/`describeSaveError` 測試。

---

## File Structure

```
package.json, tsconfig.json, vitest.config.ts, index.html, .env.example, .gitignore, README.md
scripts/copy-cesium.mjs            把 Cesium 靜態資源複製到 public/cesiumStatic(不進 git)
src/
  main.ts                          組裝所有元件(唯一知道全部模組的地方)
  styles.css
  vite-env.d.ts                    import.meta.env 型別
  engine/
    geo.ts                         經緯度位移、距離、角度正規化(純)
    camera.ts                      35mm 等效焦距 → FOV、輸出比例(純)
    time.ts                        座標 → 時區、當地時間 ⇄ UTC(純)
    sun.ts                         太陽方位/高度、光線時段、日出日落(純)
    drone.ts                       無人機狀態與飛行物理(純)
    scene.ts                       Cesium Viewer 建立、相機套用、地面高度取樣、場景時間
    capture.ts                     擷取畫面縮圖
    support.ts                     WebGL2 偵測
  profiles/drones.ts               機型資料(鏡頭、雲台範圍、限高)
  sources/
    SceneSource.ts                 介面 + loadBestSource(依序嘗試、失敗退路)
    googleSource.ts                Google Photorealistic 3D Tiles
    osmSource.ts                   Cesium OSM Buildings + 世界地形(退路)
  storage/
    ProjectStore.ts                介面 + StorageFullError
    LocalProjectStore.ts           localStorage 實作
  state/
    project.ts                     Project / Shot / ViewState 型別、建立與驗證
    urlState.ts                    ViewState ⇄ URL hash
    appStore.ts                    單一狀態容器 + 延遲自動存檔
    bootstrap.ts                   載入最近專案或新建
  modes/explore/
    input.ts                       鍵盤/手把 → ControlInput(純)
    keyboard.ts                    鍵盤與滾輪監聽
    gamepad.ts                     Gamepad API 輪詢
    hud.ts                         HUD 資料模型(純)+ DOM
    ExploreMode.ts                 體驗模式主迴圈
  ui/
    layout.ts                      畫面比例 letterbox 計算(純)
    phases.ts                      時段顏色/標籤/時間格式(純)
    toast.ts                       提示訊息與致命錯誤頁
    timePanel.ts                   日期 + 時刻滑桿 + 日照資訊
    topbar.ts                      頂列(搜尋、機型、鏡頭、分享)
    coords.ts                      解析座標字串(純)
    geocode.ts                     Google Geocoding(純解析 + fetch)
    searchBar.ts                   搜尋框
    filmstrip.ts                   收藏膠卷列
  util/
    dom.ts                         el() 建立元素
    debounce.ts                    debounce(含 flush/cancel)
tests/                             對應 src 結構的 *.test.ts,helpers/memoryStorage.ts
```

---

### Task 1: 專案骨架 + 地理計算

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `index.html`, `scripts/copy-cesium.mjs`, `src/main.ts`, `src/styles.css`, `src/vite-env.d.ts`, `src/engine/scene.ts`, `src/engine/geo.ts`
- Modify: `.gitignore`
- Test: `tests/engine/geo.test.ts`

**Interfaces:**
- Produces: `EARTH_RADIUS_M: number`;`interface LonLat { lon: number; lat: number }`;`offsetLonLat(lon, lat, east, north): LonLat`;`horizontalDistance(a: LonLat, b: LonLat): number`(公尺);`normalizeLon(lon): number`(→ [-180,180));`normalizeDeg360(deg): number`(→ [0,360));`createViewer(container: HTMLElement): Viewer`

- [ ] **Step 1: 建立 package.json 與安裝套件**

`package.json`:
```json
{
  "name": "drone-planner",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "postinstall": "node scripts/copy-cesium.mjs",
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "typecheck": "tsc --noEmit"
  }
}
```

`scripts/copy-cesium.mjs`:
```js
import { cpSync, existsSync, rmSync } from 'node:fs';

const src = 'node_modules/cesium/Build/Cesium';
const dest = 'public/cesiumStatic';

if (!existsSync(src)) {
  console.warn('[copy-cesium] cesium not installed yet, skipping');
  process.exit(0);
}
rmSync(dest, { recursive: true, force: true });
for (const dir of ['Workers', 'ThirdParty', 'Assets', 'Widgets']) {
  cpSync(`${src}/${dir}`, `${dest}/${dir}`, { recursive: true });
}
console.log('[copy-cesium] copied Cesium static assets to', dest);
```

Run:
```bash
npm i cesium@1.145 suncalc@2 @photostructure/tz-lookup@11
npm i -D typescript@5 vite@8 vitest@5
node scripts/copy-cesium.mjs
```
Expected: `public/cesiumStatic/Workers` 等四個資料夾存在。

- [ ] **Step 2: 設定檔**

`.gitignore`(整份取代):
```
node_modules/
dist/
public/cesiumStatic/
.env.local
.env*.local
.DS_Store
```

`tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "isolatedModules": true,
    "noEmit": true,
    "types": ["vite/client"]
  },
  "include": ["src", "tests", "vitest.config.ts"]
}
```

`vitest.config.ts`:
```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
```

`src/vite-env.d.ts`:
```ts
/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GOOGLE_MAPS_KEY?: string;
  readonly VITE_CESIUM_ION_TOKEN?: string;
}
```

`index.html`:
```html
<!doctype html>
<html lang="zh-Hant">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>空拍預演</title>
    <script>
      window.CESIUM_BASE_URL = '/cesiumStatic/';
    </script>
  </head>
  <body>
    <div id="app">
      <div id="stage"></div>
      <div id="ui"></div>
    </div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

`src/styles.css`:
```css
:root {
  --fg: #e8ecf1;
  --muted: #9aa4b2;
  --accent: #4cc2ff;
  --warn: #ff9f1a;
  --panel: rgba(14, 18, 24, 0.82);
  --border: rgba(255, 255, 255, 0.12);
  font-family: system-ui, -apple-system, 'PingFang TC', 'Noto Sans TC', sans-serif;
  font-size: 14px;
  color: var(--fg);
}
html, body { margin: 0; height: 100%; overflow: hidden; background: #000; }
#app { position: fixed; inset: 0; }
#stage { position: absolute; top: 52px; left: 0; right: 0; bottom: 150px; overflow: hidden; background: #000; }
#stage .cesium-viewer, #stage .cesium-widget { width: 100%; height: 100%; }
#ui { position: absolute; inset: 0; pointer-events: none; }
#ui > * { pointer-events: auto; }
button, input, select { font: inherit; color: inherit; }
.fatal { position: fixed; inset: 0; display: grid; place-content: center; gap: 8px; padding: 16px; text-align: center; color: var(--fg); background: #0b0d10; }
.fatal h1 { font-size: 20px; margin: 0; }
.fatal p { color: var(--muted); max-width: 520px; margin: 0; }
```

`src/engine/scene.ts`:
```ts
import { ShadowMode, Viewer } from 'cesium';

export function createViewer(container: HTMLElement): Viewer {
  const viewer = new Viewer(container, {
    baseLayer: false,
    animation: false,
    timeline: false,
    baseLayerPicker: false,
    geocoder: false,
    homeButton: false,
    sceneModePicker: false,
    navigationHelpButton: false,
    fullscreenButton: false,
    infoBox: false,
    selectionIndicator: false,
    shadows: true,
    terrainShadows: ShadowMode.ENABLED,
  });
  viewer.shadowMap.softShadows = true;
  viewer.shadowMap.size = 2048;
  viewer.shadowMap.maximumDistance = 3000;
  viewer.shadowMap.darkness = 0.4;
  viewer.clock.shouldAnimate = false;
  viewer.scene.postProcessStages.fxaa.enabled = true;
  return viewer;
}
```

`src/main.ts`(暫時版本,Task 7 會取代):
```ts
import 'cesium/Build/Cesium/Widgets/widgets.css';
import './styles.css';
import { createViewer } from './engine/scene';

createViewer(document.getElementById('stage')!);
```

- [ ] **Step 3: 寫 geo 的失敗測試**

`tests/engine/geo.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { horizontalDistance, normalizeDeg360, normalizeLon, offsetLonLat } from '../../src/engine/geo';

describe('geo', () => {
  it('measures 0.001° of latitude as ~111.195 m', () => {
    expect(horizontalDistance({ lon: 121, lat: 25 }, { lon: 121, lat: 25.001 })).toBeCloseTo(111.195, 2);
  });

  it('offsets north and east consistently with distance', () => {
    const start = { lon: 121.5645, lat: 25.0339 };
    const north = offsetLonLat(start.lon, start.lat, 0, 100);
    expect(horizontalDistance(start, north)).toBeCloseTo(100, 2);
    expect(north.lon).toBeCloseTo(start.lon, 9);

    const east = offsetLonLat(10, 60, 100, 0);
    expect(horizontalDistance({ lon: 10, lat: 60 }, east)).toBeCloseTo(100, 1);
  });

  it('wraps longitude across the antimeridian', () => {
    expect(normalizeLon(190)).toBeCloseTo(-170, 9);
    expect(normalizeLon(-190)).toBeCloseTo(170, 9);
    expect(offsetLonLat(179.9999, 0, 100, 0).lon).toBeLessThan(-179);
  });

  it('normalizes headings into [0, 360)', () => {
    expect(normalizeDeg360(-10)).toBe(350);
    expect(normalizeDeg360(370)).toBe(10);
    expect(normalizeDeg360(360)).toBe(0);
  });
});
```

- [ ] **Step 4: 確認測試失敗**

Run: `npx vitest run tests/engine/geo.test.ts`
Expected: FAIL(找不到 `src/engine/geo`)

- [ ] **Step 5: 實作 geo.ts**

`src/engine/geo.ts`:
```ts
/** Mean Earth radius (m); used for both local offsets and distances so they agree. */
export const EARTH_RADIUS_M = 6371008.8;

const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;

export interface LonLat {
  lon: number;
  lat: number;
}

export function normalizeLon(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

export function normalizeDeg360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** Moves a point by a small local east/north offset in meters. */
export function offsetLonLat(lon: number, lat: number, east: number, north: number): LonLat {
  const dLat = north / EARTH_RADIUS_M;
  const dLon = east / (EARTH_RADIUS_M * Math.cos(toRad(lat)));
  return { lon: normalizeLon(lon + toDeg(dLon)), lat: lat + toDeg(dLat) };
}

/** Great-circle (haversine) distance in meters. */
export function horizontalDistance(a: LonLat, b: LonLat): number {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}
```

- [ ] **Step 6: 測試通過 + 型別檢查 + 開發伺服器冒煙測試**

Run: `npx vitest run tests/engine/geo.test.ts` → Expected: 4 passed
Run: `npm run typecheck` → Expected: 無錯誤
Run: `npm run dev`,用瀏覽器開 `http://localhost:5173` → Expected:畫面上有一顆藍色地球(沒有底圖)、console 沒有 `Failed to load` Cesium Workers 之類的錯誤。確認後停止伺服器。

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "chore: scaffold Vite + Cesium project with geo utilities

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: 相機 FOV、機型資料、畫面比例版面

**Files:**
- Create: `src/engine/camera.ts`, `src/profiles/drones.ts`, `src/ui/layout.ts`
- Test: `tests/engine/camera.test.ts`, `tests/profiles/drones.test.ts`, `tests/ui/layout.test.ts`

**Interfaces:**
- Produces:
  - `type OutputAspect = '16:9' | '4:3'`;`aspectRatio(a: OutputAspect): number`;`sensorHorizontalFovRad(focal35: number): number`;`verticalFovRad(hfovRad: number, aspect: number): number`
  - `interface Lens { label: string; focal35: number }`;`interface DroneProfile { id: string; name: string; lenses: Lens[]; gimbalPitchRange: readonly [number, number]; maxAglMeters: number }`;`DRONE_PROFILES: DroneProfile[]`;`DEFAULT_PROFILE_ID = 'mini4pro'`;`getProfile(id: string): DroneProfile`;`getLens(profile: DroneProfile, index: number): Lens`
  - `interface Rect { width; height; left; top }`(皆為整數 px);`CHROME = { top: 52, bottom: 150 }`;`fitAspect(availW, availH, aspect): Rect`;`stageRect(windowW, windowH, aspect): Rect`

背景:DJI 的焦距都以 35mm 等效標示,感光元件為 4:3。16:9 錄影是裁切上下、寬度不變,所以**水平 FOV 一律由 4:3 感光元件寬度計算**,輸出比例只影響垂直 FOV。Cesium 的 `PerspectiveFrustum.fov` 在畫布寬大於高時代表水平 FOV,所以只要把畫布 letterbox 成輸出比例,設定水平 FOV 即可。

- [ ] **Step 1: 寫失敗測試**

`tests/engine/camera.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { aspectRatio, sensorHorizontalFovRad, verticalFovRad } from '../../src/engine/camera';

const toDeg = (r: number) => (r * 180) / Math.PI;

describe('camera FOV', () => {
  it('24mm equivalent on a 4:3 sensor gives ~71.6° horizontal FOV', () => {
    expect(toDeg(sensorHorizontalFovRad(24))).toBeCloseTo(71.6, 0);
  });

  it('70mm equivalent is much narrower (~27.8°)', () => {
    expect(toDeg(sensorHorizontalFovRad(70))).toBeCloseTo(27.8, 0);
  });

  it('derives vertical FOV from output aspect', () => {
    const h = sensorHorizontalFovRad(24);
    expect(toDeg(verticalFovRad(h, aspectRatio('16:9')))).toBeCloseTo(44.2, 0);
    expect(toDeg(verticalFovRad(h, aspectRatio('4:3')))).toBeCloseTo(56.8, 0);
  });
});
```

`tests/profiles/drones.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE_ID, DRONE_PROFILES, getLens, getProfile } from '../../src/profiles/drones';

describe('drone profiles', () => {
  it('has unique ids and sane data', () => {
    const ids = DRONE_PROFILES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of DRONE_PROFILES) {
      expect(p.lenses.length).toBeGreaterThan(0);
      expect(p.gimbalPitchRange[0]).toBeLessThan(p.gimbalPitchRange[1]);
      expect(p.maxAglMeters).toBeGreaterThan(0);
    }
  });

  it('falls back to the default profile and first lens', () => {
    expect(getProfile('does-not-exist').id).toBe(DEFAULT_PROFILE_ID);
    const air3 = getProfile('air3');
    expect(getLens(air3, 1).focal35).toBe(70);
    expect(getLens(air3, 9)).toBe(air3.lenses[0]);
  });
});
```

`tests/ui/layout.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { fitAspect, stageRect } from '../../src/ui/layout';

describe('layout', () => {
  it('fits by width when there is spare height', () => {
    expect(fitAspect(1920, 1200, 16 / 9)).toEqual({ width: 1920, height: 1080, left: 0, top: 60 });
    expect(fitAspect(1000, 1000, 4 / 3)).toEqual({ width: 1000, height: 750, left: 0, top: 125 });
  });

  it('fits by height when the area is too wide', () => {
    expect(fitAspect(800, 300, 16 / 9)).toEqual({ width: 533, height: 300, left: 134, top: 0 });
  });

  it('reserves the top bar and bottom dock', () => {
    expect(stageRect(1920, 1200, 16 / 9)).toEqual({ width: 1774, height: 998, left: 73, top: 52 });
  });
});
```

- [ ] **Step 2: 確認失敗**

Run: `npx vitest run tests/engine/camera.test.ts tests/profiles tests/ui/layout.test.ts`
Expected: FAIL(模組不存在)

- [ ] **Step 3: 實作**

`src/engine/camera.ts`:
```ts
export type OutputAspect = '16:9' | '4:3';

/** Diagonal of a 36×24 mm full frame; 35mm-equivalent focal lengths are defined against it. */
const FULL_FRAME_DIAGONAL_MM = Math.hypot(36, 24);
/** DJI sensors are 4:3, so the sensor width is 4/5 of its diagonal. */
const SENSOR_WIDTH_EQ_MM = FULL_FRAME_DIAGONAL_MM * 0.8;

export function aspectRatio(aspect: OutputAspect): number {
  return aspect === '16:9' ? 16 / 9 : 4 / 3;
}

/** Horizontal FOV of the full 4:3 sensor; 16:9 video crops height, not width. */
export function sensorHorizontalFovRad(focal35: number): number {
  return 2 * Math.atan(SENSOR_WIDTH_EQ_MM / (2 * focal35));
}

export function verticalFovRad(hfovRad: number, aspect: number): number {
  return 2 * Math.atan(Math.tan(hfovRad / 2) / aspect);
}
```

`src/profiles/drones.ts`:
```ts
export interface Lens {
  label: string;
  /** 35mm-equivalent focal length. */
  focal35: number;
}

export interface DroneProfile {
  id: string;
  name: string;
  lenses: Lens[];
  /** [min, max] gimbal tilt in degrees; negative looks down. */
  gimbalPitchRange: readonly [number, number];
  maxAglMeters: number;
}

// 規格取自 DJI 官方網站;新增機型只需在此加一筆資料。
export const DRONE_PROFILES: DroneProfile[] = [
  { id: 'mini4pro', name: 'DJI Mini 4 Pro', lenses: [{ label: '廣角 24mm', focal35: 24 }], gimbalPitchRange: [-90, 60], maxAglMeters: 120 },
  { id: 'mini5pro', name: 'DJI Mini 5 Pro', lenses: [{ label: '廣角 24mm', focal35: 24 }], gimbalPitchRange: [-90, 60], maxAglMeters: 120 },
  {
    id: 'air3',
    name: 'DJI Air 3',
    lenses: [{ label: '廣角 24mm', focal35: 24 }, { label: '中長焦 70mm', focal35: 70 }],
    gimbalPitchRange: [-90, 60],
    maxAglMeters: 120,
  },
  {
    id: 'air3s',
    name: 'DJI Air 3S',
    lenses: [{ label: '廣角 24mm', focal35: 24 }, { label: '中長焦 70mm', focal35: 70 }],
    gimbalPitchRange: [-90, 60],
    maxAglMeters: 120,
  },
  {
    id: 'mavic3pro',
    name: 'DJI Mavic 3 Pro',
    lenses: [
      { label: '哈蘇 24mm', focal35: 24 },
      { label: '中長焦 70mm', focal35: 70 },
      { label: '長焦 166mm', focal35: 166 },
    ],
    gimbalPitchRange: [-90, 35],
    maxAglMeters: 120,
  },
];

export const DEFAULT_PROFILE_ID = 'mini4pro';

export function getProfile(id: string): DroneProfile {
  return DRONE_PROFILES.find((p) => p.id === id) ?? DRONE_PROFILES.find((p) => p.id === DEFAULT_PROFILE_ID)!;
}

export function getLens(profile: DroneProfile, index: number): Lens {
  return profile.lenses[index] ?? profile.lenses[0];
}
```

`src/ui/layout.ts`:
```ts
export interface Rect {
  width: number;
  height: number;
  left: number;
  top: number;
}

/** Space reserved for the top bar and the bottom dock (filmstrip + time panel). */
export const CHROME = { top: 52, bottom: 150 } as const;

/** Largest rect of the given aspect that fits, centered. */
export function fitAspect(availW: number, availH: number, aspect: number): Rect {
  let width = availW;
  let height = availW / aspect;
  if (height > availH) {
    height = availH;
    width = availH * aspect;
  }
  const w = Math.round(width);
  const h = Math.round(height);
  return { width: w, height: h, left: Math.round((availW - w) / 2), top: Math.round((availH - h) / 2) };
}

export function stageRect(windowW: number, windowH: number, aspect: number): Rect {
  const availH = Math.max(windowH - CHROME.top - CHROME.bottom, 100);
  const r = fitAspect(windowW, availH, aspect);
  return { ...r, top: r.top + CHROME.top };
}
```

- [ ] **Step 4: 確認通過**

Run: `npx vitest run` → Expected: 全部通過
Run: `npm run typecheck` → Expected: 無錯誤

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: camera FOV model, drone profiles, stage layout

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: 時區與日照

**Files:**
- Create: `src/engine/time.ts`, `src/engine/sun.ts`, `src/ui/phases.ts`
- Test: `tests/engine/time.test.ts`, `tests/engine/sun.test.ts`, `tests/ui/phases.test.ts`

**Interfaces:**
- Produces:
  - `interface LocalDateTime { date: string /* 'YYYY-MM-DD' */; minutes: number /* 當地午夜起算 */ }`;`timeZoneAt(lat, lon): string`(IANA,失敗回 `'UTC'`);`tzOffsetMinutes(instant: Date, tz): number`;`zonedToUtc(local: LocalDateTime, tz): Date`;`utcToZoned(instant: Date, tz): LocalDateTime`
  - `interface SunPosition { azimuthDeg: number /* 北=0 順時針 */; altitudeDeg: number }`;`type LightPhase = 'night' | 'blue' | 'golden' | 'day'`;`sunPosition(instant, lat, lon): SunPosition`;`lightPhase(altitudeDeg): LightPhase`;`interface PhaseSegment { startMin; endMin; phase: LightPhase }`;`dayPhaseSegments(date, tz, lat, lon, stepMin = 5): PhaseSegment[]`;`interface SunEvents { sunrise: number | null; sunset: number | null }`(當地分鐘);`sunEvents(date, tz, lat, lon): SunEvents`
  - `PHASE_COLORS`、`PHASE_LABELS: Record<LightPhase, string>`;`phaseGradient(segments): string`(CSS);`formatMinutes(m): string`(`'HH:MM'`)

時段定義(以太陽視高度):夜間 < −6°;藍調 −6° ~ −4°;黃金 −4° ~ 6°;白天 ≥ 6°。

- [ ] **Step 1: 寫失敗測試**

`tests/engine/time.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { timeZoneAt, utcToZoned, zonedToUtc } from '../../src/engine/time';

describe('time zones', () => {
  it('looks up the IANA zone of a coordinate', () => {
    expect(timeZoneAt(25.033, 121.5654)).toBe('Asia/Taipei');
    expect(timeZoneAt(40.71, -74.0)).toBe('America/New_York');
    expect(timeZoneAt(200, 0)).toBe('UTC');
  });

  it('converts location-local wall time to UTC', () => {
    expect(zonedToUtc({ date: '2026-06-21', minutes: 720 }, 'Asia/Taipei').toISOString()).toBe('2026-06-21T04:00:00.000Z');
    expect(zonedToUtc({ date: '2026-07-01', minutes: 720 }, 'America/New_York').toISOString()).toBe('2026-07-01T16:00:00.000Z');
    expect(zonedToUtc({ date: '2026-01-15', minutes: 720 }, 'America/New_York').toISOString()).toBe('2026-01-15T17:00:00.000Z');
  });

  it('returns a valid instant inside a DST gap', () => {
    const r = zonedToUtc({ date: '2026-03-08', minutes: 150 }, 'America/New_York');
    expect(['2026-03-08T06:30:00.000Z', '2026-03-08T07:30:00.000Z']).toContain(r.toISOString());
  });

  it('converts UTC back to location-local wall time', () => {
    expect(utcToZoned(new Date('2026-06-21T04:00:00Z'), 'Asia/Taipei')).toEqual({ date: '2026-06-21', minutes: 720 });
    expect(utcToZoned(new Date('2026-06-21T20:30:00Z'), 'Asia/Taipei')).toEqual({ date: '2026-06-22', minutes: 270 });
  });
});
```

`tests/engine/sun.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { dayPhaseSegments, lightPhase, sunEvents, sunPosition } from '../../src/engine/sun';

const TAIPEI = { lat: 25.033, lon: 121.5654, tz: 'Asia/Taipei' };

describe('sun', () => {
  it('matches known sunrise azimuth in Taipei on the solstice', () => {
    const p = sunPosition(new Date('2026-06-20T21:04:37Z'), TAIPEI.lat, TAIPEI.lon);
    expect(p.azimuthDeg).toBeCloseTo(63.5, 0);
    expect(Math.abs(p.altitudeDeg)).toBeLessThan(1);
  });

  it('is nearly overhead at solar noon (~88.4°)', () => {
    expect(sunPosition(new Date('2026-06-21T03:55:30Z'), TAIPEI.lat, TAIPEI.lon).altitudeDeg).toBeCloseTo(88.4, 0);
  });

  it('classifies light phases by altitude', () => {
    expect(lightPhase(-10)).toBe('night');
    expect(lightPhase(-6)).toBe('blue');
    expect(lightPhase(-5)).toBe('blue');
    expect(lightPhase(-4)).toBe('golden');
    expect(lightPhase(5.9)).toBe('golden');
    expect(lightPhase(6)).toBe('day');
  });

  it('splits a local day into contiguous phase segments', () => {
    const segs = dayPhaseSegments('2026-06-21', TAIPEI.tz, TAIPEI.lat, TAIPEI.lon);
    expect(segs[0].startMin).toBe(0);
    expect(segs.at(-1)!.endMin).toBe(1440);
    for (let i = 1; i < segs.length; i++) expect(segs[i].startMin).toBe(segs[i - 1].endMin);
    const at = (m: number) => segs.find((s) => s.startMin <= m && m < s.endMin)!.phase;
    expect(at(0)).toBe('night');
    expect(at(300)).toBe('golden');
    expect(at(720)).toBe('day');
  });

  it('reports local sunrise/sunset minutes, null during polar day', () => {
    const e = sunEvents('2026-06-21', TAIPEI.tz, TAIPEI.lat, TAIPEI.lon);
    expect(Math.abs(e.sunrise! - 305)).toBeLessThan(3);
    expect(e.sunset!).toBeGreaterThan(1110);
    expect(e.sunset!).toBeLessThan(1140);
    expect(sunEvents('2026-06-21', 'Europe/Oslo', 69.65, 18.96).sunrise).toBeNull();
  });
});
```

`tests/ui/phases.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { formatMinutes, phaseGradient } from '../../src/ui/phases';

describe('phases UI helpers', () => {
  it('formats minutes as HH:MM', () => {
    expect(formatMinutes(0)).toBe('00:00');
    expect(formatMinutes(304)).toBe('05:04');
    expect(formatMinutes(1439)).toBe('23:59');
  });

  it('builds a hard-stop CSS gradient', () => {
    expect(
      phaseGradient([
        { startMin: 0, endMin: 300, phase: 'night' },
        { startMin: 300, endMin: 1440, phase: 'day' },
      ]),
    ).toBe('linear-gradient(to right, #1b2238 0.00%, #1b2238 20.83%, #8fd3ff 20.83%, #8fd3ff 100.00%)');
  });
});
```

- [ ] **Step 2: 確認失敗**

Run: `npx vitest run tests/engine/time.test.ts tests/engine/sun.test.ts tests/ui/phases.test.ts`
Expected: FAIL(模組不存在)

- [ ] **Step 3: 實作**

`src/engine/time.ts`:
```ts
import tzLookup from '@photostructure/tz-lookup';

export interface LocalDateTime {
  /** 'YYYY-MM-DD' in the location's time zone. */
  date: string;
  /** Minutes since local midnight. */
  minutes: number;
}

export function timeZoneAt(lat: number, lon: number): string {
  try {
    return tzLookup(lat, lon);
  } catch {
    return 'UTC';
  }
}

// Creating Intl.DateTimeFormat is slow and this runs every frame; cache one per zone.
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let dtf = formatters.get(timeZone);
  if (!dtf) {
    dtf = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, dtf);
  }
  return dtf;
}

function zonedParts(instant: Date, timeZone: string) {
  const p: Record<string, string> = {};
  for (const part of formatterFor(timeZone).formatToParts(instant)) p[part.type] = part.value;
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour),
    minute: Number(p.minute),
    second: Number(p.second),
  };
}

/** Offset of the zone from UTC at that instant, in minutes (Taipei → +480). */
export function tzOffsetMinutes(instant: Date, timeZone: string): number {
  const z = zonedParts(instant, timeZone);
  const asUtc = Date.UTC(z.year, z.month - 1, z.day, z.hour, z.minute, z.second);
  return Math.round((asUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60000);
}

export function zonedToUtc(local: LocalDateTime, timeZone: string): Date {
  const [y, m, d] = local.date.split('-').map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, local.minutes);
  const off1 = tzOffsetMinutes(new Date(guess), timeZone);
  let utc = guess - off1 * 60000;
  const off2 = tzOffsetMinutes(new Date(utc), timeZone);
  if (off2 !== off1) utc = guess - off2 * 60000;
  return new Date(utc);
}

export function utcToZoned(instant: Date, timeZone: string): LocalDateTime {
  const z = zonedParts(instant, timeZone);
  const pad = (n: number) => String(n).padStart(2, '0');
  return { date: `${z.year}-${pad(z.month)}-${pad(z.day)}`, minutes: z.hour * 60 + z.minute };
}
```

`src/engine/sun.ts`:
```ts
import { getPosition, getTimes } from 'suncalc';
import { utcToZoned, zonedToUtc } from './time';

export interface SunPosition {
  /** Degrees clockwise from north. */
  azimuthDeg: number;
  /** Apparent altitude in degrees; negative is below the horizon. */
  altitudeDeg: number;
}

export type LightPhase = 'night' | 'blue' | 'golden' | 'day';

export interface PhaseSegment {
  startMin: number;
  endMin: number;
  phase: LightPhase;
}

export interface SunEvents {
  /** Local minutes since midnight, or null when the event doesn't happen. */
  sunrise: number | null;
  sunset: number | null;
}

// suncalc v2 already returns degrees with north-based azimuth.
export function sunPosition(instant: Date, lat: number, lon: number): SunPosition {
  const p = getPosition(instant, lat, lon);
  return { azimuthDeg: p.azimuth, altitudeDeg: p.altitude };
}

export function lightPhase(altitudeDeg: number): LightPhase {
  if (altitudeDeg < -6) return 'night';
  if (altitudeDeg < -4) return 'blue';
  if (altitudeDeg < 6) return 'golden';
  return 'day';
}

export function dayPhaseSegments(date: string, timeZone: string, lat: number, lon: number, stepMin = 5): PhaseSegment[] {
  const segments: PhaseSegment[] = [];
  for (let m = 0; m < 1440; m += stepMin) {
    const instant = zonedToUtc({ date, minutes: m + stepMin / 2 }, timeZone);
    const phase = lightPhase(sunPosition(instant, lat, lon).altitudeDeg);
    const last = segments.at(-1);
    if (last && last.phase === phase) last.endMin = m + stepMin;
    else segments.push({ startMin: m, endMin: m + stepMin, phase });
  }
  return segments;
}

export function sunEvents(date: string, timeZone: string, lat: number, lon: number): SunEvents {
  const t = getTimes(zonedToUtc({ date, minutes: 720 }, timeZone), lat, lon);
  const toLocal = (d: Date | null) => (d ? utcToZoned(d, timeZone).minutes : null);
  return { sunrise: toLocal(t.sunrise), sunset: toLocal(t.sunset) };
}
```

`src/ui/phases.ts`:
```ts
import type { LightPhase, PhaseSegment } from '../engine/sun';

export const PHASE_COLORS: Record<LightPhase, string> = {
  night: '#1b2238',
  blue: '#2f5fb3',
  golden: '#f0a73a',
  day: '#8fd3ff',
};

export const PHASE_LABELS: Record<LightPhase, string> = {
  night: '夜間',
  blue: '藍調時刻',
  golden: '黃金時刻',
  day: '白天',
};

const pct = (minutes: number) => `${((minutes / 1440) * 100).toFixed(2)}%`;

export function phaseGradient(segments: readonly PhaseSegment[]): string {
  const stops = segments.flatMap((s) => {
    const c = PHASE_COLORS[s.phase];
    return [`${c} ${pct(s.startMin)}`, `${c} ${pct(s.endMin)}`];
  });
  return `linear-gradient(to right, ${stops.join(', ')})`;
}

export function formatMinutes(minutes: number): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}
```

- [ ] **Step 4: 確認通過**

Run: `npx vitest run` → Expected: 全部通過
Run: `npm run typecheck` → Expected: 無錯誤

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: location time zones, sun position and light phases

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: 飛行物理與操控輸入對應

**Files:**
- Create: `src/engine/drone.ts`, `src/modes/explore/input.ts`
- Test: `tests/engine/drone.test.ts`, `tests/modes/explore/input.test.ts`

**Interfaces:**
- Consumes: `offsetLonLat`, `normalizeDeg360`(Task 1)
- Produces:
  - `type SpeedMode = 'cine' | 'normal' | 'sport'`;`SPEED_LIMITS`;`SPEED_MODE_LABELS: Record<SpeedMode, string>`;`MAX_STEP_SECONDS = 0.1`
  - `interface DroneState { lon; lat; height; heading; gimbalPitch; vForward; vRight; vUp; yawRate }`
  - `interface ControlInput { forward; right; up; yaw; gimbal }`(各 −1..1);`NO_INPUT`
  - `initialDrone(lon, lat, height, heading = 0, gimbalPitch = -15): DroneState`
  - `stepDrone(s, input, dtSeconds, mode, gimbalRange: readonly [number, number]): DroneState`
  - `adjustGimbal(s, deltaDeg, gimbalRange): DroneState`;`clampToGround(height, groundHeight: number | undefined, minClearance = 0.5): number`;`nextSpeedMode(m): SpeedMode`
  - `keysToInput(pressed: ReadonlySet<string>): ControlInput`;`gamepadToInput(axes: readonly number[], buttons: readonly { pressed: boolean }[], deadzone = 0.12): ControlInput`;`combineInputs(a, b): ControlInput`;`interface TypingTargetLike { tagName?: string; isContentEditable?: boolean }`;`isTypingTarget(t: TypingTargetLike | null): boolean`

鍵位與手把採同一套 DJI 美國手(Mode 2)配置:**WASD = 左搖桿**(W/S 升降、A/D 左右轉),**方向鍵 = 右搖桿**(↑/↓ 前後、←/→ 左右平移),Q/E(與滾輪)= 雲台上仰/下壓。手把標準對應:左搖桿 X = 轉向、左搖桿 Y = 升降、右搖桿 X = 平移、右搖桿 Y = 前後;RB = 雲台上、LB = 雲台下。

- [ ] **Step 1: 寫失敗測試**

`tests/engine/drone.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import {
  adjustGimbal,
  clampToGround,
  initialDrone,
  nextSpeedMode,
  NO_INPUT,
  stepDrone,
  type ControlInput,
  type DroneState,
  type SpeedMode,
} from '../../src/engine/drone';
import { horizontalDistance } from '../../src/engine/geo';

const RANGE = [-90, 60] as const;
const start = () => initialDrone(121.5645, 25.0339, 100);

function run(s: DroneState, input: Partial<ControlInput>, seconds: number, mode: SpeedMode = 'normal'): DroneState {
  const full = { ...NO_INPUT, ...input };
  for (let t = 0; t < seconds; t += 0.1) s = stepDrone(s, full, 0.1, mode, RANGE);
  return s;
}

describe('drone physics', () => {
  it('stays put with no input', () => {
    const s = run(start(), {}, 5);
    expect(s.lat).toBeCloseTo(25.0339, 9);
    expect(s.lon).toBeCloseTo(121.5645, 9);
    expect(s.height).toBe(100);
  });

  it('flies north when heading 0 and pushing forward', () => {
    const s0 = start();
    const s = run(s0, { forward: 1 }, 10);
    const d = horizontalDistance(s0, s);
    expect(d).toBeGreaterThan(90);
    expect(d).toBeLessThan(100);
    expect(s.lat).toBeGreaterThan(s0.lat);
    expect(s.lon).toBeCloseTo(s0.lon, 9);
  });

  it('flies east when heading 90 and pushing forward, or heading 0 and pushing right', () => {
    const facingEast = run(initialDrone(121.5645, 25.0339, 100, 90), { forward: 1 }, 5);
    expect(facingEast.lon).toBeGreaterThan(121.5645);
    expect(facingEast.lat).toBeCloseTo(25.0339, 9);
    const strafe = run(start(), { right: 1 }, 5);
    expect(strafe.lon).toBeGreaterThan(121.5645);
    expect(strafe.lat).toBeCloseTo(25.0339, 9);
  });

  it('caps diagonal speed at the horizontal limit', () => {
    const s = run(start(), { forward: 1, right: 1 }, 10);
    expect(Math.hypot(s.vForward, s.vRight)).toBeLessThanOrEqual(10 + 1e-9);
  });

  it('climbs faster than it descends', () => {
    expect(run(start(), { up: 1 }, 5).height - 100).toBeGreaterThan(20);
    const down = 100 - run(start(), { up: -1 }, 5).height;
    expect(down).toBeGreaterThan(15);
    expect(down).toBeLessThan(20);
  });

  it('clamps gimbal to the profile range', () => {
    expect(run(start(), { gimbal: -1 }, 5).gimbalPitch).toBe(-90);
    expect(run(start(), { gimbal: 1 }, 5).gimbalPitch).toBe(60);
    expect(adjustGimbal(start(), -200, RANGE).gimbalPitch).toBe(-90);
  });

  it('keeps heading in [0, 360) while yawing', () => {
    const s = run(initialDrone(121.5645, 25.0339, 100, 350), { yaw: 1 }, 3);
    expect(s.heading).toBeGreaterThanOrEqual(0);
    expect(s.heading).toBeLessThan(360);
    expect(s.heading).not.toBe(350);
  });

  it('truncates huge frame gaps (background tab) instead of teleporting', () => {
    const s0 = start();
    const s = stepDrone(s0, { ...NO_INPUT, forward: 1 }, 5, 'sport', RANGE);
    expect(horizontalDistance(s0, s)).toBeLessThan(1);
  });

  it('clamps to ground only when ground height is known', () => {
    expect(clampToGround(10, 12)).toBe(12.5);
    expect(clampToGround(20, 12)).toBe(20);
    expect(clampToGround(10, undefined)).toBe(10);
  });

  it('cycles speed modes', () => {
    expect(nextSpeedMode('cine')).toBe('normal');
    expect(nextSpeedMode('normal')).toBe('sport');
    expect(nextSpeedMode('sport')).toBe('cine');
  });
});
```

`tests/modes/explore/input.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { combineInputs, gamepadToInput, isTypingTarget, keysToInput } from '../../../src/modes/explore/input';

describe('control input', () => {
  it('maps keys to axes', () => {
    // WASD = left stick (throttle/yaw), arrows = right stick (pitch/roll), like DJI Mode 2.
    expect(keysToInput(new Set(['KeyW', 'KeyD']))).toEqual({ forward: 0, right: 0, up: 1, yaw: 1, gimbal: 0 });
    expect(keysToInput(new Set(['KeyS'])).up).toBe(-1);
    expect(keysToInput(new Set(['KeyA'])).yaw).toBe(-1);
    expect(keysToInput(new Set(['ArrowUp', 'ArrowRight']))).toEqual({ forward: 1, right: 1, up: 0, yaw: 0, gimbal: 0 });
    expect(keysToInput(new Set(['ArrowUp', 'ArrowDown'])).forward).toBe(0);
    expect(keysToInput(new Set(['ArrowLeft'])).right).toBe(-1);
    expect(keysToInput(new Set(['KeyQ'])).gimbal).toBe(1);
    expect(keysToInput(new Set(['KeyE'])).gimbal).toBe(-1);
  });

  it('maps a standard gamepad in Mode 2 with a deadzone', () => {
    const axes = [0, -1, 0, -0.05];
    const r = gamepadToInput(axes, []);
    expect(r.up).toBe(1);
    expect(r.forward).toBe(0);
    expect(gamepadToInput([0, 0, 0, -0.56], []).forward).toBeCloseTo(0.5, 6);
    const buttons = Array.from({ length: 6 }, (_, i) => ({ pressed: i === 5 }));
    expect(gamepadToInput([0, 0, 0, 0], buttons).gimbal).toBe(1);
  });

  it('combines sources and clamps to [-1, 1]', () => {
    const a = { forward: 1, right: 0, up: 0, yaw: -1, gimbal: 0 };
    const b = { forward: 0.5, right: 0.3, up: 0, yaw: -0.5, gimbal: 0 };
    expect(combineInputs(a, b)).toEqual({ forward: 1, right: 0.3, up: 0, yaw: -1, gimbal: 0 });
  });

  it('detects typing targets so keys do not fly the drone', () => {
    expect(isTypingTarget({ tagName: 'INPUT' })).toBe(true);
    expect(isTypingTarget({ tagName: 'TEXTAREA' })).toBe(true);
    expect(isTypingTarget({ tagName: 'SELECT' })).toBe(true);
    expect(isTypingTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true);
    expect(isTypingTarget({ tagName: 'DIV' })).toBe(false);
    expect(isTypingTarget({ tagName: 'BUTTON' })).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});
```

- [ ] **Step 2: 確認失敗**

Run: `npx vitest run tests/engine/drone.test.ts tests/modes`
Expected: FAIL(模組不存在)

- [ ] **Step 3: 實作**

`src/engine/drone.ts`:
```ts
import { normalizeDeg360, offsetLonLat } from './geo';

export type SpeedMode = 'cine' | 'normal' | 'sport';

export interface SpeedLimits {
  horizontal: number;
  up: number;
  down: number;
  yawDegPerSec: number;
}

/** Rough DJI-like limits (m/s, deg/s). */
export const SPEED_LIMITS: Record<SpeedMode, SpeedLimits> = {
  cine: { horizontal: 3, up: 2, down: 1.5, yawDegPerSec: 30 },
  normal: { horizontal: 10, up: 5, down: 4, yawDegPerSec: 60 },
  sport: { horizontal: 16, up: 6, down: 5, yawDegPerSec: 90 },
};

export const SPEED_MODE_LABELS: Record<SpeedMode, string> = { cine: 'C 平穩', normal: 'N 一般', sport: 'S 運動' };

const SPEED_ORDER: SpeedMode[] = ['cine', 'normal', 'sport'];

/** Longest simulated step; bigger frame gaps (e.g. a background tab) are truncated. */
export const MAX_STEP_SECONDS = 0.1;
const RESPONSE_TAU_SECONDS = 0.35;
const GIMBAL_DEG_PER_SEC = 45;

export interface DroneState {
  lon: number;
  lat: number;
  /** WGS84 ellipsoidal height, meters. */
  height: number;
  /** Degrees clockwise from north, [0, 360). */
  heading: number;
  /** Degrees; negative looks down. */
  gimbalPitch: number;
  vForward: number;
  vRight: number;
  vUp: number;
  yawRate: number;
}

/** Each axis in [-1, 1]. */
export interface ControlInput {
  forward: number;
  right: number;
  up: number;
  yaw: number;
  gimbal: number;
}

export const NO_INPUT: ControlInput = { forward: 0, right: 0, up: 0, yaw: 0, gimbal: 0 };

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const approach = (current: number, target: number, k: number) => current + (target - current) * k;

export function initialDrone(lon: number, lat: number, height: number, heading = 0, gimbalPitch = -15): DroneState {
  return { lon, lat, height, heading: normalizeDeg360(heading), gimbalPitch, vForward: 0, vRight: 0, vUp: 0, yawRate: 0 };
}

export function stepDrone(
  s: DroneState,
  input: ControlInput,
  dtSeconds: number,
  mode: SpeedMode,
  gimbalRange: readonly [number, number],
): DroneState {
  const dt = clamp(dtSeconds, 0, MAX_STEP_SECONDS);
  const lim = SPEED_LIMITS[mode];
  const k = 1 - Math.exp(-dt / RESPONSE_TAU_SECONDS);

  let vForward = approach(s.vForward, input.forward * lim.horizontal, k);
  let vRight = approach(s.vRight, input.right * lim.horizontal, k);
  const horizontal = Math.hypot(vForward, vRight);
  if (horizontal > lim.horizontal) {
    vForward *= lim.horizontal / horizontal;
    vRight *= lim.horizontal / horizontal;
  }
  const vUp = approach(s.vUp, input.up >= 0 ? input.up * lim.up : input.up * lim.down, k);
  const yawRate = approach(s.yawRate, input.yaw * lim.yawDegPerSec, k);

  const heading = normalizeDeg360(s.heading + yawRate * dt);
  const h = (heading * Math.PI) / 180;
  const east = (vForward * Math.sin(h) + vRight * Math.cos(h)) * dt;
  const north = (vForward * Math.cos(h) - vRight * Math.sin(h)) * dt;
  const pos = offsetLonLat(s.lon, s.lat, east, north);

  return {
    ...pos,
    height: s.height + vUp * dt,
    heading,
    gimbalPitch: clamp(s.gimbalPitch + input.gimbal * GIMBAL_DEG_PER_SEC * dt, gimbalRange[0], gimbalRange[1]),
    vForward,
    vRight,
    vUp,
    yawRate,
  };
}

export function adjustGimbal(s: DroneState, deltaDeg: number, gimbalRange: readonly [number, number]): DroneState {
  return { ...s, gimbalPitch: clamp(s.gimbalPitch + deltaDeg, gimbalRange[0], gimbalRange[1]) };
}

/** Keeps the drone above known ground; unknown ground (tiles not loaded) leaves height untouched. */
export function clampToGround(height: number, groundHeight: number | undefined, minClearance = 0.5): number {
  if (groundHeight === undefined) return height;
  return Math.max(height, groundHeight + minClearance);
}

export function nextSpeedMode(mode: SpeedMode): SpeedMode {
  return SPEED_ORDER[(SPEED_ORDER.indexOf(mode) + 1) % SPEED_ORDER.length];
}
```

`src/modes/explore/input.ts`:
```ts
import type { ControlInput } from '../../engine/drone';

const axis = (pressed: ReadonlySet<string>, positive: string[], negative: string[]) =>
  (positive.some((c) => pressed.has(c)) ? 1 : 0) - (negative.some((c) => pressed.has(c)) ? 1 : 0);

export function keysToInput(pressed: ReadonlySet<string>): ControlInput {
  return {
    // Left stick
    up: axis(pressed, ['KeyW'], ['KeyS']),
    yaw: axis(pressed, ['KeyD'], ['KeyA']),
    // Right stick
    forward: axis(pressed, ['ArrowUp'], ['ArrowDown']),
    right: axis(pressed, ['ArrowRight'], ['ArrowLeft']),
    // Gimbal dial
    gimbal: axis(pressed, ['KeyQ'], ['KeyE']),
  };
}

function applyDeadzone(v: number, deadzone: number): number {
  const a = Math.abs(v);
  if (a < deadzone) return 0;
  return (Math.sign(v) * (a - deadzone)) / (1 - deadzone);
}

/** Standard-mapping gamepad, DJI "Mode 2": left stick = yaw/throttle, right stick = roll/pitch. */
export function gamepadToInput(
  axes: readonly number[],
  buttons: readonly { pressed: boolean }[],
  deadzone = 0.12,
): ControlInput {
  const a = (i: number) => applyDeadzone(axes[i] ?? 0, deadzone);
  const b = (i: number) => (buttons[i]?.pressed ? 1 : 0);
  // Stick Y axes point down; avoid producing -0 for a centered stick.
  const inv = (v: number) => (v === 0 ? 0 : -v);
  return {
    yaw: a(0),
    up: inv(a(1)),
    right: a(2),
    forward: inv(a(3)),
    gimbal: b(5) - b(4),
  };
}

const clampUnit = (v: number) => Math.max(-1, Math.min(1, v));

export function combineInputs(a: ControlInput, b: ControlInput): ControlInput {
  return {
    forward: clampUnit(a.forward + b.forward),
    right: clampUnit(a.right + b.right),
    up: clampUnit(a.up + b.up),
    yaw: clampUnit(a.yaw + b.yaw),
    gimbal: clampUnit(a.gimbal + b.gimbal),
  };
}

export interface TypingTargetLike {
  tagName?: string;
  isContentEditable?: boolean;
}

const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

export function isTypingTarget(target: TypingTargetLike | null): boolean {
  if (!target) return false;
  return target.isContentEditable === true || TYPING_TAGS.has(target.tagName ?? '');
}
```

- [ ] **Step 4: 確認通過**

Run: `npx vitest run` → Expected: 全部通過
Run: `npm run typecheck` → Expected: 無錯誤

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: drone flight physics and keyboard/gamepad mapping

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: 專案資料模型、URL 狀態、本機儲存

**Files:**
- Create: `src/state/project.ts`, `src/state/urlState.ts`, `src/storage/ProjectStore.ts`, `src/storage/LocalProjectStore.ts`, `tests/helpers/memoryStorage.ts`
- Test: `tests/state/project.test.ts`, `tests/state/urlState.test.ts`, `tests/storage/LocalProjectStore.test.ts`

**Interfaces:**
- Consumes: `OutputAspect`(Task 2)、`DEFAULT_PROFILE_ID`(Task 2)
- Produces:
  - `SCHEMA_VERSION = 1`;`type ShotAction = 'photo' | 'videoStart' | 'videoStop' | 'none'`
  - `interface ViewState { lat; lon; height; heading; pitch; time: string /* ISO UTC */; profileId: string; lensIndex: number; aspect: OutputAspect }`
  - `interface Shot extends ViewState { id: string; altAgl: number | null; action: ShotAction; holdSec: number; thumbnail?: string }`
  - `interface Project { id; schemaVersion: number; name; ownerId: string | null; createdAt; updatedAt; droneProfileId; dateTime; lastView: ViewState | null; shots: Shot[] }`
  - `createProject(now = new Date(), id = crypto.randomUUID()): Project`;`newShot(view: ViewState, altAgl: number | null, thumbnail?: string): Shot`;`parseViewState(raw: unknown): ViewState | null`;`parseProject(raw: unknown): Project | null`
  - `encodeViewHash(v: ViewState): string`(以 `#` 開頭);`decodeViewHash(hash: string): ViewState | null`
  - `interface ProjectSummary { id; name; updatedAt; shotCount }`;`interface ProjectStore { list(): Promise<ProjectSummary[]>; get(id): Promise<Project | null>; save(p: Project): Promise<void>; delete(id): Promise<void> }`;`class StorageFullError extends Error`
  - `type KeyValueStorage = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>`;`class LocalProjectStore implements ProjectStore { constructor(storage: KeyValueStorage) }`

- [ ] **Step 1: 測試用 MemoryStorage**

`tests/helpers/memoryStorage.ts`:
```ts
import type { KeyValueStorage } from '../../src/storage/LocalProjectStore';

/** In-memory Storage with an optional character quota to simulate a full localStorage. */
export class MemoryStorage implements KeyValueStorage {
  private readonly map = new Map<string, string>();

  constructor(private readonly quotaChars = Infinity) {}

  get length(): number {
    return this.map.size;
  }

  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    let used = 0;
    for (const [k, v] of this.map) if (k !== key) used += k.length + v.length;
    if (used + key.length + value.length > this.quotaChars) throw new DOMException('quota', 'QuotaExceededError');
    this.map.set(key, value);
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }
}
```

- [ ] **Step 2: 寫失敗測試**

`tests/state/project.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { createProject, newShot, parseProject, parseViewState, type ViewState } from '../../src/state/project';

const view: ViewState = {
  lat: 25.0339,
  lon: 121.5645,
  height: 150.5,
  heading: 90,
  pitch: -20,
  time: '2026-06-21T10:00:00.000Z',
  profileId: 'air3',
  lensIndex: 1,
  aspect: '16:9',
};

describe('project model', () => {
  it('creates a valid project that survives JSON round-trip', () => {
    const p = createProject(new Date('2026-09-30T00:00:00Z'), 'p1');
    expect(p).toMatchObject({ id: 'p1', schemaVersion: 1, ownerId: null, shots: [], lastView: null, droneProfileId: 'mini4pro' });
    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it('creates photo shots with defaults', () => {
    const s = newShot(view, 42, 'data:image/jpeg;base64,xx');
    expect(s).toMatchObject({ ...view, altAgl: 42, action: 'photo', holdSec: 2, thumbnail: 'data:image/jpeg;base64,xx' });
    expect(s.id).toMatch(/[0-9a-f-]{36}/);
    expect('thumbnail' in newShot(view, null)).toBe(false);
  });

  it('rejects unknown schema versions and garbage', () => {
    const p = { ...createProject(new Date(), 'p1'), schemaVersion: 2 };
    expect(parseProject(p)).toBeNull();
    expect(parseProject('nope')).toBeNull();
    expect(parseProject(null)).toBeNull();
  });

  it('drops invalid shots but keeps valid ones', () => {
    const p = createProject(new Date(), 'p1');
    const good = newShot(view, null);
    const parsed = parseProject({ ...p, shots: [good, { ...good, lat: 999 }, { foo: 1 }] });
    expect(parsed!.shots).toEqual([good]);
  });

  it('validates view states', () => {
    expect(parseViewState(view)).toEqual(view);
    expect(parseViewState({ ...view, lat: 91 })).toBeNull();
    expect(parseViewState({ ...view, aspect: '1:1' })).toBeNull();
    expect(parseViewState({ ...view, time: 'not a date' })).toBeNull();
    expect(parseViewState({ ...view, lensIndex: -1 })).toBeNull();
  });
});
```

`tests/state/urlState.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import type { ViewState } from '../../src/state/project';
import { decodeViewHash, encodeViewHash } from '../../src/state/urlState';

const view: ViewState = {
  lat: 25.033912,
  lon: 121.564512,
  height: 150.5,
  heading: 90,
  pitch: -20.5,
  time: '2026-06-21T10:00:00.000Z',
  profileId: 'air3',
  lensIndex: 1,
  aspect: '4:3',
};

describe('url state', () => {
  it('round-trips a view through the hash', () => {
    const hash = encodeViewHash(view);
    expect(hash.startsWith('#')).toBe(true);
    expect(decodeViewHash(hash)).toEqual(view);
  });

  it('ignores empty or malformed hashes', () => {
    expect(decodeViewHash('')).toBeNull();
    expect(decodeViewHash('#hello')).toBeNull();
    expect(decodeViewHash('#v=1,2,3&t=2026-06-21T10:00:00Z&p=air3.0&a=16:9')).toBeNull();
    expect(decodeViewHash('#v=95,2,3,4,5&t=2026-06-21T10:00:00Z&p=air3.0&a=16:9')).toBeNull();
    expect(decodeViewHash('#v=25,121,3,4,5&t=bad&p=air3.0&a=16:9')).toBeNull();
  });
});
```

`tests/storage/LocalProjectStore.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { createProject } from '../../src/state/project';
import { LocalProjectStore } from '../../src/storage/LocalProjectStore';
import { StorageFullError } from '../../src/storage/ProjectStore';
import { MemoryStorage } from '../helpers/memoryStorage';

describe('LocalProjectStore', () => {
  it('saves, gets and deletes projects', async () => {
    const store = new LocalProjectStore(new MemoryStorage());
    const p = createProject(new Date('2026-09-30T00:00:00Z'), 'p1');
    await store.save(p);
    expect(await store.get('p1')).toEqual(p);
    await store.delete('p1');
    expect(await store.get('p1')).toBeNull();
  });

  it('lists summaries newest first and skips foreign or corrupt entries', async () => {
    const mem = new MemoryStorage();
    const store = new LocalProjectStore(mem);
    await store.save({ ...createProject(new Date(), 'old'), updatedAt: '2026-01-01T00:00:00.000Z' });
    await store.save({ ...createProject(new Date(), 'new'), updatedAt: '2026-06-01T00:00:00.000Z' });
    mem.setItem('dp:project:broken', '{not json');
    mem.setItem('someone-else', 'x');
    const list = await store.list();
    expect(list.map((s) => s.id)).toEqual(['new', 'old']);
    expect(list[0]).toEqual({ id: 'new', name: '未命名專案', updatedAt: '2026-06-01T00:00:00.000Z', shotCount: 0 });
    expect(await store.get('broken')).toBeNull();
  });

  it('returns null for unsupported schema versions instead of crashing', async () => {
    const mem = new MemoryStorage();
    mem.setItem('dp:project:future', JSON.stringify({ ...createProject(new Date(), 'future'), schemaVersion: 99 }));
    expect(await new LocalProjectStore(mem).get('future')).toBeNull();
  });

  it('throws StorageFullError when the quota is exceeded', async () => {
    const store = new LocalProjectStore(new MemoryStorage(50));
    await expect(store.save(createProject(new Date(), 'p1'))).rejects.toBeInstanceOf(StorageFullError);
  });
});
```

- [ ] **Step 3: 確認失敗**

Run: `npx vitest run tests/state tests/storage`
Expected: FAIL(模組不存在)

- [ ] **Step 4: 實作**

`src/state/project.ts`:
```ts
import type { OutputAspect } from '../engine/camera';
import { DEFAULT_PROFILE_ID } from '../profiles/drones';

export const SCHEMA_VERSION = 1;

export type ShotAction = 'photo' | 'videoStart' | 'videoStop' | 'none';
export const SHOT_ACTIONS: readonly ShotAction[] = ['photo', 'videoStart', 'videoStop', 'none'];

/** Everything needed to reproduce one camera view. */
export interface ViewState {
  lat: number;
  lon: number;
  /** WGS84 ellipsoidal height, meters. */
  height: number;
  heading: number;
  /** Gimbal pitch in degrees; negative looks down. */
  pitch: number;
  /** ISO 8601 UTC instant. */
  time: string;
  profileId: string;
  lensIndex: number;
  aspect: OutputAspect;
}

export interface Shot extends ViewState {
  id: string;
  /** Height above ground when captured; null if ground was unknown. */
  altAgl: number | null;
  action: ShotAction;
  holdSec: number;
  /** Small JPEG data URL; kept local only (see spec: Google tiles ToS). */
  thumbnail?: string;
}

export interface Project {
  id: string;
  schemaVersion: number;
  name: string;
  /** Reserved for cloud accounts; always null for now. */
  ownerId: string | null;
  createdAt: string;
  updatedAt: string;
  droneProfileId: string;
  dateTime: string;
  lastView: ViewState | null;
  shots: Shot[];
}

export function createProject(now = new Date(), id: string = crypto.randomUUID()): Project {
  const iso = now.toISOString();
  return {
    id,
    schemaVersion: SCHEMA_VERSION,
    name: '未命名專案',
    ownerId: null,
    createdAt: iso,
    updatedAt: iso,
    droneProfileId: DEFAULT_PROFILE_ID,
    dateTime: iso,
    lastView: null,
    shots: [],
  };
}

export function newShot(view: ViewState, altAgl: number | null, thumbnail?: string): Shot {
  return { ...view, id: crypto.randomUUID(), altAgl, action: 'photo', holdSec: 2, ...(thumbnail ? { thumbnail } : {}) };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isIsoDate = (v: unknown): v is string => isStr(v) && !Number.isNaN(Date.parse(v));

export function parseViewState(raw: unknown): ViewState | null {
  if (!isObj(raw)) return null;
  const { lat, lon, height, heading, pitch, time, profileId, lensIndex, aspect } = raw;
  if (!isNum(lat) || lat < -90 || lat > 90) return null;
  if (!isNum(lon) || lon < -180 || lon > 180) return null;
  if (!isNum(height) || !isNum(heading) || !isNum(pitch)) return null;
  if (!isIsoDate(time) || !isStr(profileId)) return null;
  if (!isNum(lensIndex) || !Number.isInteger(lensIndex) || lensIndex < 0) return null;
  if (aspect !== '16:9' && aspect !== '4:3') return null;
  return { lat, lon, height, heading, pitch, time, profileId, lensIndex, aspect };
}

function parseShot(raw: unknown): Shot | null {
  const view = parseViewState(raw);
  if (!view || !isObj(raw)) return null;
  const { id, altAgl, action, holdSec, thumbnail } = raw;
  const agl = altAgl === null ? null : isNum(altAgl) ? altAgl : undefined;
  if (!isStr(id) || agl === undefined) return null;
  if (!SHOT_ACTIONS.includes(action as ShotAction)) return null;
  if (!isNum(holdSec) || holdSec < 0) return null;
  if (thumbnail !== undefined && !isStr(thumbnail)) return null;
  return { ...view, id, altAgl: agl, action: action as ShotAction, holdSec, ...(isStr(thumbnail) ? { thumbnail } : {}) };
}

export function parseProject(raw: unknown): Project | null {
  if (!isObj(raw) || raw.schemaVersion !== SCHEMA_VERSION) return null;
  const { id, name, ownerId, createdAt, updatedAt, droneProfileId, dateTime, lastView, shots } = raw;
  const owner = ownerId === null ? null : isStr(ownerId) ? ownerId : undefined;
  if (!isStr(id) || !isStr(name) || !isStr(droneProfileId) || owner === undefined) return null;
  if (!isIsoDate(createdAt) || !isIsoDate(updatedAt) || !isIsoDate(dateTime)) return null;
  if (!Array.isArray(shots)) return null;
  return {
    id,
    schemaVersion: SCHEMA_VERSION,
    name,
    ownerId: owner,
    createdAt,
    updatedAt,
    droneProfileId,
    dateTime,
    lastView: lastView == null ? null : parseViewState(lastView),
    shots: shots.map(parseShot).filter((s): s is Shot => s !== null),
  };
}
```

`src/state/urlState.ts`:
```ts
import { parseViewState, type ViewState } from './project';

export function encodeViewHash(v: ViewState): string {
  const p = new URLSearchParams();
  p.set('v', [v.lat.toFixed(6), v.lon.toFixed(6), v.height.toFixed(1), v.heading.toFixed(1), v.pitch.toFixed(1)].join(','));
  p.set('t', v.time);
  p.set('p', `${v.profileId}.${v.lensIndex}`);
  p.set('a', v.aspect);
  return `#${p.toString()}`;
}

export function decodeViewHash(hash: string): ViewState | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const v = p.get('v')?.split(',').map(Number);
  const profile = p.get('p')?.split('.');
  if (!v || v.length !== 5 || !profile || profile.length !== 2) return null;
  const [lat, lon, height, heading, pitch] = v;
  return parseViewState({
    lat,
    lon,
    height,
    heading,
    pitch,
    time: p.get('t'),
    profileId: profile[0],
    lensIndex: Number(profile[1]),
    aspect: p.get('a'),
  });
}
```

`src/storage/ProjectStore.ts`:
```ts
import type { Project } from '../state/project';

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: string;
  shotCount: number;
}

/** Persistence boundary; a CloudProjectStore can implement this later without touching UI or engine. */
export interface ProjectStore {
  list(): Promise<ProjectSummary[]>;
  get(id: string): Promise<Project | null>;
  save(project: Project): Promise<void>;
  delete(id: string): Promise<void>;
}

export class StorageFullError extends Error {
  constructor() {
    super('本機儲存空間已滿');
    this.name = 'StorageFullError';
  }
}
```

`src/storage/LocalProjectStore.ts`:
```ts
import { parseProject, type Project } from '../state/project';
import { StorageFullError, type ProjectStore, type ProjectSummary } from './ProjectStore';

export type KeyValueStorage = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>;

const PREFIX = 'dp:project:';

function isQuotaError(e: unknown): boolean {
  return e instanceof Error && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED');
}

export class LocalProjectStore implements ProjectStore {
  constructor(private readonly storage: KeyValueStorage) {}

  async list(): Promise<ProjectSummary[]> {
    const out: ProjectSummary[] = [];
    for (let i = 0; i < this.storage.length; i++) {
      const key = this.storage.key(i);
      if (!key?.startsWith(PREFIX)) continue;
      const p = this.read(key);
      if (p) out.push({ id: p.id, name: p.name, updatedAt: p.updatedAt, shotCount: p.shots.length });
    }
    return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async get(id: string): Promise<Project | null> {
    return this.read(PREFIX + id);
  }

  async save(project: Project): Promise<void> {
    try {
      this.storage.setItem(PREFIX + project.id, JSON.stringify(project));
    } catch (e) {
      if (isQuotaError(e)) throw new StorageFullError();
      throw e;
    }
  }

  async delete(id: string): Promise<void> {
    this.storage.removeItem(PREFIX + id);
  }

  private read(key: string): Project | null {
    const raw = this.storage.getItem(key);
    if (raw === null) return null;
    try {
      return parseProject(JSON.parse(raw));
    } catch {
      return null;
    }
  }
}
```

- [ ] **Step 5: 確認通過**

Run: `npx vitest run` → Expected: 全部通過
Run: `npm run typecheck` → Expected: 無錯誤

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: project model, URL view state and ProjectStore with local implementation

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: 狀態容器、自動存檔、啟動載入

**Files:**
- Create: `src/util/debounce.ts`, `src/state/appStore.ts`, `src/state/bootstrap.ts`
- Test: `tests/util/debounce.test.ts`, `tests/state/appStore.test.ts`, `tests/state/bootstrap.test.ts`

**Interfaces:**
- Consumes: `Project`, `Shot`, `ViewState`, `createProject`(Task 5);`ProjectStore`, `StorageFullError`(Task 5)
- Produces:
  - `interface Debounced<A extends unknown[]> { (...args: A): void; flush(): void; cancel(): void }`;`debounce(fn, waitMs): Debounced<A>`
  - `class AppStore { constructor(initial: Project, persist: ProjectStore, onSaveError: (e: unknown) => void, saveDelayMs = 500); get(): Project; subscribe(l: (p: Project) => void): () => void; addShot(s: Shot); removeShot(id: string); setDateTime(instant: Date); setDroneProfile(id: string); setLastView(v: ViewState); flush(): Promise<void> }`
  - `describeSaveError(e: unknown): string`
  - `loadOrCreateProject(store: ProjectStore): Promise<Project>`

- [ ] **Step 1: 寫失敗測試**

`tests/util/debounce.test.ts`:
```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { debounce } from '../../src/util/debounce';

describe('debounce', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('calls once with the latest args after the wait', () => {
    const fn = vi.fn();
    const d = debounce(fn, 100);
    d(1);
    d(2);
    vi.advanceTimersByTime(99);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledExactlyOnceWith(2);
  });

  it('flush runs pending immediately; cancel drops it', () => {
    const fn = vi.fn();
    const d = debounce(fn, 100);
    d(1);
    d.flush();
    expect(fn).toHaveBeenCalledExactlyOnceWith(1);
    d(2);
    d.cancel();
    vi.advanceTimersByTime(200);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
```

`tests/state/appStore.test.ts`:
```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppStore, describeSaveError } from '../../src/state/appStore';
import { createProject, newShot, type Project, type ViewState } from '../../src/state/project';
import { StorageFullError, type ProjectStore } from '../../src/storage/ProjectStore';

const view: ViewState = {
  lat: 25,
  lon: 121,
  height: 100,
  heading: 0,
  pitch: -10,
  time: '2026-06-21T10:00:00.000Z',
  profileId: 'mini4pro',
  lensIndex: 0,
  aspect: '16:9',
};

function fakePersist() {
  return {
    list: vi.fn(),
    get: vi.fn(),
    delete: vi.fn(),
    save: vi.fn<(p: Project) => Promise<void>>().mockResolvedValue(undefined),
  } satisfies ProjectStore;
}

describe('AppStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-30T00:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('notifies subscribers and bumps updatedAt', () => {
    const store = new AppStore(createProject(new Date('2026-01-01T00:00:00Z'), 'p1'), fakePersist(), vi.fn());
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    const shot = newShot(view, 10);
    store.addShot(shot);
    expect(store.get().shots).toEqual([shot]);
    expect(store.get().updatedAt).toBe('2026-09-30T00:00:00.000Z');
    expect(listener).toHaveBeenCalledExactlyOnceWith(store.get());
    unsubscribe();
    store.removeShot(shot.id);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.get().shots).toEqual([]);
  });

  it('keeps the shots array reference when unrelated fields change', () => {
    const store = new AppStore(createProject(new Date(), 'p1'), fakePersist(), vi.fn());
    const before = store.get().shots;
    store.setDateTime(new Date('2026-06-21T10:00:00Z'));
    store.setDroneProfile('air3');
    store.setLastView(view);
    expect(store.get().shots).toBe(before);
    expect(store.get()).toMatchObject({ dateTime: '2026-06-21T10:00:00.000Z', droneProfileId: 'air3', lastView: view });
  });

  it('debounces saves and saves the latest state', async () => {
    const persist = fakePersist();
    const store = new AppStore(createProject(new Date(), 'p1'), persist, vi.fn(), 500);
    store.setDroneProfile('air3');
    store.setDroneProfile('air3s');
    await vi.advanceTimersByTimeAsync(499);
    expect(persist.save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(persist.save).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ droneProfileId: 'air3s' }));
  });

  it('reports save failures and supports flush', async () => {
    const persist = fakePersist();
    persist.save.mockRejectedValueOnce(new StorageFullError());
    const onError = vi.fn();
    const store = new AppStore(createProject(new Date(), 'p1'), persist, onError);
    store.addShot(newShot(view, null));
    await store.flush();
    expect(persist.save).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(expect.any(StorageFullError));
  });

  it('describes save errors for the user', () => {
    expect(describeSaveError(new StorageFullError())).toContain('已滿');
    expect(describeSaveError(new Error('boom'))).toBe('儲存失敗:boom');
  });
});
```

`tests/state/bootstrap.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { loadOrCreateProject } from '../../src/state/bootstrap';
import { createProject } from '../../src/state/project';
import { LocalProjectStore } from '../../src/storage/LocalProjectStore';
import { MemoryStorage } from '../helpers/memoryStorage';

describe('loadOrCreateProject', () => {
  it('creates and saves a project when none exist', async () => {
    const store = new LocalProjectStore(new MemoryStorage());
    const p = await loadOrCreateProject(store);
    expect((await store.list()).map((s) => s.id)).toEqual([p.id]);
  });

  it('opens the most recently updated project', async () => {
    const store = new LocalProjectStore(new MemoryStorage());
    await store.save({ ...createProject(new Date(), 'old'), updatedAt: '2026-01-01T00:00:00.000Z' });
    await store.save({ ...createProject(new Date(), 'new'), updatedAt: '2026-06-01T00:00:00.000Z' });
    expect((await loadOrCreateProject(store)).id).toBe('new');
  });

  it('still returns a project when saving fails', async () => {
    const store = new LocalProjectStore(new MemoryStorage(10));
    expect((await loadOrCreateProject(store)).schemaVersion).toBe(1);
  });
});
```

- [ ] **Step 2: 確認失敗**

Run: `npx vitest run tests/util tests/state/appStore.test.ts tests/state/bootstrap.test.ts`
Expected: FAIL(模組不存在)

- [ ] **Step 3: 實作**

`src/util/debounce.ts`:
```ts
export interface Debounced<A extends unknown[]> {
  (...args: A): void;
  flush(): void;
  cancel(): void;
}

export function debounce<A extends unknown[]>(fn: (...args: A) => void, waitMs: number): Debounced<A> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: A | undefined;

  const run = () => {
    timer = undefined;
    if (!pending) return;
    const args = pending;
    pending = undefined;
    fn(...args);
  };

  const debounced = ((...args: A) => {
    pending = args;
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(run, waitMs);
  }) as Debounced<A>;

  debounced.flush = () => {
    if (timer !== undefined) clearTimeout(timer);
    run();
  };
  debounced.cancel = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    pending = undefined;
  };
  return debounced;
}
```

`src/state/appStore.ts`:
```ts
import { StorageFullError, type ProjectStore } from '../storage/ProjectStore';
import { debounce, type Debounced } from '../util/debounce';
import type { Project, Shot, ViewState } from './project';

type Listener = (project: Project) => void;

/** Single source of truth for the open project; every change is auto-saved after a short delay. */
export class AppStore {
  private project: Project;
  private readonly listeners = new Set<Listener>();
  private readonly scheduleSave: Debounced<[]>;

  constructor(
    initial: Project,
    private readonly persist: ProjectStore,
    private readonly onSaveError: (e: unknown) => void,
    saveDelayMs = 500,
  ) {
    this.project = initial;
    this.scheduleSave = debounce(() => void this.saveNow(), saveDelayMs);
  }

  get(): Project {
    return this.project;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  addShot(shot: Shot): void {
    this.update((p) => ({ ...p, shots: [...p.shots, shot] }));
  }

  removeShot(id: string): void {
    this.update((p) => ({ ...p, shots: p.shots.filter((s) => s.id !== id) }));
  }

  setDateTime(instant: Date): void {
    this.update((p) => ({ ...p, dateTime: instant.toISOString() }));
  }

  setDroneProfile(id: string): void {
    this.update((p) => ({ ...p, droneProfileId: id }));
  }

  setLastView(view: ViewState): void {
    this.update((p) => ({ ...p, lastView: view }));
  }

  async flush(): Promise<void> {
    this.scheduleSave.cancel();
    await this.saveNow();
  }

  private update(change: (p: Project) => Project): void {
    this.project = { ...change(this.project), updatedAt: new Date().toISOString() };
    for (const listener of this.listeners) listener(this.project);
    this.scheduleSave();
  }

  private async saveNow(): Promise<void> {
    try {
      await this.persist.save(this.project);
    } catch (e) {
      this.onSaveError(e);
    }
  }
}

export function describeSaveError(e: unknown): string {
  if (e instanceof StorageFullError) return '本機儲存空間已滿,最新變更未儲存。請刪除部分收藏畫面。';
  return `儲存失敗:${e instanceof Error ? e.message : String(e)}`;
}
```

`src/state/bootstrap.ts`:
```ts
import type { ProjectStore } from '../storage/ProjectStore';
import { createProject, type Project } from './project';

export async function loadOrCreateProject(store: ProjectStore): Promise<Project> {
  const [latest] = await store.list();
  if (latest) {
    const project = await store.get(latest.id);
    if (project) return project;
  }
  const created = createProject();
  try {
    await store.save(created);
  } catch {
    // The app still works in memory; AppStore will surface later save errors.
  }
  return created;
}
```

- [ ] **Step 4: 確認通過**

Run: `npx vitest run` → Expected: 全部通過
Run: `npm run typecheck` → Expected: 無錯誤

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: AppStore with debounced autosave and project bootstrap

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: 3D 場景來源與退路、錯誤頁

**Files:**
- Create: `src/sources/SceneSource.ts`, `src/sources/googleSource.ts`, `src/sources/osmSource.ts`, `src/engine/support.ts`, `src/util/dom.ts`, `src/ui/toast.ts`, `.env.example`
- Modify: `src/main.ts`(整份取代), `src/styles.css`(追加)
- Test: `tests/sources/SceneSource.test.ts`

**Interfaces:**
- Consumes: `createViewer`(Task 1)
- Produces:
  - `interface SceneSource { readonly id: string; readonly label: string; load(viewer: Viewer): Promise<void> }`;`class NoSceneSourceError extends Error`;`loadBestSource(viewer, sources: readonly SceneSource[], onFallback: (message: string) => void): Promise<SceneSource>`
  - `class GoogleSource implements SceneSource { constructor(apiKey: string, onTileError: () => void) }`;`class OsmSource implements SceneSource { constructor(ionToken: string) }`
  - `hasWebGL2(): boolean`
  - `el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K]`
  - `toast(message: string, kind: 'info' | 'warn' = 'info', durationMs = 4000): void`;`showFatal(title: string, detail: string): void`

- [ ] **Step 1: 寫失敗測試**

`tests/sources/SceneSource.test.ts`:
```ts
import type { Viewer } from 'cesium';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadBestSource, NoSceneSourceError, type SceneSource } from '../../src/sources/SceneSource';

const viewer = {} as Viewer;
const ok = (id: string): SceneSource => ({ id, label: id.toUpperCase(), load: vi.fn().mockResolvedValue(undefined) });
const failing = (id: string): SceneSource => ({ id, label: id.toUpperCase(), load: vi.fn().mockRejectedValue(new Error('403')) });

describe('loadBestSource', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => undefined));
  afterEach(() => vi.restoreAllMocks());

  it('uses the first source that loads, without a fallback notice', async () => {
    const onFallback = vi.fn();
    const a = ok('google');
    const b = ok('osm');
    expect(await loadBestSource(viewer, [a, b], onFallback)).toBe(a);
    expect(b.load).not.toHaveBeenCalled();
    expect(onFallback).not.toHaveBeenCalled();
  });

  it('falls back and tells the user which source failed', async () => {
    const onFallback = vi.fn();
    const b = ok('osm');
    expect(await loadBestSource(viewer, [failing('google'), b], onFallback)).toBe(b);
    expect(onFallback).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('GOOGLE'));
    expect(onFallback.mock.calls[0][0]).toContain('OSM');
  });

  it('throws when nothing loads or nothing is configured', async () => {
    await expect(loadBestSource(viewer, [failing('google')], vi.fn())).rejects.toBeInstanceOf(NoSceneSourceError);
    await expect(loadBestSource(viewer, [], vi.fn())).rejects.toThrow('未設定');
  });
});
```

- [ ] **Step 2: 確認失敗**

Run: `npx vitest run tests/sources`
Expected: FAIL(模組不存在)

- [ ] **Step 3: 實作 SceneSource 與兩個來源**

`src/sources/SceneSource.ts`:
```ts
import type { Viewer } from 'cesium';

/** A provider of 3D scene content; swappable so no single vendor's terms or pricing lock us in. */
export interface SceneSource {
  readonly id: string;
  readonly label: string;
  load(viewer: Viewer): Promise<void>;
}

export class NoSceneSourceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NoSceneSourceError';
  }
}

export async function loadBestSource(
  viewer: Viewer,
  sources: readonly SceneSource[],
  onFallback: (message: string) => void,
): Promise<SceneSource> {
  const failures: string[] = [];
  for (const source of sources) {
    try {
      await source.load(viewer);
      if (failures.length > 0) onFallback(`${failures.join(';')},已改用「${source.label}」`);
      return source;
    } catch (e) {
      console.error(`[scene] ${source.id} failed`, e);
      failures.push(`「${source.label}」載入失敗`);
    }
  }
  throw new NoSceneSourceError(failures.length > 0 ? failures.join(';') : '未設定任何 3D 場景金鑰');
}
```

`src/sources/googleSource.ts`:
```ts
import { createGooglePhotorealistic3DTileset, type Viewer } from 'cesium';
import type { SceneSource } from './SceneSource';

export class GoogleSource implements SceneSource {
  readonly id = 'google';
  readonly label = 'Google 寫實 3D';

  constructor(
    private readonly apiKey: string,
    private readonly onTileError: () => void,
  ) {}

  async load(viewer: Viewer): Promise<void> {
    // Throws on an invalid key before anything is added to the scene.
    const tileset = await createGooglePhotorealistic3DTileset({ key: this.apiKey, onlyUsingWithGoogleGeocoder: true });
    tileset.tileFailed.addEventListener(() => this.onTileError());
    viewer.scene.primitives.add(tileset);
    // Google tiles already contain terrain; the bare globe would z-fight with them.
    viewer.scene.globe.show = false;
  }
}
```

`src/sources/osmSource.ts`:
```ts
import { createOsmBuildingsAsync, ImageryLayer, Ion, Terrain, type Viewer } from 'cesium';
import type { SceneSource } from './SceneSource';

export class OsmSource implements SceneSource {
  readonly id = 'osm';
  readonly label = 'OSM 建物(簡易)';

  constructor(private readonly ionToken: string) {}

  async load(viewer: Viewer): Promise<void> {
    Ion.defaultAccessToken = this.ionToken;
    const buildings = await createOsmBuildingsAsync();
    viewer.imageryLayers.add(ImageryLayer.fromWorldImagery({}));
    viewer.scene.setTerrain(Terrain.fromWorldTerrain());
    viewer.scene.primitives.add(buildings);
    viewer.scene.globe.show = true;
  }
}
```

- [ ] **Step 4: 確認測試通過**

Run: `npx vitest run tests/sources` → Expected: 3 passed

- [ ] **Step 5: 支援偵測、DOM 工具、提示訊息**

`src/engine/support.ts`:
```ts
export function hasWebGL2(): boolean {
  try {
    return document.createElement('canvas').getContext('webgl2') !== null;
  } catch {
    return false;
  }
}
```

`src/util/dom.ts`:
```ts
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
```

`src/ui/toast.ts`:
```ts
import { el } from '../util/dom';

let host: HTMLElement | null = null;

export function toast(message: string, kind: 'info' | 'warn' = 'info', durationMs = 4000): void {
  if (!host) {
    host = el('div', 'toasts');
    document.body.append(host);
  }
  const node = el('div', `toast ${kind}`, message);
  host.append(node);
  setTimeout(() => node.remove(), durationMs);
}

export function showFatal(title: string, detail: string): void {
  const box = el('div', 'fatal');
  box.append(el('h1', undefined, title), el('p', undefined, detail));
  document.body.replaceChildren(box);
}
```

追加到 `src/styles.css`:
```css
.toasts { position: fixed; top: 64px; left: 50%; transform: translateX(-50%); display: flex; flex-direction: column; gap: 8px; z-index: 20; pointer-events: none; }
.toast { padding: 8px 14px; border-radius: 8px; background: var(--panel); border: 1px solid var(--border); max-width: min(560px, calc(100vw - 32px)); }
.toast.warn { border-color: var(--warn); color: #ffd9a3; }
```

`.env.example`:
```
# Google Cloud:啟用 Map Tiles API(搜尋地址另需 Geocoding API),建立 API key 並限制 HTTP referrer
VITE_GOOGLE_MAPS_KEY=
# 選用:Cesium ion token,Google 失敗時改用 OSM 建物 + 世界地形
VITE_CESIUM_ION_TOKEN=
```

- [ ] **Step 6: main.ts 載入場景**

`src/main.ts`(整份取代):
```ts
import 'cesium/Build/Cesium/Widgets/widgets.css';
import './styles.css';
import { Cartesian3, Math as CesiumMath } from 'cesium';
import { createViewer } from './engine/scene';
import { hasWebGL2 } from './engine/support';
import { GoogleSource } from './sources/googleSource';
import { OsmSource } from './sources/osmSource';
import { loadBestSource, type SceneSource } from './sources/SceneSource';
import { showFatal, toast } from './ui/toast';

const env = {
  googleKey: import.meta.env.VITE_GOOGLE_MAPS_KEY?.trim() || undefined,
  ionToken: import.meta.env.VITE_CESIUM_ION_TOKEN?.trim() || undefined,
};

function buildSources(): SceneSource[] {
  let tileErrorShown = false;
  const onTileError = () => {
    if (tileErrorShown) return;
    tileErrorShown = true;
    toast('部分 3D 圖磚載入失敗(可能是 API 配額或網路問題)', 'warn', 8000);
  };
  const sources: SceneSource[] = [];
  if (env.googleKey) sources.push(new GoogleSource(env.googleKey, onTileError));
  if (env.ionToken) sources.push(new OsmSource(env.ionToken));
  return sources;
}

async function main(): Promise<void> {
  if (!hasWebGL2()) {
    showFatal('此瀏覽器不支援 WebGL2', '請使用最新版 Chrome、Edge、Safari 或 Firefox,並確認已開啟硬體加速。');
    return;
  }
  const viewer = createViewer(document.getElementById('stage')!);
  try {
    await loadBestSource(viewer, buildSources(), (m) => toast(m, 'warn', 8000));
  } catch (e) {
    showFatal('無法載入 3D 場景', `${(e as Error).message}。請依 README 在 .env.local 設定 VITE_GOOGLE_MAPS_KEY(或 VITE_CESIUM_ION_TOKEN)。`);
    return;
  }
  viewer.camera.setView({
    destination: Cartesian3.fromDegrees(121.5645, 25.02, 900),
    orientation: { heading: 0, pitch: CesiumMath.toRadians(-30), roll: 0 },
  });
}

void main();
```

- [ ] **Step 7: 型別檢查與瀏覽器驗證**

Run: `npm run typecheck` → Expected: 無錯誤。(若 `createGooglePhotorealistic3DTileset` 的參數型別不符,打開 `node_modules/cesium/Source/Cesium.d.ts` 搜尋該函式,照實際簽章調整。)

請使用者在專案根目錄建立 `.env.local` 並填入 `VITE_GOOGLE_MAPS_KEY`(**不要**由 agent 代填或 commit)。然後:
Run: `npm run dev`,瀏覽器開 `http://localhost:5173`
Expected:
1. 看到台北 101 周邊的寫實 3D 城市、左下有 Google 標誌與資料歸屬。
2. 暫時把 `.env.local` 的 key 改成錯的字串並重新整理 → 出現「無法載入 3D 場景」說明頁(若有設定 ion token 則改為 OSM 建物 + 黃色提示)。驗證後改回。

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat: pluggable scene sources with Google 3D tiles and OSM fallback

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: 時間軸與日照光影

**Files:**
- Create: `src/ui/timePanel.ts`
- Modify: `src/engine/scene.ts`(新增 `setSceneTime`), `src/main.ts`(整份取代), `src/styles.css`(追加)

**Interfaces:**
- Consumes: `timeZoneAt`, `zonedToUtc`, `utcToZoned`, `LocalDateTime`(Task 3);`sunPosition`, `lightPhase`, `dayPhaseSegments`, `sunEvents`(Task 3);`phaseGradient`, `PHASE_LABELS`, `formatMinutes`(Task 3);`AppStore`, `describeSaveError`, `loadOrCreateProject`(Task 6);`LocalProjectStore`(Task 5);`el`, `toast`(Task 7)
- Produces:
  - `setSceneTime(viewer: Viewer, instant: Date): void`
  - `type KeepTime = 'instant' | 'wallTime'`;`class TimePanel { constructor(parent: HTMLElement, onChange: (instant: Date) => void, initial: Date); setLocation(lat, lon, keep: KeepTime): void; setInstant(instant: Date): void; getInstant(): Date }`

`KeepTime` 的意義:換地點時,`'wallTime'` 保留「當地幾點」(例如都看傍晚 18:00),`'instant'` 保留同一個絕對時間點(例如開啟分享連結、回到收藏畫面)。

- [ ] **Step 1: scene.ts 加上場景時間**

`src/engine/scene.ts`:把第一行 import 改成
```ts
import { JulianDate, ShadowMode, Viewer } from 'cesium';
```
並在檔案結尾追加:
```ts
/** Cesium's default SunLight follows the clock, so this drives lighting and shadows. */
export function setSceneTime(viewer: Viewer, instant: Date): void {
  viewer.clock.currentTime = JulianDate.fromDate(instant);
}
```

- [ ] **Step 2: TimePanel**

`src/ui/timePanel.ts`:
```ts
import { dayPhaseSegments, lightPhase, sunEvents, sunPosition } from '../engine/sun';
import { timeZoneAt, utcToZoned, zonedToUtc, type LocalDateTime } from '../engine/time';
import { el } from '../util/dom';
import { formatMinutes, PHASE_LABELS, phaseGradient } from './phases';

/** When the location changes: keep the absolute instant, or keep the local clock time. */
export type KeepTime = 'instant' | 'wallTime';

export class TimePanel {
  private readonly dateInput = el('input', 'tp-date');
  private readonly slider = el('input', 'tp-slider');
  private readonly clock = el('span', 'tp-clock');
  private readonly sun = el('span', 'tp-sun');
  private readonly events = el('span', 'tp-events');
  private lat = 0;
  private lon = 0;
  private tz = 'UTC';
  private local: LocalDateTime;

  constructor(
    parent: HTMLElement,
    private readonly onChange: (instant: Date) => void,
    initial: Date,
  ) {
    this.local = utcToZoned(initial, this.tz);
    this.dateInput.type = 'date';
    Object.assign(this.slider, { type: 'range', min: '0', max: '1435', step: '5' });
    this.slider.setAttribute('aria-label', '拍攝時刻(當地時間)');

    this.dateInput.addEventListener('change', () => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(this.dateInput.value)) {
        this.local = { ...this.local, date: this.dateInput.value };
        this.refreshTrack();
        this.emit();
      }
      this.dateInput.blur();
    });
    this.slider.addEventListener('input', () => {
      this.local = { ...this.local, minutes: Number(this.slider.value) };
      this.emit();
    });
    // Give keyboard focus back to the flight controls once the drag ends.
    this.slider.addEventListener('change', () => this.slider.blur());

    const root = el('div', 'timepanel');
    const readout = el('div', 'tp-readout');
    readout.append(this.clock, this.sun, this.events);
    root.append(this.dateInput, this.slider, readout);
    parent.append(root);
    this.syncInputs();
  }

  setLocation(lat: number, lon: number, keep: KeepTime): void {
    const instant = this.getInstant();
    this.lat = lat;
    this.lon = lon;
    this.tz = timeZoneAt(lat, lon);
    if (keep === 'instant') this.local = utcToZoned(instant, this.tz);
    this.syncInputs();
    this.refreshTrack();
    this.emit();
  }

  setInstant(instant: Date): void {
    this.local = utcToZoned(instant, this.tz);
    this.syncInputs();
    this.refreshTrack();
    this.emit();
  }

  getInstant(): Date {
    return zonedToUtc(this.local, this.tz);
  }

  private syncInputs(): void {
    this.dateInput.value = this.local.date;
    this.slider.value = String(this.local.minutes - (this.local.minutes % 5));
  }

  private refreshTrack(): void {
    this.slider.style.background = phaseGradient(dayPhaseSegments(this.local.date, this.tz, this.lat, this.lon));
    const ev = sunEvents(this.local.date, this.tz, this.lat, this.lon);
    const fmt = (m: number | null) => (m === null ? '--' : formatMinutes(m));
    this.events.textContent = `日出 ${fmt(ev.sunrise)} · 日落 ${fmt(ev.sunset)}`;
  }

  private emit(): void {
    const instant = this.getInstant();
    const s = sunPosition(instant, this.lat, this.lon);
    this.clock.textContent = `${this.local.date} ${formatMinutes(this.local.minutes)}(${this.tz})`;
    this.sun.textContent = `☀ 方位 ${Math.round(s.azimuthDeg)}° · 高度 ${Math.round(s.altitudeDeg)}° · ${PHASE_LABELS[lightPhase(s.altitudeDeg)]}`;
    this.onChange(instant);
  }
}
```

追加到 `src/styles.css`:
```css
.dock { position: absolute; left: 0; right: 0; bottom: 0; height: 150px; display: grid; grid-template-rows: 84px 66px; background: #0b0d10; border-top: 1px solid var(--border); }
.timepanel { display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; align-items: center; padding: 8px 12px; }
.timepanel input[type='date'] { background: #151a21; border: 1px solid var(--border); border-radius: 6px; padding: 4px 8px; color-scheme: dark; }
.tp-slider { width: 100%; height: 14px; margin: 0; border-radius: 7px; -webkit-appearance: none; appearance: none; outline: none; }
.tp-slider::-webkit-slider-thumb { -webkit-appearance: none; width: 6px; height: 22px; border-radius: 3px; background: #fff; box-shadow: 0 0 0 2px #000; cursor: pointer; }
.tp-slider::-moz-range-thumb { width: 6px; height: 22px; border-radius: 3px; background: #fff; border: 2px solid #000; cursor: pointer; }
.tp-readout { grid-column: 1 / -1; display: flex; gap: 16px; color: var(--muted); font-variant-numeric: tabular-nums; }
.tp-clock { color: var(--fg); }
```

- [ ] **Step 3: main.ts 接上儲存與時間軸**

`src/main.ts`(整份取代):
```ts
import 'cesium/Build/Cesium/Widgets/widgets.css';
import './styles.css';
import { Cartesian3, Math as CesiumMath } from 'cesium';
import { createViewer, setSceneTime } from './engine/scene';
import { hasWebGL2 } from './engine/support';
import { GoogleSource } from './sources/googleSource';
import { OsmSource } from './sources/osmSource';
import { loadBestSource, type SceneSource } from './sources/SceneSource';
import { AppStore, describeSaveError } from './state/appStore';
import { loadOrCreateProject } from './state/bootstrap';
import { LocalProjectStore } from './storage/LocalProjectStore';
import { TimePanel } from './ui/timePanel';
import { showFatal, toast } from './ui/toast';
import { el } from './util/dom';

const env = {
  googleKey: import.meta.env.VITE_GOOGLE_MAPS_KEY?.trim() || undefined,
  ionToken: import.meta.env.VITE_CESIUM_ION_TOKEN?.trim() || undefined,
};

function buildSources(): SceneSource[] {
  let tileErrorShown = false;
  const onTileError = () => {
    if (tileErrorShown) return;
    tileErrorShown = true;
    toast('部分 3D 圖磚載入失敗(可能是 API 配額或網路問題)', 'warn', 8000);
  };
  const sources: SceneSource[] = [];
  if (env.googleKey) sources.push(new GoogleSource(env.googleKey, onTileError));
  if (env.ionToken) sources.push(new OsmSource(env.ionToken));
  return sources;
}

async function main(): Promise<void> {
  if (!hasWebGL2()) {
    showFatal('此瀏覽器不支援 WebGL2', '請使用最新版 Chrome、Edge、Safari 或 Firefox,並確認已開啟硬體加速。');
    return;
  }
  const stage = document.getElementById('stage')!;
  const ui = document.getElementById('ui')!;
  const viewer = createViewer(stage);
  try {
    await loadBestSource(viewer, buildSources(), (m) => toast(m, 'warn', 8000));
  } catch (e) {
    showFatal('無法載入 3D 場景', `${(e as Error).message}。請依 README 在 .env.local 設定 VITE_GOOGLE_MAPS_KEY(或 VITE_CESIUM_ION_TOKEN)。`);
    return;
  }

  const projects = new LocalProjectStore(window.localStorage);
  const store = new AppStore(await loadOrCreateProject(projects), projects, (e) => toast(describeSaveError(e), 'warn', 10000));
  window.addEventListener('pagehide', () => void store.flush());

  const dock = el('div', 'dock');
  const filmSlot = el('div');
  const timeSlot = el('div');
  dock.append(filmSlot, timeSlot);
  ui.append(dock);

  const timePanel = new TimePanel(
    timeSlot,
    (instant) => {
      setSceneTime(viewer, instant);
      store.setDateTime(instant);
    },
    new Date(store.get().dateTime),
  );
  timePanel.setLocation(25.0339, 121.5645, 'instant');

  viewer.camera.setView({
    destination: Cartesian3.fromDegrees(121.5645, 25.02, 900),
    orientation: { heading: 0, pitch: CesiumMath.toRadians(-30), roll: 0 },
  });
}

void main();
```

- [ ] **Step 4: 型別檢查與瀏覽器驗證**

Run: `npx vitest run && npm run typecheck` → Expected: 全部通過、無錯誤
Run: `npm run dev`
Expected:
1. 底部有日期欄位與彩色時間軸(深藍夜間 → 藍 → 橘 → 淺藍白天 → 橘 → 藍 → 深藍)。
2. 拖動滑桿時,建築陰影方向與長度即時改變;拖到夜間時場景變暗。
3. 讀數顯示「(Asia/Taipei)」、太陽方位/高度、時段名稱、日出日落時間。
4. 重新整理頁面後,時間停在上次設定的值(已自動存檔)。
5. 拖完滑桿放開後,焦點不留在滑桿上(按 Tab 之外的鍵不會移動滑桿)。

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: local-time slider driving sun lighting and shadows

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: 體驗模式飛行

**Files:**
- Create: `src/modes/explore/keyboard.ts`, `src/modes/explore/gamepad.ts`, `src/modes/explore/ExploreMode.ts`, `src/ui/topbar.ts`
- Modify: `src/engine/scene.ts`(新增相機與地面高度函式), `src/main.ts`(整份取代), `src/styles.css`(追加)

**Interfaces:**
- Consumes: Task 2 的 `aspectRatio`, `sensorHorizontalFovRad`, `OutputAspect`, `getProfile`, `getLens`, `DRONE_PROFILES`, `stageRect`;Task 4 的 `initialDrone`, `stepDrone`, `adjustGimbal`, `clampToGround`, `nextSpeedMode`, `NO_INPUT`, `keysToInput`, `gamepadToInput`, `combineInputs`, `isTypingTarget`;Task 5 的 `ViewState`, `encodeViewHash`, `decodeViewHash`;Task 6 的 `AppStore`, `debounce`;Task 8 的 `TimePanel`, `KeepTime`
- Produces:
  - `applyDroneCamera(viewer: Viewer, s: DroneState, hfovRad: number): void`;`groundHeightAt(viewer: Viewer, lon: number, lat: number): number | undefined`;`groundHeightMostDetailed(viewer: Viewer, lon: number, lat: number, timeoutMs = 15000): Promise<number | undefined>`
  - `class KeyboardController { readonly pressed: Set<string>; constructor(wheelTarget: HTMLElement, onAction: (code: string) => void); consumeWheelDegrees(): number }`
  - `pollGamepadInput(): ControlInput`
  - `DEFAULT_START = { lat: 25.0339, lon: 121.5645 }`;`interface ExploreOptions { viewer; stage; store: AppStore; getInstant(): Date; onViewChange(view: ViewState): void; onLocationChange(lat, lon, keep: KeepTime): void; onStatus(status: { lensLabel: string; aspect: OutputAspect }): void; onNotice(message: string): void }`
  - `class ExploreMode { constructor(o: ExploreOptions); start(view: ViewState | null): Promise<void>; applyView(v: ViewState): void; teleport(lat: number, lon: number): Promise<void>; resetLens(): void; currentView(): ViewState }`
  - `class TopBar { readonly searchSlot: HTMLElement; readonly shareButton: HTMLButtonElement; constructor(parent, profileId: string, onProfileChange: (id: string) => void); setProfile(id: string): void; setLens(text: string): void }`

- [ ] **Step 1: scene.ts 加入相機與地面高度**

`src/engine/scene.ts`:把第一行 import 改成
```ts
import {
  Cartesian3,
  Cartographic,
  JulianDate,
  Math as CesiumMath,
  PerspectiveFrustum,
  sampleTerrainMostDetailed,
  ShadowMode,
  Viewer,
} from 'cesium';
import type { DroneState } from './drone';
```
並在檔案結尾追加:
```ts
export function applyDroneCamera(viewer: Viewer, s: DroneState, hfovRad: number): void {
  viewer.camera.setView({
    destination: Cartesian3.fromDegrees(s.lon, s.lat, s.height),
    orientation: { heading: CesiumMath.toRadians(s.heading), pitch: CesiumMath.toRadians(s.gimbalPitch), roll: 0 },
  });
  const frustum = viewer.camera.frustum;
  // The stage is letterboxed to the output aspect (wider than tall), so fov is the horizontal FOV.
  if (frustum instanceof PerspectiveFrustum) frustum.fov = hfovRad;
}

/** Cheap per-frame ground sample from what is already loaded; undefined if unknown. */
export function groundHeightAt(viewer: Viewer, lon: number, lat: number): number | undefined {
  const c = Cartographic.fromDegrees(lon, lat);
  const h = viewer.scene.sampleHeightSupported ? viewer.scene.sampleHeight(c) : undefined;
  if (h !== undefined) return h;
  return viewer.scene.globe.show ? viewer.scene.globe.getHeight(c) : undefined;
}

/** Loads the most detailed data at a spot (e.g. after teleporting) and returns its ground height. */
export async function groundHeightMostDetailed(viewer: Viewer, lon: number, lat: number, timeoutMs = 15000): Promise<number | undefined> {
  const query = async (): Promise<number | undefined> => {
    if (viewer.scene.sampleHeightSupported) {
      const [r] = await viewer.scene.sampleHeightMostDetailed([Cartographic.fromDegrees(lon, lat)]);
      if (r && Number.isFinite(r.height)) return r.height;
    }
    if (viewer.scene.globe.show) {
      const [t] = await sampleTerrainMostDetailed(viewer.terrainProvider, [Cartographic.fromDegrees(lon, lat)]);
      if (t && Number.isFinite(t.height)) return t.height;
    }
    return undefined;
  };
  const timeout = new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), timeoutMs));
  return Promise.race([query(), timeout]);
}
```

- [ ] **Step 2: 鍵盤與手把**

`src/modes/explore/keyboard.ts`:
```ts
import { isTypingTarget, type TypingTargetLike } from './input';

const MOVEMENT_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const ACTION_CODES = new Set(['KeyF', 'KeyG', 'KeyV', 'KeyC', 'KeyL']);
/** Degrees of gimbal per wheel pixel (one notch ≈ 100 px ≈ 5°). */
const WHEEL_DEG_PER_PX = 1 / 20;
const LINE_HEIGHT_PX = 33;

export class KeyboardController {
  readonly pressed = new Set<string>();
  private wheelDeg = 0;

  private readonly onKeyDown = (e: KeyboardEvent) => {
    if (e.isComposing || isTypingTarget(e.target as TypingTargetLike | null)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (MOVEMENT_CODES.has(e.code)) {
      this.pressed.add(e.code);
      e.preventDefault();
    } else if (ACTION_CODES.has(e.code) && !e.repeat) {
      this.onAction(e.code);
      e.preventDefault();
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.pressed.delete(e.code);
    // Keeps arrow keys from scrolling or moving focus.
    if (MOVEMENT_CODES.has(e.code) && !isTypingTarget(e.target as TypingTargetLike | null)) e.preventDefault();
  };

  private readonly releaseAll = () => this.pressed.clear();

  private readonly onVisibility = () => {
    if (document.hidden) this.pressed.clear();
  };

  private readonly onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const px = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY * LINE_HEIGHT_PX : e.deltaY;
    this.wheelDeg -= px * WHEEL_DEG_PER_PX;
  };

  constructor(
    wheelTarget: HTMLElement,
    private readonly onAction: (code: string) => void,
  ) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.releaseAll);
    document.addEventListener('visibilitychange', this.onVisibility);
    wheelTarget.addEventListener('wheel', this.onWheel, { passive: false });
  }

  consumeWheelDegrees(): number {
    const d = this.wheelDeg;
    this.wheelDeg = 0;
    return d;
  }
}
```

`src/modes/explore/gamepad.ts`:
```ts
import { NO_INPUT, type ControlInput } from '../../engine/drone';
import { gamepadToInput } from './input';

export function pollGamepadInput(): ControlInput {
  for (const pad of navigator.getGamepads?.() ?? []) {
    if (pad?.connected) return gamepadToInput(pad.axes, pad.buttons);
  }
  return NO_INPUT;
}
```

- [ ] **Step 3: 頂列**

`src/ui/topbar.ts`:
```ts
import { DRONE_PROFILES } from '../profiles/drones';
import { el } from '../util/dom';

const ACCURACY_NOTE = '預覽僅供參考:3D 模型有數公尺誤差,樹木與新建物可能缺漏,陰影不含雲量與天氣。起飛前請確認當地法規與禁航區。';

export class TopBar {
  readonly searchSlot = el('div', 'search-slot');
  readonly shareButton = el('button', 'share', '複製分享連結');
  private readonly profileSelect = el('select');
  private readonly lensLabel = el('span', 'lens');

  constructor(parent: HTMLElement, profileId: string, onProfileChange: (id: string) => void) {
    for (const p of DRONE_PROFILES) {
      const option = el('option', undefined, p.name);
      option.value = p.id;
      this.profileSelect.append(option);
    }
    this.profileSelect.value = profileId;
    this.profileSelect.addEventListener('change', () => {
      onProfileChange(this.profileSelect.value);
      this.profileSelect.blur();
    });
    const info = el('span', 'info', 'ⓘ 準確度');
    info.title = ACCURACY_NOTE;
    const root = el('header', 'topbar');
    root.append(el('div', 'brand', '空拍預演'), this.searchSlot, this.profileSelect, this.lensLabel, el('div', 'spacer'), info, this.shareButton);
    parent.append(root);
  }

  setProfile(id: string): void {
    this.profileSelect.value = id;
  }

  setLens(text: string): void {
    this.lensLabel.textContent = text;
  }
}
```

追加到 `src/styles.css`:
```css
.topbar { position: absolute; top: 0; left: 0; right: 0; height: 52px; box-sizing: border-box; display: flex; align-items: center; gap: 10px; padding: 0 12px; background: #0b0d10; border-bottom: 1px solid var(--border); }
.topbar .brand { font-weight: 600; margin-right: 6px; white-space: nowrap; }
.topbar .search-slot { flex: 1; min-width: 0; max-width: 420px; }
.topbar select, .topbar button, .topbar input { background: #151a21; border: 1px solid var(--border); border-radius: 6px; padding: 6px 10px; }
.topbar button { cursor: pointer; }
.topbar .lens { color: var(--muted); white-space: nowrap; }
.topbar .spacer { flex: 1; }
.topbar .info { color: var(--muted); cursor: help; white-space: nowrap; }
```

- [ ] **Step 4: ExploreMode**

`src/modes/explore/ExploreMode.ts`:
```ts
import { Cartesian3, Math as CesiumMath, type Viewer } from 'cesium';
import { aspectRatio, sensorHorizontalFovRad, type OutputAspect } from '../../engine/camera';
import { adjustGimbal, clampToGround, initialDrone, nextSpeedMode, stepDrone, type DroneState, type SpeedMode } from '../../engine/drone';
import { applyDroneCamera, groundHeightAt, groundHeightMostDetailed } from '../../engine/scene';
import { getLens, getProfile, type DroneProfile, type Lens } from '../../profiles/drones';
import type { AppStore } from '../../state/appStore';
import type { ViewState } from '../../state/project';
import { stageRect } from '../../ui/layout';
import type { KeepTime } from '../../ui/timePanel';
import { pollGamepadInput } from './gamepad';
import { combineInputs, keysToInput } from './input';
import { KeyboardController } from './keyboard';

/** 台北 101 周邊 */
export const DEFAULT_START = { lat: 25.0339, lon: 121.5645 };
const START_AGL = 30;
const GROUND_SAMPLE_MS = 100;

export interface ExploreOptions {
  viewer: Viewer;
  stage: HTMLElement;
  store: AppStore;
  getInstant(): Date;
  onViewChange(view: ViewState): void;
  onLocationChange(lat: number, lon: number, keep: KeepTime): void;
  onStatus(status: { lensLabel: string; aspect: OutputAspect }): void;
  onNotice(message: string): void;
}

export class ExploreMode {
  private drone: DroneState = initialDrone(DEFAULT_START.lon, DEFAULT_START.lat, 500);
  private takeoff: { lon: number; lat: number; groundHeight: number | null } = { ...DEFAULT_START, groundHeight: null };
  private ground: number | undefined;
  private lensIndex = 0;
  private aspect: OutputAspect = '16:9';
  private speedMode: SpeedMode = 'normal';
  private busy = false;
  private lastFrame = performance.now();
  private lastSample = 0;
  private readonly keyboard: KeyboardController;

  constructor(private readonly o: ExploreOptions) {
    o.viewer.scene.screenSpaceCameraController.enableInputs = false;
    this.keyboard = new KeyboardController(o.stage, (code) => this.onAction(code));
    o.viewer.scene.preRender.addEventListener(() => this.frame());
    o.viewer.scene.postRender.addEventListener(() => this.sample());
    window.addEventListener('resize', () => this.layout());
    this.layout();
    this.emitStatus();
  }

  private get profile(): DroneProfile {
    return getProfile(this.o.store.get().droneProfileId);
  }

  private get lens(): Lens {
    return getLens(this.profile, this.lensIndex);
  }

  async start(view: ViewState | null): Promise<void> {
    if (view) this.applyView(view);
    else await this.teleport(DEFAULT_START.lat, DEFAULT_START.lon);
  }

  applyView(v: ViewState): void {
    this.drone = initialDrone(v.lon, v.lat, v.height, v.heading, v.pitch);
    this.takeoff = { lon: v.lon, lat: v.lat, groundHeight: null };
    this.ground = undefined;
    this.lensIndex = v.lensIndex;
    this.aspect = v.aspect;
    this.layout();
    this.emitStatus();
    this.o.onLocationChange(v.lat, v.lon, 'instant');
  }

  /** Jumps to a new place and hovers START_AGL above the real ground there (works on mountains too). */
  async teleport(lat: number, lon: number): Promise<void> {
    this.busy = true;
    try {
      this.o.viewer.camera.setView({
        destination: Cartesian3.fromDegrees(lon, lat, 10000),
        orientation: { heading: 0, pitch: -CesiumMath.PI_OVER_TWO, roll: 0 },
      });
      const ground = await groundHeightMostDetailed(this.o.viewer, lon, lat);
      if (ground === undefined) this.o.onNotice('無法取得此處地面高度,暫以海平面計算,請留意高度顯示');
      this.drone = initialDrone(lon, lat, (ground ?? 0) + START_AGL, this.drone.heading);
      this.takeoff = { lon, lat, groundHeight: ground ?? null };
      this.ground = ground;
      this.o.onLocationChange(lat, lon, 'wallTime');
    } finally {
      this.busy = false;
      this.lastFrame = performance.now();
    }
  }

  resetLens(): void {
    this.lensIndex = 0;
    this.emitStatus();
  }

  currentView(): ViewState {
    const d = this.drone;
    return {
      lat: d.lat,
      lon: d.lon,
      height: d.height,
      heading: d.heading,
      pitch: d.gimbalPitch,
      time: this.o.getInstant().toISOString(),
      profileId: this.profile.id,
      lensIndex: this.lensIndex,
      aspect: this.aspect,
    };
  }

  private onAction(code: string): void {
    switch (code) {
      case 'KeyV':
        this.aspect = this.aspect === '16:9' ? '4:3' : '16:9';
        this.layout();
        this.emitStatus();
        break;
      case 'KeyC':
        this.speedMode = nextSpeedMode(this.speedMode);
        break;
      case 'KeyL':
        this.lensIndex = (this.lensIndex + 1) % this.profile.lenses.length;
        this.emitStatus();
        break;
    }
  }

  private frame(): void {
    const now = performance.now();
    const dt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    if (this.busy) return;

    const range = this.profile.gimbalPitchRange;
    const input = combineInputs(keysToInput(this.keyboard.pressed), pollGamepadInput());
    let next = stepDrone(this.drone, input, dt, this.speedMode, range);
    const wheel = this.keyboard.consumeWheelDegrees();
    if (wheel !== 0) next = adjustGimbal(next, wheel, range);
    const clamped = clampToGround(next.height, this.ground);
    if (clamped !== next.height) next = { ...next, height: clamped, vUp: Math.max(0, next.vUp) };
    this.drone = next;

    applyDroneCamera(this.o.viewer, next, sensorHorizontalFovRad(this.lens.focal35));
    this.o.onViewChange(this.currentView());
  }

  /** Runs after render (picking inside preRender is unsafe), throttled. */
  private sample(): void {
    if (this.busy) return;
    const now = performance.now();
    if (now - this.lastSample < GROUND_SAMPLE_MS) return;
    this.lastSample = now;
    this.ground = groundHeightAt(this.o.viewer, this.drone.lon, this.drone.lat);
    if (this.takeoff.groundHeight === null && this.ground !== undefined) this.takeoff.groundHeight = this.ground;
  }

  private layout(): void {
    const r = stageRect(window.innerWidth, window.innerHeight, aspectRatio(this.aspect));
    Object.assign(this.o.stage.style, {
      left: `${r.left}px`,
      top: `${r.top}px`,
      width: `${r.width}px`,
      height: `${r.height}px`,
      right: 'auto',
      bottom: 'auto',
    });
  }

  private emitStatus(): void {
    this.o.onStatus({ lensLabel: this.lens.label, aspect: this.aspect });
  }
}
```

- [ ] **Step 5: main.ts 接上體驗模式**

`src/main.ts`(整份取代):
```ts
import 'cesium/Build/Cesium/Widgets/widgets.css';
import './styles.css';
import { createViewer, setSceneTime } from './engine/scene';
import { hasWebGL2 } from './engine/support';
import { ExploreMode } from './modes/explore/ExploreMode';
import { DRONE_PROFILES } from './profiles/drones';
import { GoogleSource } from './sources/googleSource';
import { OsmSource } from './sources/osmSource';
import { loadBestSource, type SceneSource } from './sources/SceneSource';
import { AppStore, describeSaveError } from './state/appStore';
import { loadOrCreateProject } from './state/bootstrap';
import type { ViewState } from './state/project';
import { decodeViewHash, encodeViewHash } from './state/urlState';
import { LocalProjectStore } from './storage/LocalProjectStore';
import { TimePanel } from './ui/timePanel';
import { showFatal, toast } from './ui/toast';
import { TopBar } from './ui/topbar';
import { debounce } from './util/debounce';
import { el } from './util/dom';

const env = {
  googleKey: import.meta.env.VITE_GOOGLE_MAPS_KEY?.trim() || undefined,
  ionToken: import.meta.env.VITE_CESIUM_ION_TOKEN?.trim() || undefined,
};

function buildSources(): SceneSource[] {
  let tileErrorShown = false;
  const onTileError = () => {
    if (tileErrorShown) return;
    tileErrorShown = true;
    toast('部分 3D 圖磚載入失敗(可能是 API 配額或網路問題)', 'warn', 8000);
  };
  const sources: SceneSource[] = [];
  if (env.googleKey) sources.push(new GoogleSource(env.googleKey, onTileError));
  if (env.ionToken) sources.push(new OsmSource(env.ionToken));
  return sources;
}

async function main(): Promise<void> {
  if (!hasWebGL2()) {
    showFatal('此瀏覽器不支援 WebGL2', '請使用最新版 Chrome、Edge、Safari 或 Firefox,並確認已開啟硬體加速。');
    return;
  }
  const stage = document.getElementById('stage')!;
  const ui = document.getElementById('ui')!;
  const viewer = createViewer(stage);
  try {
    await loadBestSource(viewer, buildSources(), (m) => toast(m, 'warn', 8000));
  } catch (e) {
    showFatal('無法載入 3D 場景', `${(e as Error).message}。請依 README 在 .env.local 設定 VITE_GOOGLE_MAPS_KEY(或 VITE_CESIUM_ION_TOKEN)。`);
    return;
  }

  const projects = new LocalProjectStore(window.localStorage);
  const store = new AppStore(await loadOrCreateProject(projects), projects, (e) => toast(describeSaveError(e), 'warn', 10000));
  window.addEventListener('pagehide', () => void store.flush());

  const initialView = decodeViewHash(location.hash) ?? store.get().lastView;
  if (initialView && DRONE_PROFILES.some((p) => p.id === initialView.profileId)) store.setDroneProfile(initialView.profileId);

  const topbar = new TopBar(ui, store.get().droneProfileId, (id) => {
    store.setDroneProfile(id);
    explore.resetLens();
  });
  const dock = el('div', 'dock');
  const filmSlot = el('div');
  const timeSlot = el('div');
  dock.append(filmSlot, timeSlot);
  ui.append(dock);

  const timePanel = new TimePanel(
    timeSlot,
    (instant) => {
      setSceneTime(viewer, instant);
      store.setDateTime(instant);
    },
    initialView ? new Date(initialView.time) : new Date(store.get().dateTime),
  );

  const syncView = debounce((v: ViewState) => {
    history.replaceState(null, '', encodeViewHash(v));
    store.setLastView(v);
  }, 1000);

  const explore: ExploreMode = new ExploreMode({
    viewer,
    stage,
    store,
    getInstant: () => timePanel.getInstant(),
    onViewChange: (v) => syncView(v),
    onLocationChange: (lat, lon, keep) => timePanel.setLocation(lat, lon, keep),
    onStatus: ({ lensLabel, aspect }) => topbar.setLens(`${lensLabel} · ${aspect}`),
    onNotice: (m) => toast(m, 'warn', 6000),
  });

  await explore.start(initialView);
}

void main();
```

- [ ] **Step 6: 型別檢查與瀏覽器驗證**

Run: `npx vitest run && npm run typecheck` → Expected: 全部通過、無錯誤
先清掉網址 hash 與 localStorage(DevTools → Application → Local Storage → 刪除 `dp:project:*`),再 `npm run dev`:
1. 開啟後無人機懸停在台北 101 周邊約離地 30 m,畫面為 16:9 並上下/左右留黑邊,左下仍看得到 Google 歸屬。
2. W/S 升降、A/D 轉向(左搖桿);↑/↓ 前後、←/→ 平移(右搖桿)都能流暢移動,可同時按(例如 W + ↑ 邊爬升邊前進);放開按鍵後會平滑減速。滾輪與 Q/E 調整雲台俯仰。
3. 一直按 S 下降:落到地面/屋頂附近就停住,不會穿進地面。
4. 按 V 切換 4:3 ↔ 16:9,畫框比例改變;按 L(先在頂列選 Air 3)切換 24mm ↔ 70mm,畫角明顯變窄;頂列鏡頭文字同步更新。
5. 按住 W 時切換到別的視窗再回來 → 無人機沒有持續往前飛(按鍵已釋放)。
6. 點日期欄位輸入數字時無人機不動;在頂列的機型選單上按方向鍵只會切換選項,無人機不動;平常按方向鍵頁面不會捲動。
7. 若有遊戲手把:左搖桿升降/轉向、右搖桿前後/平移。
8. 飛一段後等 1 秒,網址出現 `#v=...`;複製網址在新分頁打開 → 回到同一個視角與時間。

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: explore mode free flight with keyboard, gamepad and letterboxed camera

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: HUD(高度、距離、太陽羅盤、格線、限高提醒)

**Files:**
- Create: `src/modes/explore/hud.ts`
- Modify: `src/modes/explore/ExploreMode.ts`, `src/styles.css`(追加)
- Test: `tests/modes/explore/hud.test.ts`

**Interfaces:**
- Consumes: `DroneState`, `SpeedMode`, `SPEED_MODE_LABELS`, `initialDrone`(Task 4);`horizontalDistance`, `normalizeDeg360`, `offsetLonLat`(Task 1);`SunPosition`, `sunPosition`(Task 3);`el`(Task 7)
- Produces:
  - `interface HudInput { drone: DroneState; takeoff: { lon: number; lat: number; groundHeight: number | null }; ground: number | undefined; sun: SunPosition; maxAgl: number; speedMode: SpeedMode }`
  - `interface HudModel { heightText; aglText; distanceText; speedText; gimbalText; modeText: string; headingDeg: number; overLimit: boolean; sunRelativeDeg: number; sunBelowHorizon: boolean }`
  - `hudModel(i: HudInput): HudModel`;`class Hud { constructor(stage: HTMLElement); update(m: HudModel): void; toggleGrid(): void }`

- [ ] **Step 1: 寫失敗測試**

`tests/modes/explore/hud.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { initialDrone } from '../../../src/engine/drone';
import { offsetLonLat } from '../../../src/engine/geo';
import { hudModel, type HudInput } from '../../../src/modes/explore/hud';

const base = (): HudInput => ({
  drone: initialDrone(121.5645, 25.0339, 130),
  takeoff: { lon: 121.5645, lat: 25.0339, groundHeight: 10 },
  ground: 10,
  sun: { azimuthDeg: 90, altitudeDeg: 30 },
  maxAgl: 120,
  speedMode: 'normal',
});

describe('hudModel', () => {
  it('shows height above takeoff and above ground', () => {
    const m = hudModel(base());
    expect(m.heightText).toBe('H 120 m');
    expect(m.aglText).toBe('AGL 120 m');
    expect(m.overLimit).toBe(false);
    expect(m.modeText).toBe('N 一般');
  });

  it('warns above the limit', () => {
    const i = base();
    i.drone = { ...i.drone, height: 131 };
    expect(hudModel(i).overLimit).toBe(true);
  });

  it('shows -- when ground is unknown and falls back to H for the limit', () => {
    const i = base();
    i.drone = { ...i.drone, height: 131 };
    i.ground = undefined;
    const m = hudModel(i);
    expect(m.aglText).toBe('AGL --');
    expect(m.overLimit).toBe(true);

    i.takeoff = { ...i.takeoff, groundHeight: null };
    const unknown = hudModel(i);
    expect(unknown.heightText).toBe('H --');
    expect(unknown.overLimit).toBe(false);
  });

  it('formats distance from takeoff', () => {
    const i = base();
    const far = offsetLonLat(121.5645, 25.0339, 0, 1500);
    i.drone = { ...i.drone, ...far };
    expect(hudModel(i).distanceText).toBe('D 1.50 km');
    const near = offsetLonLat(121.5645, 25.0339, 250, 0);
    i.drone = { ...i.drone, ...near };
    expect(hudModel(i).distanceText).toBe('D 250 m');
  });

  it('gives the sun direction relative to the camera heading', () => {
    const i = base();
    i.drone = { ...i.drone, heading: 350 };
    i.sun = { azimuthDeg: 10, altitudeDeg: -1 };
    expect(hudModel(i).sunRelativeDeg).toBeCloseTo(20, 9);
    expect(hudModel(i).sunBelowHorizon).toBe(true);
    i.drone = { ...i.drone, heading: 10 };
    i.sun = { azimuthDeg: 350, altitudeDeg: 10 };
    expect(hudModel(i).sunRelativeDeg).toBeCloseTo(-20, 9);
  });
});
```

- [ ] **Step 2: 確認失敗**

Run: `npx vitest run tests/modes/explore/hud.test.ts`
Expected: FAIL(模組不存在)

- [ ] **Step 3: 實作 hud.ts**

`src/modes/explore/hud.ts`:
```ts
import { SPEED_MODE_LABELS, type DroneState, type SpeedMode } from '../../engine/drone';
import { horizontalDistance, normalizeDeg360 } from '../../engine/geo';
import type { SunPosition } from '../../engine/sun';
import { el } from '../../util/dom';

export interface HudInput {
  drone: DroneState;
  takeoff: { lon: number; lat: number; groundHeight: number | null };
  ground: number | undefined;
  sun: SunPosition;
  maxAgl: number;
  speedMode: SpeedMode;
}

export interface HudModel {
  heightText: string;
  aglText: string;
  distanceText: string;
  speedText: string;
  gimbalText: string;
  modeText: string;
  headingDeg: number;
  overLimit: boolean;
  /** Sun bearing relative to where the camera faces, in [-180, 180). */
  sunRelativeDeg: number;
  sunBelowHorizon: boolean;
}

const signedAngle = (deg: number) => normalizeDeg360(deg + 180) - 180;

export function hudModel(i: HudInput): HudModel {
  const h = i.takeoff.groundHeight === null ? null : i.drone.height - i.takeoff.groundHeight;
  const agl = i.ground === undefined ? null : i.drone.height - i.ground;
  const limitBasis = agl ?? h;
  const dist = horizontalDistance(i.takeoff, i.drone);
  return {
    heightText: h === null ? 'H --' : `H ${Math.round(h)} m`,
    aglText: agl === null ? 'AGL --' : `AGL ${Math.round(agl)} m`,
    distanceText: `D ${dist >= 1000 ? `${(dist / 1000).toFixed(2)} km` : `${Math.round(dist)} m`}`,
    speedText: `${Math.hypot(i.drone.vForward, i.drone.vRight).toFixed(1)} m/s`,
    gimbalText: `雲台 ${Math.round(i.drone.gimbalPitch)}°`,
    modeText: SPEED_MODE_LABELS[i.speedMode],
    headingDeg: i.drone.heading,
    overLimit: limitBasis !== null && limitBasis > i.maxAgl,
    sunRelativeDeg: signedAngle(i.sun.azimuthDeg - i.drone.heading),
    sunBelowHorizon: i.sun.altitudeDeg < 0,
  };
}

const HINT = 'W/S 升降 · A/D 轉向 · 方向鍵 前後左右 · Q/E 或滾輪 雲台 · F 收藏 · G 格線 · V 比例 · C 速度 · L 鏡頭';

const COMPASS_SVG = `<svg class="hud-compass" viewBox="-50 -50 100 100" aria-hidden="true">
  <circle class="ring" r="44"></circle>
  <g class="north"><text y="-31" text-anchor="middle" dominant-baseline="middle">N</text></g>
  <g class="sun"><circle cy="-38" r="6"></circle></g>
  <polygon class="me" points="0,-14 8,8 0,3 -8,8"></polygon>
</svg>`;

export class Hud {
  private readonly root = el('div', 'hud');
  private readonly mode = el('div', 'mode');
  private readonly alt = el('div', 'alt');
  private readonly agl = el('div', 'alt');
  private readonly dist = el('div');
  private readonly speed = el('div');
  private readonly gimbal = el('div');
  private readonly north: SVGGElement;
  private readonly sun: SVGGElement;

  constructor(stage: HTMLElement) {
    const stats = el('div', 'hud-stats');
    stats.append(this.mode, this.alt, this.agl, this.dist, this.speed, this.gimbal, el('div', 'hud-warn', '⚠ 超過限高(僅提醒)'));

    const grid = el('div', 'hud-grid');
    grid.innerHTML = '<i style="left:33.333%"></i><i style="left:66.666%"></i><b style="top:33.333%"></b><b style="top:66.666%"></b>';

    const compassHost = el('div');
    compassHost.innerHTML = COMPASS_SVG;
    const svg = compassHost.firstElementChild as SVGSVGElement;
    this.north = svg.querySelector<SVGGElement>('.north')!;
    this.sun = svg.querySelector<SVGGElement>('.sun')!;

    const hint = el('div', 'hud-hint', HINT);
    setTimeout(() => hint.classList.add('hidden'), 8000);

    this.root.append(grid, stats, svg, hint);
    stage.append(this.root);
  }

  update(m: HudModel): void {
    this.mode.textContent = m.modeText;
    this.alt.textContent = m.heightText;
    this.agl.textContent = m.aglText;
    this.dist.textContent = m.distanceText;
    this.speed.textContent = m.speedText;
    this.gimbal.textContent = m.gimbalText;
    this.root.classList.toggle('over', m.overLimit);
    this.north.setAttribute('transform', `rotate(${(-m.headingDeg).toFixed(1)})`);
    this.sun.setAttribute('transform', `rotate(${m.sunRelativeDeg.toFixed(1)})`);
    this.sun.classList.toggle('below', m.sunBelowHorizon);
  }

  toggleGrid(): void {
    this.root.classList.toggle('grid');
  }
}
```

追加到 `src/styles.css`:
```css
.hud { position: absolute; inset: 0; z-index: 5; pointer-events: none; font-variant-numeric: tabular-nums; text-shadow: 0 1px 2px rgba(0, 0, 0, 0.8); }
.hud-stats { position: absolute; left: 12px; bottom: 32px; display: grid; gap: 2px; font-size: 15px; }
.hud-stats .mode { color: var(--accent); font-size: 12px; }
.hud.over .hud-stats .alt { color: var(--warn); }
.hud-warn { display: none; color: var(--warn); font-weight: 600; }
.hud.over .hud-warn { display: block; }
.hud-compass { position: absolute; right: 12px; top: 12px; width: 88px; height: 88px; }
.hud-compass .ring { fill: rgba(0, 0, 0, 0.35); stroke: rgba(255, 255, 255, 0.5); }
.hud-compass text { fill: #fff; font-size: 12px; }
.hud-compass .me { fill: var(--accent); }
.hud-compass .sun circle { fill: #ffd34d; }
.hud-compass .sun.below { opacity: 0.35; }
.hud-grid { position: absolute; inset: 0; display: none; }
.hud.grid .hud-grid { display: block; }
.hud-grid i { position: absolute; top: 0; bottom: 0; width: 1px; background: rgba(255, 255, 255, 0.35); }
.hud-grid b { position: absolute; left: 0; right: 0; height: 1px; background: rgba(255, 255, 255, 0.35); }
.hud-hint { position: absolute; left: 50%; top: 10px; transform: translateX(-50%); padding: 4px 10px; border-radius: 12px; font-size: 12px; white-space: nowrap; color: rgba(255, 255, 255, 0.85); background: rgba(0, 0, 0, 0.35); transition: opacity 1s; }
.hud-hint.hidden { opacity: 0; }
```

- [ ] **Step 4: 確認測試通過**

Run: `npx vitest run tests/modes/explore/hud.test.ts` → Expected: 5 passed

- [ ] **Step 5: 接到 ExploreMode**

`src/modes/explore/ExploreMode.ts` 的修改:

1. 新增 import:
```ts
import { sunPosition } from '../../engine/sun';
import { Hud, hudModel } from './hud';
```
2. 在 `private readonly keyboard: KeyboardController;` 下一行新增欄位:
```ts
  private readonly hud: Hud;
```
3. 在 constructor 中 `this.keyboard = new KeyboardController(...)` 的下一行加入:
```ts
    this.hud = new Hud(o.stage);
```
4. `onAction` 的 switch 加入:
```ts
      case 'KeyG':
        this.hud.toggleGrid();
        break;
```
5. `sample()` 的最後一行(設定 takeoff 那行)之後加入:
```ts
    this.hud.update(
      hudModel({
        drone: this.drone,
        takeoff: this.takeoff,
        ground: this.ground,
        sun: sunPosition(this.o.getInstant(), this.drone.lat, this.drone.lon),
        maxAgl: this.profile.maxAglMeters,
        speedMode: this.speedMode,
      }),
    );
```

- [ ] **Step 6: 型別檢查與瀏覽器驗證**

Run: `npx vitest run && npm run typecheck` → Expected: 全部通過、無錯誤
Run: `npm run dev`
1. 左下顯示 N 一般 / H / AGL / D / 速度 / 雲台,且沒有蓋住 Cesium 的 Google 歸屬列。
2. 飛高到 AGL 超過 120 m → 高度字樣轉橘並出現「超過限高」,仍可繼續上升。
3. 右上羅盤:原地轉向時 N 會反向旋轉;太陽黃點位置會跟著時間軸移動,太陽下山後變淡。
4. G 開關三分格線;C 在 C/N/S 間切換,速度上限隨之改變;操作提示約 8 秒後淡出。

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: explore HUD with height, distance, sun compass, grid and limit warning

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: 地點搜尋(座標 / 地址)

**Files:**
- Create: `src/ui/coords.ts`, `src/ui/geocode.ts`, `src/ui/searchBar.ts`
- Modify: `src/main.ts`, `src/styles.css`(追加)
- Test: `tests/ui/coords.test.ts`, `tests/ui/geocode.test.ts`

**Interfaces:**
- Consumes: `ExploreMode.teleport`(Task 9);`TopBar.searchSlot`(Task 9);`toast`, `el`(Task 7)
- Produces:
  - `interface LatLon { lat: number; lon: number }`;`parseCoordinates(text: string): LatLon | null`
  - `interface GeocodeResult { lat; lon; label: string }`;`class GeocodeError extends Error { readonly status: string }`;`parseGeocodeResponse(json: unknown): GeocodeResult | null`;`type FetchLike`;`geocodeAddress(query: string, apiKey: string, fetchFn: FetchLike = fetch): Promise<GeocodeResult | null>`
  - `class SearchBar { constructor(parent: HTMLElement, apiKey: string | undefined, onLocate: (r: GeocodeResult) => Promise<void>) }`

- [ ] **Step 1: 寫失敗測試**

`tests/ui/coords.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { parseCoordinates } from '../../src/ui/coords';

describe('parseCoordinates', () => {
  it('accepts "lat, lon" in common formats', () => {
    expect(parseCoordinates('25.0330, 121.5654')).toEqual({ lat: 25.033, lon: 121.5654 });
    expect(parseCoordinates(' 25.0330 121.5654 ')).toEqual({ lat: 25.033, lon: 121.5654 });
    expect(parseCoordinates('-33.8568,151.2153')).toEqual({ lat: -33.8568, lon: 151.2153 });
  });

  it('accepts a Google Maps URL', () => {
    expect(parseCoordinates('https://www.google.com/maps/@25.0339,121.5645,17z')).toEqual({ lat: 25.0339, lon: 121.5645 });
  });

  it('rejects text and out-of-range values', () => {
    expect(parseCoordinates('台北101')).toBeNull();
    expect(parseCoordinates('95, 10')).toBeNull();
    expect(parseCoordinates('10, 190')).toBeNull();
  });
});
```

`tests/ui/geocode.test.ts`:
```ts
import { describe, expect, it, vi } from 'vitest';
import { geocodeAddress, GeocodeError, parseGeocodeResponse } from '../../src/ui/geocode';

const okBody = {
  status: 'OK',
  results: [{ formatted_address: '110台北市信義區信義路五段7號', geometry: { location: { lat: 25.0339, lng: 121.5645 } } }],
};

describe('geocode', () => {
  it('parses the first result', () => {
    expect(parseGeocodeResponse(okBody)).toEqual({ lat: 25.0339, lon: 121.5645, label: '110台北市信義區信義路五段7號' });
  });

  it('returns null for zero results', () => {
    expect(parseGeocodeResponse({ status: 'ZERO_RESULTS', results: [] })).toBeNull();
  });

  it('throws with the API status when denied', () => {
    expect(() => parseGeocodeResponse({ status: 'REQUEST_DENIED', error_message: 'API not enabled' })).toThrow(GeocodeError);
    try {
      parseGeocodeResponse({ status: 'REQUEST_DENIED', error_message: 'API not enabled' });
    } catch (e) {
      expect((e as GeocodeError).status).toBe('REQUEST_DENIED');
    }
  });

  it('calls the Geocoding API with an encoded query', async () => {
    const fetchFn = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => okBody });
    const r = await geocodeAddress('台北 101', 'KEY', fetchFn);
    expect(r?.lat).toBe(25.0339);
    const url = new URL(fetchFn.mock.calls[0][0] as string);
    expect(url.origin + url.pathname).toBe('https://maps.googleapis.com/maps/api/geocode/json');
    expect(url.searchParams.get('address')).toBe('台北 101');
    expect(url.searchParams.get('key')).toBe('KEY');
  });

  it('throws on HTTP errors', async () => {
    const fetchFn = vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) });
    await expect(geocodeAddress('x', 'KEY', fetchFn)).rejects.toMatchObject({ status: 'HTTP_500' });
  });
});
```

- [ ] **Step 2: 確認失敗**

Run: `npx vitest run tests/ui/coords.test.ts tests/ui/geocode.test.ts`
Expected: FAIL(模組不存在)

- [ ] **Step 3: 實作**

`src/ui/coords.ts`:
```ts
export interface LatLon {
  lat: number;
  lon: number;
}

const NUM = '(-?\\d{1,3}(?:\\.\\d+)?)';
const AT_PATTERN = new RegExp(`@${NUM},${NUM}`);
const PLAIN_PATTERN = new RegExp(`^${NUM}\\s*[,\\s]\\s*${NUM}$`);

/** Accepts "lat, lon", "lat lon" or a Google Maps URL containing "@lat,lon". */
export function parseCoordinates(text: string): LatLon | null {
  const t = text.trim();
  const m = t.match(AT_PATTERN) ?? t.match(PLAIN_PATTERN);
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon };
}
```

`src/ui/geocode.ts`:
```ts
export interface GeocodeResult {
  lat: number;
  lon: number;
  label: string;
}

export class GeocodeError extends Error {
  constructor(
    readonly status: string,
    message: string,
  ) {
    super(message);
    this.name = 'GeocodeError';
  }
}

interface RawGeocode {
  status?: string;
  error_message?: string;
  results?: { formatted_address?: string; geometry?: { location?: { lat?: number; lng?: number } } }[];
}

export type FetchLike = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export function parseGeocodeResponse(json: unknown): GeocodeResult | null {
  const r = (json ?? {}) as RawGeocode;
  if (r.status === 'ZERO_RESULTS') return null;
  if (r.status !== 'OK') throw new GeocodeError(r.status ?? 'INVALID', r.error_message ?? `地理編碼失敗(${r.status ?? '未知錯誤'})`);
  const first = r.results?.[0];
  const loc = first?.geometry?.location;
  if (!first || typeof loc?.lat !== 'number' || typeof loc.lng !== 'number') return null;
  return { lat: loc.lat, lon: loc.lng, label: first.formatted_address ?? `${loc.lat}, ${loc.lng}` };
}

export async function geocodeAddress(query: string, apiKey: string, fetchFn: FetchLike = fetch): Promise<GeocodeResult | null> {
  const params = new URLSearchParams({ address: query, key: apiKey, language: 'zh-TW' });
  const res = await fetchFn(`https://maps.googleapis.com/maps/api/geocode/json?${params}`);
  if (!res.ok) throw new GeocodeError(`HTTP_${res.status}`, `地理編碼服務回應 ${res.status}`);
  return parseGeocodeResponse(await res.json());
}
```

`src/ui/searchBar.ts`:
```ts
import { el } from '../util/dom';
import { parseCoordinates } from './coords';
import { geocodeAddress, GeocodeError, type GeocodeResult } from './geocode';
import { toast } from './toast';

export class SearchBar {
  private readonly input = el('input');

  constructor(
    parent: HTMLElement,
    private readonly apiKey: string | undefined,
    private readonly onLocate: (r: GeocodeResult) => Promise<void>,
  ) {
    const form = el('form', 'search');
    this.input.type = 'search';
    this.input.placeholder = apiKey ? '搜尋地點或貼上座標(25.0339, 121.5645)' : '貼上座標(25.0339, 121.5645)';
    form.append(this.input);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.submit(this.input.value);
    });
    parent.append(form);
  }

  private async submit(query: string): Promise<void> {
    if (!query.trim()) return;
    this.input.blur();
    try {
      const result = await this.resolve(query);
      if (!result) {
        toast('找不到這個地點', 'warn');
        return;
      }
      await this.onLocate(result);
    } catch (e) {
      if (e instanceof GeocodeError && e.status === 'REQUEST_DENIED') {
        toast('地址搜尋需要在 Google Cloud 啟用 Geocoding API;也可以直接貼上座標', 'warn', 8000);
      } else {
        toast(`搜尋失敗:${(e as Error).message}`, 'warn');
      }
    }
  }

  private async resolve(query: string): Promise<GeocodeResult | null> {
    const coords = parseCoordinates(query);
    if (coords) return { ...coords, label: `${coords.lat}, ${coords.lon}` };
    if (!this.apiKey) {
      toast('未設定 Google 金鑰,請直接輸入座標', 'warn');
      return null;
    }
    return geocodeAddress(query, this.apiKey);
  }
}
```

追加到 `src/styles.css`:
```css
.search input { width: 100%; box-sizing: border-box; }
```

- [ ] **Step 4: 接到 main.ts**

`src/main.ts`:新增 import
```ts
import { SearchBar } from './ui/searchBar';
```
並在 `await explore.start(initialView);` 之前插入:
```ts
  new SearchBar(topbar.searchSlot, env.googleKey, async (r) => {
    await explore.teleport(r.lat, r.lon);
    toast(`已前往:${r.label}`);
  });
```

- [ ] **Step 5: 型別檢查與瀏覽器驗證**

Run: `npx vitest run && npm run typecheck` → Expected: 全部通過、無錯誤
Run: `npm run dev`
1. 在搜尋框輸入「W」「A」等字時無人機不動;用注音輸入「台北」選字過程中無人機不動。
2. 貼上 `35.6586, 139.7454`(東京鐵塔)按 Enter → 無人機移到東京、離地約 30 m;時間軸的時區變成 `Asia/Tokyo`,當地時刻維持原本設定(例如仍是 17:30),陰影改成東京那個時間的方向。
3. 貼上 `23.47, 120.957`(玉山)→ 無人機在山頂上方,不在地底;HUD 的 AGL 約 30 m。
4. 輸入「台北101」:若 key 已啟用 Geocoding API → 前往成功;若未啟用 → 出現啟用說明提示,程式不崩潰。
5. 搜尋完成後直接按 W 就能飛(輸入框已失焦)。

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: search by coordinates or address and teleport to ground-relative height

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: 收藏畫面、膠卷列、分享連結

**Files:**
- Create: `src/engine/capture.ts`, `src/ui/filmstrip.ts`
- Modify: `src/modes/explore/ExploreMode.ts`, `src/main.ts`(整份取代), `src/styles.css`(追加)

**Interfaces:**
- Consumes: `newShot`, `Shot`(Task 5);`AppStore.addShot/removeShot/subscribe/setDroneProfile`(Task 6);`ExploreMode.applyView`, `TimePanel.setInstant`, `TopBar.setProfile/shareButton`(Task 8–9)
- Produces:
  - `captureFrame(viewer: Viewer, maxWidth = 320, quality = 0.75): Promise<string>`(JPEG data URL)
  - `ExploreOptions.onCaptureKey(): void`;`ExploreMode.captureShot(): Promise<Shot>`
  - `interface FilmstripHandlers { onCapture(): void; onSelect(shot: Shot): void; onDelete(id: string): void }`;`class Filmstrip { constructor(parent, handlers); render(shots: readonly Shot[]): void }`

- [ ] **Step 1: 畫面擷取**

`src/engine/capture.ts`:
```ts
import type { Viewer } from 'cesium';

/** Grabs the next rendered frame as a small JPEG (read inside postRender, while the WebGL buffer is valid). */
export function captureFrame(viewer: Viewer, maxWidth = 320, quality = 0.75): Promise<string> {
  return new Promise((resolve, reject) => {
    const scene = viewer.scene;
    const remove = scene.postRender.addEventListener(() => {
      remove();
      try {
        const src = scene.canvas;
        const scale = Math.min(1, maxWidth / src.width);
        const out = document.createElement('canvas');
        out.width = Math.round(src.width * scale);
        out.height = Math.round(src.height * scale);
        const ctx = out.getContext('2d');
        if (!ctx) throw new Error('無法建立 2D 畫布');
        ctx.drawImage(src, 0, 0, out.width, out.height);
        resolve(out.toDataURL('image/jpeg', quality));
      } catch (e) {
        reject(e);
      }
    });
    scene.requestRender();
  });
}
```

- [ ] **Step 2: ExploreMode 加上收藏**

`src/modes/explore/ExploreMode.ts` 的修改:

1. 新增 import:
```ts
import { captureFrame } from '../../engine/capture';
import { newShot, type Shot, type ViewState } from '../../state/project';
```
(並刪除原本的 `import type { ViewState } from '../../state/project';`)

2. `ExploreOptions` 介面新增一行:
```ts
  onCaptureKey(): void;
```
3. `onAction` 的 switch 加入:
```ts
      case 'KeyF':
        this.o.onCaptureKey();
        break;
```
4. 在 `currentView()` 方法之後新增:
```ts
  async captureShot(): Promise<Shot> {
    const thumbnail = await captureFrame(this.o.viewer);
    const altAgl = this.ground === undefined ? null : this.drone.height - this.ground;
    return newShot(this.currentView(), altAgl, thumbnail);
  }
```

- [ ] **Step 3: 膠卷列**

`src/ui/filmstrip.ts`:
```ts
import type { Shot } from '../state/project';
import { el } from '../util/dom';

export interface FilmstripHandlers {
  onCapture(): void;
  onSelect(shot: Shot): void;
  onDelete(id: string): void;
}

export class Filmstrip {
  private readonly root = el('div', 'filmstrip');
  private rendered: readonly Shot[] | null = null;

  constructor(
    parent: HTMLElement,
    private readonly h: FilmstripHandlers,
  ) {
    parent.append(this.root);
  }

  /** Re-renders only when the shots array itself changed (AppStore keeps the reference otherwise). */
  render(shots: readonly Shot[]): void {
    if (shots === this.rendered) return;
    this.rendered = shots;
    const capture = el('button', 'film-capture', '⭐');
    capture.title = '收藏目前畫面(F)';
    capture.addEventListener('click', () => {
      capture.blur();
      this.h.onCapture();
    });
    const nodes: HTMLElement[] = [capture, ...shots.map((shot, i) => this.item(shot, i))];
    if (shots.length === 0) nodes.push(el('span', 'film-empty', '按 F 或 ⭐ 收藏目前畫面,之後可一鍵回到這個視角'));
    this.root.replaceChildren(...nodes);
  }

  private item(shot: Shot, index: number): HTMLElement {
    const wrap = el('div', 'film-item');
    const thumb = el('button', 'thumb');
    thumb.title = `收藏 #${index + 1} · 離地 ${shot.altAgl === null ? '--' : Math.round(shot.altAgl)} m`;
    if (shot.thumbnail) {
      const img = el('img');
      img.src = shot.thumbnail;
      img.alt = `收藏 ${index + 1}`;
      thumb.append(img);
    } else {
      thumb.textContent = `#${index + 1}`;
    }
    thumb.addEventListener('click', () => {
      thumb.blur();
      this.h.onSelect(shot);
    });
    const del = el('button', 'del', '×');
    del.title = '刪除';
    del.addEventListener('click', () => this.h.onDelete(shot.id));
    wrap.append(thumb, el('span', 'idx', String(index + 1)), del);
    return wrap;
  }
}
```

追加到 `src/styles.css`:
```css
.filmstrip { display: flex; align-items: center; gap: 8px; padding: 8px 12px; overflow-x: auto; border-bottom: 1px solid var(--border); }
.film-capture { flex: none; width: 64px; height: 64px; border-radius: 8px; border: 1px dashed var(--accent); background: transparent; color: var(--accent); font-size: 22px; cursor: pointer; }
.film-item { position: relative; flex: none; height: 64px; }
.film-item .thumb { display: block; height: 64px; min-width: 64px; padding: 0; border: 1px solid var(--border); border-radius: 6px; overflow: hidden; background: #151a21; cursor: pointer; }
.film-item img { display: block; height: 64px; }
.film-item .idx { position: absolute; left: 4px; top: 2px; font-size: 11px; text-shadow: 0 0 3px #000; pointer-events: none; }
.film-item .del { position: absolute; right: 2px; top: 2px; width: 18px; height: 18px; padding: 0; border: none; border-radius: 9px; background: rgba(0, 0, 0, 0.6); font-size: 12px; line-height: 18px; cursor: pointer; }
.film-empty { color: var(--muted); }
#stage.flash::after { content: ''; position: absolute; inset: 0; z-index: 6; background: #fff; opacity: 0.6; pointer-events: none; animation: flash 0.25s ease-out forwards; }
@keyframes flash { to { opacity: 0; } }
```

- [ ] **Step 4: main.ts 最終版**

`src/main.ts`(整份取代):
```ts
import 'cesium/Build/Cesium/Widgets/widgets.css';
import './styles.css';
import { createViewer, setSceneTime } from './engine/scene';
import { hasWebGL2 } from './engine/support';
import { ExploreMode } from './modes/explore/ExploreMode';
import { DRONE_PROFILES } from './profiles/drones';
import { GoogleSource } from './sources/googleSource';
import { OsmSource } from './sources/osmSource';
import { loadBestSource, type SceneSource } from './sources/SceneSource';
import { AppStore, describeSaveError } from './state/appStore';
import { loadOrCreateProject } from './state/bootstrap';
import type { Shot, ViewState } from './state/project';
import { decodeViewHash, encodeViewHash } from './state/urlState';
import { LocalProjectStore } from './storage/LocalProjectStore';
import { Filmstrip } from './ui/filmstrip';
import { SearchBar } from './ui/searchBar';
import { TimePanel } from './ui/timePanel';
import { showFatal, toast } from './ui/toast';
import { TopBar } from './ui/topbar';
import { debounce } from './util/debounce';
import { el } from './util/dom';

const env = {
  googleKey: import.meta.env.VITE_GOOGLE_MAPS_KEY?.trim() || undefined,
  ionToken: import.meta.env.VITE_CESIUM_ION_TOKEN?.trim() || undefined,
};

function buildSources(): SceneSource[] {
  let tileErrorShown = false;
  const onTileError = () => {
    if (tileErrorShown) return;
    tileErrorShown = true;
    toast('部分 3D 圖磚載入失敗(可能是 API 配額或網路問題)', 'warn', 8000);
  };
  const sources: SceneSource[] = [];
  if (env.googleKey) sources.push(new GoogleSource(env.googleKey, onTileError));
  if (env.ionToken) sources.push(new OsmSource(env.ionToken));
  return sources;
}

async function main(): Promise<void> {
  if (!hasWebGL2()) {
    showFatal('此瀏覽器不支援 WebGL2', '請使用最新版 Chrome、Edge、Safari 或 Firefox,並確認已開啟硬體加速。');
    return;
  }
  const stage = document.getElementById('stage')!;
  const ui = document.getElementById('ui')!;
  const viewer = createViewer(stage);
  try {
    await loadBestSource(viewer, buildSources(), (m) => toast(m, 'warn', 8000));
  } catch (e) {
    showFatal('無法載入 3D 場景', `${(e as Error).message}。請依 README 在 .env.local 設定 VITE_GOOGLE_MAPS_KEY(或 VITE_CESIUM_ION_TOKEN)。`);
    return;
  }

  const projects = new LocalProjectStore(window.localStorage);
  const store = new AppStore(await loadOrCreateProject(projects), projects, (e) => toast(describeSaveError(e), 'warn', 10000));
  window.addEventListener('pagehide', () => void store.flush());

  const initialView = decodeViewHash(location.hash) ?? store.get().lastView;
  if (initialView && DRONE_PROFILES.some((p) => p.id === initialView.profileId)) store.setDroneProfile(initialView.profileId);

  const topbar = new TopBar(ui, store.get().droneProfileId, (id) => {
    store.setDroneProfile(id);
    explore.resetLens();
  });
  const dock = el('div', 'dock');
  const filmSlot = el('div');
  const timeSlot = el('div');
  dock.append(filmSlot, timeSlot);
  ui.append(dock);

  const timePanel = new TimePanel(
    timeSlot,
    (instant) => {
      setSceneTime(viewer, instant);
      store.setDateTime(instant);
    },
    initialView ? new Date(initialView.time) : new Date(store.get().dateTime),
  );

  const syncView = debounce((v: ViewState) => {
    history.replaceState(null, '', encodeViewHash(v));
    store.setLastView(v);
  }, 1000);

  const capture = async () => {
    try {
      store.addShot(await explore.captureShot());
      stage.classList.remove('flash');
      void stage.offsetWidth; // restart the flash animation
      stage.classList.add('flash');
    } catch (e) {
      toast(`收藏失敗:${(e as Error).message}`, 'warn');
    }
  };

  const explore: ExploreMode = new ExploreMode({
    viewer,
    stage,
    store,
    getInstant: () => timePanel.getInstant(),
    onViewChange: (v) => syncView(v),
    onLocationChange: (lat, lon, keep) => timePanel.setLocation(lat, lon, keep),
    onStatus: ({ lensLabel, aspect }) => topbar.setLens(`${lensLabel} · ${aspect}`),
    onNotice: (m) => toast(m, 'warn', 6000),
    onCaptureKey: () => void capture(),
  });

  const gotoShot = (shot: Shot) => {
    if (shot.profileId !== store.get().droneProfileId && DRONE_PROFILES.some((p) => p.id === shot.profileId)) {
      store.setDroneProfile(shot.profileId);
      topbar.setProfile(shot.profileId);
    }
    explore.applyView(shot);
    timePanel.setInstant(new Date(shot.time));
  };

  const filmstrip = new Filmstrip(filmSlot, {
    onCapture: () => void capture(),
    onSelect: gotoShot,
    onDelete: (id) => store.removeShot(id),
  });
  filmstrip.render(store.get().shots);
  store.subscribe((p) => filmstrip.render(p.shots));

  new SearchBar(topbar.searchSlot, env.googleKey, async (r) => {
    await explore.teleport(r.lat, r.lon);
    toast(`已前往:${r.label}`);
  });

  topbar.shareButton.addEventListener('click', async () => {
    syncView.flush();
    topbar.shareButton.blur();
    try {
      await navigator.clipboard.writeText(location.href);
      toast('已複製分享連結');
    } catch {
      toast(`請手動複製網址:${location.href}`, 'warn', 10000);
    }
  });

  await explore.start(initialView);
}

void main();
```

- [ ] **Step 5: 型別檢查與瀏覽器驗證**

Run: `npx vitest run && npm run typecheck` → Expected: 全部通過、無錯誤
Run: `npm run dev`
1. 按 F → 畫面閃白一下,膠卷列出現縮圖(縮圖中沒有 HUD 文字)。點 ⭐ 同樣可收藏。
2. 飛到別處、把時間拖到別的時刻,再點剛才的縮圖 → 回到完全相同的位置、角度、鏡頭、比例與時間(陰影一致)。
3. 在 Air 3 的 70mm 鏡頭下收藏,切回 Mini 4 Pro 後點該縮圖 → 機型自動切回 Air 3、鏡頭為 70mm。
4. 點 × 刪除收藏;重新整理頁面後,收藏清單仍在(已存檔)。
5. 點「複製分享連結」→ 出現提示;在無痕視窗貼上 → 回到同一視角與時間(無痕視窗沒有收藏清單是正常的)。
6. 剛點過縮圖或按鈕後,直接按 W 與方向鍵 → 無人機照常飛行(焦點不會卡在按鈕上)。
7. 模擬儲存空間已滿:在 DevTools console 執行 `for (let i = 0; i < 1000; i++) localStorage.setItem('fill' + i, 'x'.repeat(10000))`,再按 F 收藏 → 出現「本機儲存空間已滿」提示。驗證後執行 `for (let i = 0; i < 1000; i++) localStorage.removeItem('fill' + i)` 清除。

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: capture favourite views into a persisted filmstrip and share view links

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 13: README 與端到端驗收

**Files:**
- Create: `README.md`

- [ ] **Step 1: README**

`README.md`:
````markdown
# 空拍預演

起飛前,在寫實 3D 城市裡依機型畫角飛一遍,並依拍攝地的當地時間預覽日照與陰影。

## 快速開始

```bash
npm install
cp .env.example .env.local   # 填入金鑰
npm run dev
```

### 取得 Google 金鑰

1. 在 Google Cloud Console 建立專案並綁定帳單(個人用量通常在免費額度內)。
2. 啟用 **Map Tiles API**(3D 場景必要)與 **Geocoding API**(地址搜尋,選用)。
3. 建立 API key,並在「應用程式限制」設定 HTTP referrer,例如 `http://localhost:5173/*`;另外設定每日配額上限。
4. 把 key 填入 `.env.local` 的 `VITE_GOOGLE_MAPS_KEY`。這個 key 會打包進前端,所以一定要設定 referrer 限制。

選用:在 `VITE_CESIUM_ION_TOKEN` 填入 Cesium ion token,Google 載入失敗時會改用 OSM 建物 + 世界地形。

## 操作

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

鍵盤配置與 DJI 美國手(Mode 2)相同:WASD 就是左搖桿、方向鍵就是右搖桿。也支援標準遊戲手把(同樣配置,LB/RB 控制雲台)。

## 準確度

預覽僅供參考:3D 模型有數公尺誤差,樹木與新建物可能缺漏,陰影只計算幾何、不含雲量。起飛前請確認當地法規與禁航區。

## 開發

```bash
npm test          # 單元測試
npm run typecheck
npm run build
```

架構與規格:`docs/superpowers/specs/2026-09-30-drone-planner-design.md`
````

- [ ] **Step 2: 全部自動檢查**

Run: `npm test` → Expected: 全部通過
Run: `npm run typecheck` → Expected: 無錯誤
Run: `npm run build` → Expected: 建置成功,`dist/cesiumStatic/Workers` 存在(來自 `public/`)

- [ ] **Step 3: 端到端驗收(內建瀏覽器)**

`npm run preview`(建置版本)後依序:
1. 清空 localStorage 與網址 hash → 開啟 → 台北 101 周邊懸停、Google 歸屬可見。
2. 把時間拖到當天黃金時刻 → 陰影拉長、場景偏暖。
3. 搜尋 `35.6586, 139.7454` → 時區變成 Asia/Tokyo,當地時刻不變。
4. 飛到喜歡的角度,按 F 收藏 3 個畫面 → 重新整理後仍在,點選可精確回到原畫面。
5. 複製分享連結,在另一個分頁開啟 → 同一視角與時間。
6. 截圖存檔,附在交付說明中。

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "docs: README with key setup, controls and accuracy notes

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
