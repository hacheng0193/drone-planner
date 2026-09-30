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
