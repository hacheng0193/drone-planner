import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { t } from '../../i18n';
import { el } from '../../util/dom';
import { fovWedge } from './geometry';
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
  private readonly recenter = el('button', 'minimap-recenter', '⌖');
  private following = true;
  private last: MinimapTelemetry | null = null;

  constructor(
    stage: HTMLElement,
    private readonly tiles: MinimapTiles,
    private readonly onPickTakeoff: (lat: number, lon: number) => void,
  ) {
    stage.append(this.root);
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

    const size = el('button', 'minimap-size', '⤢');
    size.title = t('minimap.size');
    size.addEventListener('click', () => this.toggleSize());
    this.recenter.title = t('minimap.recenter');
    this.recenter.hidden = true;
    this.recenter.addEventListener('click', () => this.follow(true));
    this.root.append(size, this.recenter);

    // Dragging means "let me look around" — stop snapping back to the drone until asked.
    this.map.on('dragstart', () => this.follow(false));
    this.map.on('click', (e: L.LeafletMouseEvent) => this.promptTakeoff(e.latlng));
    if (tiles.attributionFor) this.map.on('moveend', () => void this.refreshAttribution());
  }

  update(t: MinimapTelemetry): void {
    this.last = t;
    if (this.root.hidden) return;
    const center: L.LatLngTuple = [t.lat, t.lon];
    if (this.following) this.map.setView(center, this.map.getZoom(), { animate: false });
    this.drone.setLatLng(center);
    this.arrow.style.transform = `rotate(${t.heading.toFixed(1)}deg)`;
    this.wedge.setLatLngs(fovWedge(t.lon, t.lat, t.heading, t.hfovRad, WEDGE_LENGTH_M));
    this.takeoff.setLatLng([t.takeoff.lat, t.takeoff.lon]);
  }

  toggle(): void {
    this.root.hidden = !this.root.hidden;
    if (!this.root.hidden) this.map.invalidateSize();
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
    box.append(el('div', undefined, t('minimap.takeoffQuestion')), el('div', 'takeoff-coords', `${latlng.lat.toFixed(5)}, ${latlng.lng.toFixed(5)}`), confirm, cancel);
    const popup = L.popup({ closeButton: false, autoPan: false }).setLatLng(latlng).setContent(box).openOn(this.map);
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
