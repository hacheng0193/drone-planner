import 'cesium/Build/Cesium/Widgets/widgets.css';
import './styles.css';
import { inject } from '@vercel/analytics';
import { createViewer, setSceneTime } from './engine/scene';
import { hasWebGL2 } from './engine/support';
import { detectLang, getLang, readLang, setLang, t, writeLang } from './i18n';
import { DEFAULT_START, ExploreMode } from './modes/explore/ExploreMode';
import { DRONE_PROFILES } from './profiles/drones';
import { GoogleIonSource } from './sources/googleIonSource';
// [Google 直連停用] 暫時只用 Google(ion);要恢復時取消本檔所有標記為「Google 直連停用」的註解。
// import { GoogleSource } from './sources/googleSource';
import { OsmSource } from './sources/osmSource';
import { describeFallback, loadBestSource, NoSceneSourceError, type SceneSource } from './sources/SceneSource';
import { describeSourceError, sourceStatuses, type SourceDescriptor } from './sources/sourceStatus';
import { AppStore, describeSaveError } from './state/appStore';
import { loadOrCreateProject } from './state/bootstrap';
import type { ViewState } from './state/project';
import { nearestNeighborShots } from './engine/shot';
import type { PlanMode } from './modes/plan/PlanMode';
import { ProjectManager } from './ui/projectManager';
import { GamepadSetup } from './ui/gamepadSetup';
import { isDefaultMapping } from './modes/explore/gamepadMapping';
import { decodeViewHash, encodeViewHash } from './state/urlState';
import { LocalProjectStore } from './storage/LocalProjectStore';
import { readFlag, resolveStorage, writeFlag } from './storage/safeStorage';
import { Filmstrip } from './ui/filmstrip';
import type { Minimap, MinimapTelemetry } from './ui/minimap/Minimap';
import { OSM_TILES, type MinimapTiles } from './ui/minimap/tiles';
// [Google 直連停用]
// import { createGoogleTiles } from './ui/minimap/tiles';
import { SearchBar } from './ui/searchBar';
import { Splash } from './ui/splash';
import { markWelcomeSeen, shouldShowWelcome, Welcome } from './ui/welcome';
import { isTouchDevice } from './modes/explore/touchControls';
import { COLLAPSED_BOTTOM, CHROME } from './ui/layout';
import { orderByPreference, readPreferredSource, writePreferredSource } from './ui/sourcePreference';
import { TimePanel } from './ui/timePanel';
import { showFatal, toast } from './ui/toast';
import { TopBar } from './ui/topbar';
import { FlightFullscreen } from './ui/fullscreen';
import { throttle } from './util/throttle';
import { LatestOnly } from './util/latestOnly';
import { el } from './util/dom';
import { isRenderMode } from './render/settle';

const env = {
  googleKey: import.meta.env.VITE_GOOGLE_MAPS_KEY?.trim() || undefined,
  ionToken: import.meta.env.VITE_CESIUM_ION_TOKEN?.trim() || undefined,
};

// Built on demand: the labels depend on the UI language, which is only known after startup.
function sourceDescriptors(): SourceDescriptor[] {
  const missingIon = env.ionToken ? undefined : t('source.missingIon');
  return [
    // [Google 直連停用]
    // { id: 'google', label: 'Google 寫實', missingReason: env.googleKey ? undefined : '未設定 VITE_GOOGLE_MAPS_KEY(.env.local)' },
    { id: 'google-ion', label: t('source.googleIonShort'), missingReason: missingIon },
    { id: 'osm', label: t('source.osmShort'), missingReason: missingIon },
  ];
}

function buildSources(preferred: string | null): SceneSource[] {
  let tileErrorShown = false;
  const onTileError = () => {
    if (tileErrorShown) return;
    tileErrorShown = true;
    toast(t('tile.error'), 'warn', 8000);
  };
  const sources: SceneSource[] = [];
  // [Google 直連停用]
  // if (env.googleKey) sources.push(new GoogleSource(env.googleKey, onTileError));
  if (env.ionToken) sources.push(new GoogleIonSource(env.ionToken, onTileError), new OsmSource(env.ionToken));
  return orderByPreference(sources, preferred);
}

const describeFailures = (errors: Record<string, unknown>): Record<string, string> =>
  Object.fromEntries(Object.entries(errors).map(([id, e]) => [id, describeSourceError(e)]));

function describeUnavailable(failures: Record<string, string>): string {
  return sourceStatuses(sourceDescriptors(), null, failures)
    .map((s) => `${s.label}:${s.reason ?? t('source.notTried')}`)
    .join(t('sep'));
}

const nextPaint = () => new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve)));

const SHADOWS_KEY = 'dp:shadows';

async function main(): Promise<void> {
  const render = isRenderMode(location.search);
  // Initialize Vercel Web Analytics (not for scripted frame capture)
  if (!render) inject();

  // Site storage can be blocked (privacy settings); fall back to memory instead of failing to start.
  const { storage, persistent } = resolveStorage(() => window.localStorage);
  const storedLang = readLang(storage);
  setLang(storedLang ?? detectLang());
  if (!hasWebGL2()) {
    showFatal(t('fatal.noWebgl.title'), t('fatal.noWebgl.detail'));
    return;
  }
  const stage = document.getElementById('stage')!;
  const overlay = document.getElementById('flight-overlay')!;
  const ui = document.getElementById('ui')!;

  // First visit: let the visitor pick a language while the 3D scene loads in the background.
  // Nothing user-facing is built until they have, so every string comes out in their language.
  const splash = storedLang || render ? null : new Splash();
  const languageChosen = splash
    ? splash.chooseLanguage().then((lang) => {
        setLang(lang);
        writeLang(storage, lang);
        splash.showLoading();
      })
    : Promise.resolve();
  if (splash) await nextPaint();

  const viewer = createViewer(stage);
  viewer.shadows = readFlag(storage, SHADOWS_KEY, false);
  if (import.meta.env.DEV) (window as unknown as { __viewer: unknown }).__viewer = viewer;
  let loaded: Awaited<ReturnType<typeof loadBestSource>>;
  try {
    loaded = await loadBestSource(viewer, buildSources(readPreferredSource(storage)));
  } catch (e) {
    await languageChosen;
    const failures = e instanceof NoSceneSourceError ? describeFailures(e.errors) : {};
    showFatal(t('fatal.noScene.title'), t('fatal.noScene.detail', { reasons: describeUnavailable(failures) }));
    return;
  }
  await languageChosen;
  if (render) {
    // A bare canvas for the capture pipeline; none of the interactive app is built.
    const { installRenderMode } = await import('./render/renderMode');
    installRenderMode(viewer);
    return;
  }
  if (!persistent) toast(t('storage.blocked'), 'warn', 10000);
  // Reasons are described only now, so they come out in the chosen language.
  const failures = describeFailures(loaded.errors);
  const fallbackNote = describeFallback(loaded.skipped, loaded.errors, loaded.source);
  if (fallbackNote) toast(fallbackNote, 'warn', 10000);

  const projects = new LocalProjectStore(storage);
  const store = new AppStore(await loadOrCreateProject(projects), projects, (e) => toast(describeSaveError(e), 'warn', 10000));

  // Google Maps content may not be stored (Map Tiles / Cesium Appendix B-2): with a Google source,
  // shots keep only their view parameters and any previously saved thumbnails are removed.
  const googleContent = loaded.source.id.startsWith('google');
  if (googleContent) store.stripThumbnails();

  const initialView = decodeViewHash(location.hash) ?? store.get().lastView;
  let planning = false;
  let applyingShot = false;
  let plan: PlanMode | null = null;
  if (initialView && DRONE_PROFILES.some((p) => p.id === initialView.profileId)) store.setDroneProfile(initialView.profileId);

  const topbar = new TopBar(
    ui,
    store.get().droneProfileId,
    (id) => {
      store.setDroneProfile(id);
      explore.resetLens();
      if (planning && plan?.panel.selected) {
        const p = DRONE_PROFILES.find(p => p.id === id)!;
        store.updateShot(plan.panel.selected.id, { profileId: id, lensIndex: 0,
          pitch: Math.min(p.gimbalPitchRange[1], Math.max(p.gimbalPitchRange[0], plan.panel.selected.pitch)) });
      }
    },
    (lang) => {
      writeLang(storage, lang);
      persistView();
      location.reload();
    },
  );
  topbar.setSources(
    sourceStatuses(sourceDescriptors(), loaded.source.id, failures),
    (id) => {
      writePreferredSource(storage, id);
      persistView();
      location.reload();
    },
    (s) => toast(t('source.unusable', { label: s.label, reason: s.reason ?? t('source.unknownReason') }), 'warn', 8000),
  );
  const touch = isTouchDevice();
  document.body.classList.toggle('touch', touch);
  const dock = el('div', 'dock');
  dock.id = 'flight-dock';
  const filmSlot = el('div');
  const timeSlot = el('div');
  dock.append(filmSlot, timeSlot);
  ui.append(dock);

  const timePanel = new TimePanel(
    timeSlot,
    (instant) => {
      setSceneTime(viewer, instant);
      store.setDateTime(instant);
      if (planning && !applyingShot && plan?.panel.selected && plan.panel.selected.time !== instant.toISOString()) {
        store.updateShot(plan.panel.selected.id, { time: instant.toISOString() });
      }
    },
    initialView ? new Date(initialView.time) : new Date(store.get().dateTime),
    initialView ?? DEFAULT_START,
    {
      enabled: viewer.shadows,
      onChange: (enabled) => {
        viewer.shadows = enabled;
        viewer.scene.requestRender();
        writeFlag(storage, SHADOWS_KEY, enabled);
      },
    },
  );

  // The hash is cheap to update while flying; the stored lastView (which re-saves the whole
  // project) is written only when leaving the page.
  const syncView = throttle((v: ViewState) => history.replaceState(null, '', encodeViewHash(v)), 1000);
  const persistView = () => {
    syncView.flush();
    store.setLastView(planning ? plan?.panel.selected ?? explore.currentView() : explore.currentView());
    void store.flush();
  };
  window.addEventListener('pagehide', persistView);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) persistView();
  });

  // The 2D map comes from the same provider as the 3D scene (Google ToS: no Google content on non-Google maps).
  let minimap: Minimap | null = null;
  let latestTelemetry: MinimapTelemetry | null = null;

  const capture = async () => {
    if (planning) { plan?.addFromCamera(); return; }
    const projectId = store.get().id;
    try {
      const shot = await explore.captureShot(!googleContent);
      if (planning || store.get().id !== projectId) return;
      store.addShot(shot);
      stage.classList.remove('flash');
      void stage.offsetWidth; // restart the flash animation
      stage.classList.add('flash');
    } catch (e) {
      toast(t('capture.failed', { message: (e as Error).message }), 'warn');
    }
  };

  const explore: ExploreMode = new ExploreMode({
    viewer,
    stage,
    overlay,
    store,
    getInstant: () => timePanel.getInstant(),
    onViewChange: (v) => { syncView(v); if (planning) plan?.onView(v); },
    onLocationChange: (lat, lon, keep) => timePanel.setLocation(lat, lon, keep),
    onStatus: ({ lensLabel, aspect }) => topbar.setLens(`${lensLabel} · ${aspect}`),
    onNotice: (m) => toast(m, 'warn', 6000),
    onCaptureKey: () => void capture(),
    onTelemetry: (t) => { latestTelemetry = t; minimap?.update(t); },
    onToggleMinimap: () => minimap?.toggle(),
    storage,
    touch,
  });

  {
    // Open the time/shot drawer only when needed, giving its height back to the camera.
    let collapsed = true;
    const toggle = topbar.dockButton;
    const applyDock = () => {
      dock.classList.toggle('collapsed', collapsed);
      toggle.textContent = collapsed ? '◷' : '×';
      toggle.setAttribute('aria-expanded', String(!collapsed));
      explore.setChromeBottom(collapsed ? COLLAPSED_BOTTOM : CHROME.bottom);
    };
    toggle.addEventListener('click', () => {
      collapsed = !collapsed;
      applyDock();
      toggle.blur();
    });
    applyDock();
  }
  new FlightFullscreen(document.getElementById('app')!, overlay, () => explore.layout());

  const gotoShot = (shot: ViewState) => {
    if (shot.profileId !== store.get().droneProfileId && DRONE_PROFILES.some((p) => p.id === shot.profileId)) {
      store.setDroneProfile(shot.profileId);
      topbar.setProfile(shot.profileId);
    }
    applyingShot = true;
    try {
      explore.applyView(shot);
      timePanel.setInstant(new Date(shot.time));
    } finally { applyingShot = false; }
  };

  let planLoading: Promise<PlanMode> | null = null;
  const planEntry = new LatestOnly();
  const ensurePlan = (): Promise<PlanMode> => {
    if (plan) return Promise.resolve(plan);
    if (!planLoading) planLoading = import('./modes/plan/PlanMode').then(({ PlanMode }) => {
      plan = new PlanMode({
        parent: ui, viewer, stage, store,
        source: () => buildSources(loaded.source.id).find(s => s.id === loaded.source.id)!,
        onSelect: gotoShot,
        onError: (e) => toast(e instanceof Error ? e.message : String(e), 'warn', 10000),
        camera: {
          setArea: (area) => explore.setArea(area),
          setFlying: (on) => explore.setActive(on),
          capture: () => explore.captureShot(!googleContent),
          pose: () => explore.currentView(),
        },
      });
      return plan;
    }).catch((e: unknown) => { planLoading = null; throw e; });
    return planLoading;
  };
  const setPlanning = (active: boolean) => {
    if (!active) planEntry.cancel();
    if (active && !plan) {
      const op = planEntry.begin();
      topbar.modeButton.disabled = true;
      void ensurePlan().then(() => {
        if (op.isCurrent()) setPlanning(true);
      }).catch((e: unknown) => {
        if (op.isCurrent()) toast(e instanceof Error ? e.message : String(e), 'warn', 10000);
      }).finally(() => {
        if (op.isCurrent()) topbar.modeButton.disabled = false;
        op.end();
      });
      return;
    }
    if (active === planning) return;
    planning = active;
    document.body.classList.toggle('planning', active);
    // Planning keeps the flight camera: it decides where it sits and when flying is paused.
    plan?.setActive(active);
    if (!active) explore.setActive(true);
    topbar.modeButton.textContent = t(active ? 'mode.explore' : 'mode.plan');
    topbar.modeButton.setAttribute('aria-pressed', String(active));
    if (!active && plan?.panel.selected) gotoShot(plan.panel.selected);
  };
  topbar.modeButton.addEventListener('click', () => setPlanning(!planning));

  const projectManager = new ProjectManager(ui, store, projects, {
    allowThumbnails: !googleContent,
    beforeSwitch: () => {
      store.setLastView(planning ? plan?.panel.selected ?? explore.currentView() : explore.currentView());
    },
    onOpened: (project) => {
      setPlanning(false);
      topbar.setProfile(project.droneProfileId);
      explore.resetLens();
      if (project.lastView) gotoShot(project.lastView);
      else if (project.shots[0]) gotoShot(project.shots[0]);
      else {
        timePanel.setInstant(new Date(project.dateTime));
        void explore.teleport(DEFAULT_START.lat, DEFAULT_START.lon);
      }
    },
  });
  topbar.projectsButton.addEventListener('click', () => projectManager.show());
  const gamepadSetup = new GamepadSetup(ui, explore.gamepad, storage);
  topbar.controlsHelp.addGamepadSetup(() => gamepadSetup.show(), () => {
    const mapping = explore.gamepad.mapping();
    return mapping !== null && !isDefaultMapping(mapping);
  });

  const filmstrip = new Filmstrip(filmSlot, {
    onCapture: () => void capture(),
    onSelect: (shot) => planning ? plan?.select(shot) : gotoShot(shot),
    onDelete: (id) => store.removeShot(id),
    onPlan: () => {
      store.reorderShots(nearestNeighborShots(store.get().shots).map(s => s.id));
      setPlanning(true);
    },
  });
  filmstrip.render(store.get().shots);
  store.subscribe((p) => filmstrip.render(p.shots));

  new SearchBar(topbar.searchSlot, env.googleKey, async (r) => {
    setPlanning(false);
    await explore.teleport(r.lat, r.lon);
    toast(t('search.arrived', { label: r.label }));
  });

  topbar.shareButton.addEventListener('click', async () => {
    syncView.flush();
    if (planning && plan?.panel.selected) history.replaceState(null, '', encodeViewHash(plan.panel.selected));
    topbar.shareButton.blur();
    try {
      await navigator.clipboard.writeText(location.href);
      toast(t('share.copied'));
    } catch {
      toast(t('share.manual', { url: location.href }), 'warn', 10000);
    }
  });

  const welcome = new Welcome(ui, {
    onPickPlace: (place) => {
      setPlanning(false);
      const label = getLang() === 'en' ? place.en : place.zh;
      void explore.teleport(place.lat, place.lon).then(() => toast(t('search.arrived', { label })));
    },
    onOpenControls: () => topbar.controlsHelp.open(),
    onClose: () => markWelcomeSeen(storage),
  });
  topbar.welcomeButton.addEventListener('click', () => {
    topbar.welcomeButton.blur();
    welcome.show();
  });

  await explore.start(initialView);
  // Keep the loading state until a safe drone height is known and its first frame is drawn.
  await nextPaint();
  splash?.dismiss();
  if (shouldShowWelcome(storage, location.hash)) welcome.show();

  // The 2D provider may take additional network round trips; it does not gate the 3D camera.
  void (async () => {
    const tiles: MinimapTiles | null = loaded.source.id === 'google-ion'
      ? await import('./ui/minimap/googleIonTiles').then(({ createGoogleIonTiles }) => createGoogleIonTiles()).catch((e: unknown) => {
          toast(t('minimap.googleFailed', { reason: describeSourceError(e) }), 'warn', 8000);
          return null;
        })
      : OSM_TILES;
    if (!tiles) return;
    const { Minimap } = await import('./ui/minimap/Minimap');
    minimap = new Minimap(overlay, tiles, (lat, lon) => {
      void explore.teleport(lat, lon).then(() => toast(t('minimap.takeoffChanged')));
    });
    if (touch) minimap.toggle();
    if (latestTelemetry) minimap.update(latestTelemetry);
  })().catch((e: unknown) => {
    toast(t('minimap.googleFailed', { reason: describeSourceError(e) }), 'warn', 8000);
  });
}

void main();
