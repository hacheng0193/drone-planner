import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { horizontalDistance, type LonLat } from '../../engine/geo';
import { NavigationRadar } from './NavigationRadar';
import { t } from '../../i18n';
import { el } from '../../util/dom';
import { fovWedge } from './geometry';
import { setIconLabel } from '../icons';
import type { MinimapTiles } from './tiles';

export interface MinimapTelemetry {
  lon: number;
  lat: number;
  heading: number;
  hfovRad: number;
  takeoff: { lon: number; lat: number };
}

const DEFAULT_ZOOM = 16;
const WEDGE_LENGTH_M = 250;

/** North-up 2D map that follows the drone, shows where the camera points, and picks new takeoff spots. */
export class Minimap {
  private readonly root = el('div', 'minimap');
  private readonly map: L.Map;
  private readonly wedge: L.Polygon;
  private readonly takeoff: L.CircleMarker;
  private readonly drone: L.Marker;
  private readonly arrow = el('div', 'minimap-drone');
  private readonly recenter = el('button', 'minimap-recenter');
  private readonly radar: NavigationRadar;
  private readonly route: L.Polyline;
  private readonly destinationPin: L.CircleMarker;
  private readonly distance = el('div', 'navigation-distance');
  private readonly clear = el('button', 'navigation-clear', t('minimap.clearNavigation'));
  private destination: LonLat | 'home' | null = null;
  private following = true;
  private last: MinimapTelemetry | null = null;

  constructor(
    stage: HTMLElement,
    private readonly tiles: MinimapTiles,
    private readonly onPickTakeoff: (lat: number, lon: number) => void,
  ) {
    stage.append(this.root);
    this.radar = new NavigationRadar(stage, tiles, () => this.onToggle(this.toggle()));
    // Keep the wheel for map zoom instead of the gimbal, and clicks off the flight controls.
    L.DomEvent.disableScrollPropagation(this.root);
    L.DomEvent.disableClickPropagation(this.root);

    this.map = L.map(this.root, { zoomControl: true, keyboard: false, attributionControl: true, zoomSnap: 1 }).setView([0, 0], DEFAULT_ZOOM);
    this.map.attributionControl.setPrefix(false);
    (tiles.createLayer?.() ?? L.tileLayer(tiles.url, { maxZoom: tiles.maxZoom, attribution: tiles.attribution })).addTo(this.map);

    this.wedge = L.polygon([], { color: '#4cc2ff', weight: 1, fillOpacity: 0.25, interactive: false }).addTo(this.map);
    this.takeoff = L.circleMarker([0, 0], { radius: 5, color: '#ffd34d', weight: 2, fillOpacity: 0.6, interactive: false }).addTo(this.map);
    this.arrow.innerHTML = '<svg viewBox="-10 -10 20 20"><polygon points="0,-8 6,6 0,2 -6,6"></polygon></svg>';
    this.drone = L.marker([0, 0], { icon: L.divIcon({ className: 'minimap-drone-icon', html: this.arrow, iconSize: [20, 20] }), interactive: false }).addTo(this.map);

    this.route = L.polyline([], { color: '#b85cff', weight: 4, interactive: false }).addTo(this.map);
    this.destinationPin = L.circleMarker([0, 0], { radius: 7, color: '#b85cff', fillColor: '#ead0ff', fillOpacity: 1, interactive: false });
    const navigation = el('div', 'navigation-controls');
    const home = el('button', 'navigation-home', t('minimap.returnHome'));
    home.type = this.clear.type = 'button';
    home.addEventListener('click', () => this.navigate('home'));
    this.clear.disabled = true;
    this.clear.addEventListener('click', () => this.navigate(null));
    navigation.append(this.distance, home, this.clear);
    this.root.append(navigation);
    L.DomEvent.disableClickPropagation(navigation);

    const size = el('button', 'minimap-size');
    size.type = this.recenter.type = 'button';
    setIconLabel(size, 'resize', undefined, 14);
    setIconLabel(this.recenter, 'locate', undefined, 14);
    size.title = t('minimap.size');
    size.setAttribute('aria-label', t('minimap.size'));
    this.recenter.setAttribute('aria-label', t('minimap.recenter'));
    size.addEventListener('click', () => this.toggleSize());
    this.recenter.title = t('minimap.recenter');
    this.recenter.hidden = true;
    this.recenter.addEventListener('click', () => this.follow(true));
    L.DomEvent.disableClickPropagation(size);
    L.DomEvent.disableClickPropagation(this.recenter);
    this.root.append(size, this.recenter);

    // Dragging means "let me look around" — stop snapping back to the drone until asked.
    this.map.on('dragstart', () => this.follow(false));
    this.map.on('click', (e: L.LeafletMouseEvent) => this.promptTakeoff(e.latlng));
    if (tiles.attributionFor) this.map.on('moveend', () => void this.refreshAttribution());
  }

  update(t: MinimapTelemetry): void {
    this.last = t;
    const destination = this.destination === 'home' ? t.takeoff : this.destination;
    const distance = destination ? horizontalDistance(t, destination) : null;
    const label = distance === null ? i18nIdle() : distance <= 10 ? i18nArrived() : `${this.destination === 'home' ? i18nHome() + ' · ' : ''}${distance < 1000 ? Math.round(distance) + ' m' : (distance / 1000).toFixed(1) + ' km'}`;
    this.distance.textContent = label;
    this.radar.update(t, destination, label);
    this.route.setLatLngs(destination ? [[t.lat, t.lon], [destination.lat, destination.lon]] : []);
    if (destination) {
      this.destinationPin.setLatLng([destination.lat, destination.lon]);
      if (!this.map.hasLayer(this.destinationPin)) this.destinationPin.addTo(this.map);
    } else this.destinationPin.remove();
    if (this.root.hidden) return;
    const center: L.LatLngTuple = [t.lat, t.lon];
    if (this.following && !this.map.getCenter().equals(center, 0)) {
      this.map.setView(center, this.map.getZoom(), { animate: false });
    }
    this.drone.setLatLng(center);
    this.arrow.style.transform = `rotate(${t.heading.toFixed(1)}deg)`;
    this.wedge.setLatLngs(fovWedge(t.lon, t.lat, t.heading, t.hfovRad, WEDGE_LENGTH_M));
    this.takeoff.setLatLng([t.takeoff.lat, t.takeoff.lon]);
  }

  /** Shows or hides the map; returns whether it is now showing. */
  /** Called when the map is opened or closed from the radar's own button. */
  onToggle: (open: boolean) => void = () => {};

  toggle(): boolean {
    this.root.hidden = !this.root.hidden;
    if (!this.root.hidden) this.show();
    return !this.root.hidden;
  }

  private show(): void {
    this.root.hidden = false;
    this.map.invalidateSize();
    if (this.last) this.update(this.last);
  }

  private navigate(destination: LonLat | 'home' | null): void {
    this.destination = destination;
    this.clear.disabled = !destination;
    this.follow(true);
  }

  private toggleSize(): void {
    this.root.classList.toggle('large');
    this.map.invalidateSize();
  }

  private follow(on: boolean): void {
    this.following = on;
    this.recenter.hidden = on;
    if (on && this.last) this.update(this.last);
  }

  private promptTakeoff(latlng: L.LatLng): void {
    // Hold the map still while the question is open, otherwise the pin scrolls away.
    this.follow(false);
    const box = el('div', 'takeoff-prompt');
    const confirm = el('button', 'takeoff-confirm', t('minimap.takeoffConfirm'));
    const cancel = el('button', 'takeoff-cancel', t('minimap.takeoffCancel'));
    const navigate = el('button', 'navigation-pick', t('minimap.navigateHere'));
    box.append(el('div', undefined, t('minimap.takeoffQuestion')), el('div', 'takeoff-coords', `${latlng.lat.toFixed(5)}, ${latlng.lng.toFixed(5)}`), navigate, confirm, cancel);
    const popup = L.popup({ closeButton: false, autoPan: true, autoPanPaddingTopLeft: L.point(35, 10), autoPanPaddingBottomRight: L.point(35, 85) }).setLatLng(latlng).setContent(box).openOn(this.map);
    navigate.addEventListener('click', () => {
      this.map.closePopup(popup);
      this.navigate({ lat: latlng.lat, lon: latlng.lng });
    });
    confirm.addEventListener('click', () => {
      this.map.closePopup(popup);
      this.follow(true);
      this.onPickTakeoff(latlng.lat, latlng.lng);
    });
    cancel.addEventListener('click', () => this.map.closePopup(popup));
  }

  private lastAttribution = '';

  private async refreshAttribution(): Promise<void> {
    const b = this.map.getBounds();
    try {
      const text = await this.tiles.attributionFor!({ north: b.getNorth(), south: b.getSouth(), east: b.getEast(), west: b.getWest() }, this.map.getZoom());
      if (text === this.lastAttribution) return;
      this.map.attributionControl.removeAttribution(this.lastAttribution || this.tiles.attribution);
      this.map.attributionControl.addAttribution(text);
      this.lastAttribution = text;
    } catch {
      // Keep the static "Google" credit if the viewport lookup fails.
    }
  }
}

const i18nIdle = () => t('minimap.navigationIdle');
const i18nArrived = () => t('minimap.arrived');
const i18nHome = () => t('minimap.returnHome');
