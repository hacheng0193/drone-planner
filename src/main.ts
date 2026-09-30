import 'cesium/Build/Cesium/Widgets/widgets.css';
import './styles.css';
import { inject } from '@vercel/analytics';
import { createViewer, setSceneTime } from './engine/scene';
import { hasWebGL2 } from './engine/support';
import { DEFAULT_START, ExploreMode } from './modes/explore/ExploreMode';
import { DRONE_PROFILES } from './profiles/drones';
import { GoogleIonSource } from './sources/googleIonSource';
// [Google 直連停用] 暫時只用 Google(ion);要恢復時取消本檔所有標記為「Google 直連停用」的註解。
// import { GoogleSource } from './sources/googleSource';
import { OsmSource } from './sources/osmSource';
import { loadBestSource, NoSceneSourceError, type SceneSource } from './sources/SceneSource';
import { describeSourceError, sourceStatuses, type SourceDescriptor } from './sources/sourceStatus';
import { AppStore, describeSaveError } from './state/appStore';
import { loadOrCreateProject } from './state/bootstrap';
import type { Shot, ViewState } from './state/project';
import { decodeViewHash, encodeViewHash } from './state/urlState';
import { LocalProjectStore } from './storage/LocalProjectStore';
import { readFlag, resolveStorage, writeFlag } from './storage/safeStorage';
import { Filmstrip } from './ui/filmstrip';
import { Minimap } from './ui/minimap/Minimap';
import { createGoogleIonTiles } from './ui/minimap/googleIonTiles';
import { OSM_TILES, type MinimapTiles } from './ui/minimap/tiles';
// [Google 直連停用]
// import { createGoogleTiles } from './ui/minimap/tiles';
import { SearchBar } from './ui/searchBar';
import { orderByPreference, readPreferredSource, writePreferredSource } from './ui/sourcePreference';
import { TimePanel } from './ui/timePanel';
import { showFatal, toast } from './ui/toast';
import { TopBar } from './ui/topbar';
import { throttle } from './util/throttle';
import { el } from './util/dom';

const env = {
  googleKey: import.meta.env.VITE_GOOGLE_MAPS_KEY?.trim() || undefined,
  ionToken: import.meta.env.VITE_CESIUM_ION_TOKEN?.trim() || undefined,
};

const SOURCE_DESCRIPTORS: SourceDescriptor[] = [
  // [Google 直連停用]
  // { id: 'google', label: 'Google 寫實', missingReason: env.googleKey ? undefined : '未設定 VITE_GOOGLE_MAPS_KEY(.env.local)' },
  { id: 'google-ion', label: 'Google(ion)', missingReason: env.ionToken ? undefined : '未設定 VITE_CESIUM_ION_TOKEN(.env.local)' },
  { id: 'osm', label: 'Cesium OSM', missingReason: env.ionToken ? undefined : '未設定 VITE_CESIUM_ION_TOKEN(.env.local)' },
];

function buildSources(preferred: string | null): SceneSource[] {
  let tileErrorShown = false;
  const onTileError = () => {
    if (tileErrorShown) return;
    tileErrorShown = true;
    toast('部分 3D 圖磚載入失敗(可能是 API 配額或網路問題)', 'warn', 8000);
  };
  const sources: SceneSource[] = [];
  // [Google 直連停用]
  // if (env.googleKey) sources.push(new GoogleSource(env.googleKey, onTileError));
  if (env.ionToken) sources.push(new GoogleIonSource(env.ionToken, onTileError), new OsmSource(env.ionToken));
  return orderByPreference(sources, preferred);
}

function describeUnavailable(failures: Record<string, string>): string {
  return sourceStatuses(SOURCE_DESCRIPTORS, null, failures)
    .map((s) => `${s.label}:${s.reason ?? '未嘗試'}`)
    .join(';');
}

const SHADOWS_KEY = 'dp:shadows';

async function main(): Promise<void> {
  // Initialize Vercel Web Analytics
  inject();

  if (!hasWebGL2()) {
    showFatal('此瀏覽器不支援 WebGL2', '請使用最新版 Chrome、Edge、Safari 或 Firefox,並確認已開啟硬體加速。');
    return;
  }
  const stage = document.getElementById('stage')!;
  const ui = document.getElementById('ui')!;
  // Site storage can be blocked (privacy settings); fall back to memory instead of failing to start.
  const { storage, persistent } = resolveStorage(() => window.localStorage);
  if (!persistent) toast('瀏覽器封鎖了網站儲存空間:收藏與設定只會保留到關閉分頁為止', 'warn', 10000);

  const viewer = createViewer(stage);
  viewer.shadows = readFlag(storage, SHADOWS_KEY, true);
  if (import.meta.env.DEV) (window as unknown as { __viewer: unknown }).__viewer = viewer;
  let loaded: Awaited<ReturnType<typeof loadBestSource>>;
  try {
    loaded = await loadBestSource(viewer, buildSources(readPreferredSource(storage)), (m) => toast(m, 'warn', 10000));
  } catch (e) {
    const failures = e instanceof NoSceneSourceError ? e.failures : {};
    showFatal('無法載入 3D 場景', `${describeUnavailable(failures)}。請依 README 設定 .env.local 並重新啟動開發伺服器。`);
    return;
  }

  const projects = new LocalProjectStore(storage);
  const store = new AppStore(await loadOrCreateProject(projects), projects, (e) => toast(describeSaveError(e), 'warn', 10000));

  // Google Maps content may not be stored (Map Tiles / Cesium Appendix B-2): with a Google source,
  // shots keep only their view parameters and any previously saved thumbnails are removed.
  const googleContent = loaded.source.id.startsWith('google');
  if (googleContent) store.stripThumbnails();

  const initialView = decodeViewHash(location.hash) ?? store.get().lastView;
  if (initialView && DRONE_PROFILES.some((p) => p.id === initialView.profileId)) store.setDroneProfile(initialView.profileId);

  const topbar = new TopBar(ui, store.get().droneProfileId, (id) => {
    store.setDroneProfile(id);
    explore.resetLens();
  });
  topbar.setSources(
    sourceStatuses(SOURCE_DESCRIPTORS, loaded.source.id, loaded.failures),
    (id) => {
      writePreferredSource(storage, id);
      persistView();
      location.reload();
    },
    (s) => toast(`「${s.label}」無法使用:${s.reason ?? '未知原因'}`, 'warn', 8000),
  );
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
    initialView ?? DEFAULT_START,
    {
      enabled: viewer.shadows,
      onChange: (enabled) => {
        viewer.shadows = enabled;
        writeFlag(storage, SHADOWS_KEY, enabled);
      },
    },
  );

  // The hash is cheap to update while flying; the stored lastView (which re-saves the whole
  // project) is written only when leaving the page.
  const syncView = throttle((v: ViewState) => history.replaceState(null, '', encodeViewHash(v)), 1000);
  const persistView = () => {
    syncView.flush();
    store.setLastView(explore.currentView());
    void store.flush();
  };
  window.addEventListener('pagehide', persistView);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) persistView();
  });

  // The 2D map comes from the same provider as the 3D scene (Google ToS: no Google content on non-Google maps).
  const googleTiles =
    // [Google 直連停用]
    // loaded.source.id === 'google' && env.googleKey
    //   ? createGoogleTiles(env.googleKey)
    //   :
    loaded.source.id === 'google-ion' ? createGoogleIonTiles() : null;
  const minimapTiles: MinimapTiles | null = googleTiles
    ? await googleTiles.catch((e: unknown) => {
        toast(`小地圖無法使用 Google 2D 地圖:${describeSourceError(e)}`, 'warn', 8000);
        return null;
      })
    : OSM_TILES;
  const minimap = minimapTiles
    ? new Minimap(stage, minimapTiles, (lat, lon) => {
        void explore.teleport(lat, lon).then(() => toast('已更換起飛點'));
      })
    : null;

  const capture = async () => {
    try {
      store.addShot(await explore.captureShot(!googleContent));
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
    onTelemetry: (t) => minimap?.update(t),
    onToggleMinimap: () => minimap?.toggle(),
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
