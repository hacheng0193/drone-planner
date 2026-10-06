# 手把自訂按鍵對應(Gamepad Remapping)

## Context
目前手把對應寫死在 `gamepadToInput`([src/modes/explore/input.ts](src/modes/explore/input.ts)):DJI Mode 2,軸 0/1/2/3 + LB/RB 雲台,且手把按鍵無法觸發任何動作(拍照、切鏡頭…)。非標準手把(軸編號不同)或想用 Mode 1 的使用者無法正常飛。
目標:使用者可依序(精靈式)設定每個飛行軸與動作按鍵,依手把型號(`Gamepad.id`)分開保存於 localStorage;未設定的手把沿用預設 Mode 2。鍵盤不在此次範圍。

已決定:只做手把(A)、依型號分開保存、入口放在「⌨ 操作說明」面板內。分支:`feat/custom-control-mapping`(已建立)。

## Design

### 1. 對應資料模型 — 新檔 `src/modes/explore/gamepadMapping.ts`(純函式,可單測)
```ts
type AxisControl = 'forward' | 'right' | 'up' | 'yaw' | 'gimbal';   // = ControlInput 的 key
type ActionCode = 'KeyF'|'KeyC'|'KeyL'|'KeyV'|'KeyG'|'KeyM'|'KeyI'; // 沿用 ExploreMode.onAction 的 code
type AxisBinding =
  | { kind: 'axis'; index: number; invert: boolean }
  | { kind: 'buttons'; positive: number; negative: number }
  | { kind: 'none' };
interface GamepadMapping { version: 1; axes: Record<AxisControl, AxisBinding>; actions: Partial<Record<ActionCode, number>>; }
```
- `DEFAULT_MAPPING`:等同現行行為(yaw=axis0、up=axis1 invert、right=axis2、forward=axis3 invert、gimbal=buttons 5/4,actions 空)。
- `mappingToInput(mapping, axes, buttons, deadzone)`:取代 `gamepadToInput` 的寫死邏輯;`applyDeadzone` 與 `-0` 處理搬過來或從 input.ts 匯出共用。`gamepadToInput` 改為 `mappingToInput(DEFAULT_MAPPING, …)`,既有測試應不變即通過(作為回歸保護)。
- `pressedEdges(prev: boolean[], buttons)`:回傳本幀剛按下的按鍵 index,用於動作觸發(只觸發邊緣,不重複)。
- `parseMapping(json)`:驗證/容錯,壞資料回傳 null。

### 2. 保存 — 新檔 `src/modes/explore/gamepadMappingStore.ts`
- key:`dp:gamepadMap:<Gamepad.id>`;沿用 [sourcePreference.ts](src/ui/sourcePreference.ts) 的 try/catch 模式、傳入 `Pick<Storage,...>` 以便測試。
- `readMapping(storage, padId) → GamepadMapping` (無或壞資料 → DEFAULT)、`writeMapping`、`resetMapping`。
- storage 由 main.ts 已有的 `resolveStorage(() => window.localStorage)` 結果傳入。

### 3. 輪詢與動作 — 改寫 [gamepad.ts](src/modes/explore/gamepad.ts)
- `class GamepadController { constructor(storage, onAction) ; poll(): ControlInput; suspend(on) }`
  - 找第一支 connected 手把;依 `pad.id` 快取對應(切換手把或設定儲存後失效重讀)。
  - 計算 input + 偵測按鍵邊緣 → `onAction(code)`。
  - 設定精靈開啟時 `suspend(true)`:回傳 NO_INPUT、不觸發動作,避免設定時飛機亂飛。
- [ExploreMode.ts](src/modes/explore/ExploreMode.ts):`pollGamepadInput()` 改成 `this.gamepad.poll()`,建構時傳入 `(code)=>this.onAction(code)`;ExploreOptions 加 `storage`。並對外暴露 `gamepad` 給設定 UI(或由 main.ts 建立後注入)。

### 4. 設定精靈 — 新檔 `src/ui/gamepadSetup.ts`(`<dialog>`,仿 [projectManager.ts](src/ui/projectManager.ts))
- 未偵測到手把:顯示「請連接手把並按任一鍵」(Gamepad API 需使用者先按鍵才會出現),監聽 `gamepadconnected` / rAF 輪詢。
- 顯示手把名稱、目前對應總覽,按鈕:「開始逐項設定」「恢復預設」「關閉」。
- 逐項步驟(順序:上升、右轉、前進、右移、雲台上仰,然後 7 個動作):
  - 軸步驟提示「把控制『上升』的搖桿推到底」。開始時記錄各軸靜止基準;偵測任一軸偏離基準 > 0.6 → 綁定 `axis`,`invert` 由偏移正負號決定;等回中(< 0.2)後進下一步。若偵測到按鍵按下 → 視為按鍵型,記為 positive 並追加一步「請按『反方向』的按鍵」→ `buttons`。
  - 動作步驟提示「按下要用來『收藏畫面』的按鍵」→ 記錄按鍵 index;已被其他項目使用的按鍵會從舊項目移除(避免衝突)。
  - 每步都有「略過」(保留原值)與「清除」(設為 none/未綁定);Esc/取消 = 不儲存。
  - 完成 → `writeMapping` 並通知 GamepadController 重讀。
- 精靈的偵測邏輯拆成純函式 `detectAxisInput(baseline, axes, buttons)` 放在 gamepadMapping.ts,方便單測;dialog 只負責 rAF 與 DOM。

### 5. 操作說明面板 — [controlsHelp.ts](src/ui/controlsHelp.ts)
- 面板底部加「🎮 手把設定」按鈕 → 開啟精靈(ControlsHelp 建構時接受 `onOpenGamepadSetup` callback,由 topbar/main 連接)。
- 「手把」那一列的說明改為依目前對應動態產生(預設時維持原文字;自訂時顯示「已自訂」)。

### 6. i18n
[zh-Hant.ts](src/i18n/zh-Hant.ts) 與 [en.ts](src/i18n/en.ts) 新增 `gamepad.*` 文案(標題、各步驟提示、略過/清除/恢復預設、未偵測到手把等);[tests/i18n.test.ts](tests/i18n.test.ts) 會檢查兩邊 key 一致。

### 7. Spec 文件
依 brainstorming 流程把本設計存為 `docs/superpowers/specs/2026-10-06-gamepad-remapping-design.md` 並 commit。

## 檔案
- 新增:`src/modes/explore/gamepadMapping.ts`、`src/modes/explore/gamepadMappingStore.ts`、`src/ui/gamepadSetup.ts`、對應 tests
- 修改:`src/modes/explore/gamepad.ts`、`input.ts`、`ExploreMode.ts`、`src/ui/controlsHelp.ts`、`src/ui/topbar.ts`、`src/main.ts`、i18n 兩檔、`src/styles.css`

## Verification
- TDD(vitest):
  - `tests/modes/explore/gamepadMapping.test.ts`:DEFAULT 等同舊行為、axis invert、buttons 型、none、deadzone、邊緣偵測、`detectAxisInput`(軸正負、按鍵、雜訊不觸發)、`parseMapping` 容錯。
  - `gamepadMappingStore.test.ts`:依 id 分開、壞 JSON → DEFAULT、storage 丟例外不崩潰(用 tests/helpers/memoryStorage.ts)。
  - `tests/ui/gamepadSetup.test.ts`(happy-dom,mock `navigator.getGamepads`):走完一輪精靈 → 寫入預期對應;取消不寫入;衝突按鍵被移除。
  - 既有 `input.test.ts`、`controlsHelp.test.ts` 保持通過。
- `npm run typecheck && npm test`
- 瀏覽器:`preview_start` 開 dev server,用 javascript_tool 注入假的 `navigator.getGamepads` 模擬手把,走一次精靈、確認重新整理後設定仍在、自訂按鍵可觸發拍照/切鏡頭;截圖附證。
