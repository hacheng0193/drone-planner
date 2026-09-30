import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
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

/** North-up 2D map that follows the drone and shows where the camera is pointing. */
export class Minimap {
  private readonly root = el('div', 'minimap');
  private readonly map: L.Map;
  private readonly wedge: L.Polygon;
  private readonly takeoff: L.CircleMarker;
  private readonly drone: L.Marker;
  private readonly arrow = el('div', 'minimap-drone');

  constructor(stage: HTMLElement, private readonly tiles: MinimapTiles) {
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

    if (tiles.attributionFor) this.map.on('moveend', () => void this.refreshAttribution());
  }

  update(t: MinimapTelemetry): void {
    if (this.root.hidden) return;
    const center: L.LatLngTuple = [t.lat, t.lon];
    this.map.setView(center, this.map.getZoom(), { animate: false });
    this.drone.setLatLng(center);
    this.arrow.style.transform = `rotate(${t.heading.toFixed(1)}deg)`;
    this.wedge.setLatLngs(fovWedge(t.lon, t.lat, t.heading, t.hfovRad, WEDGE_LENGTH_M));
    this.takeoff.setLatLng([t.takeoff.lat, t.takeoff.lon]);
  }

  toggle(): void {
    this.root.hidden = !this.root.hidden;
    if (!this.root.hidden) this.map.invalidateSize();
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
