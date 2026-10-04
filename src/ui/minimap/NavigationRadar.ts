import L from 'leaflet';
import { t } from '../../i18n';
import { el } from '../../util/dom';
import type { LonLat } from '../../engine/geo';
import type { MinimapTelemetry } from './Minimap';
import type { MinimapTiles } from './tiles';

/** Heading-up map: rotate the tile viewport, keeping controls and credits upright. */
export class NavigationRadar {
  private readonly root = el('div', 'navigation-radar');
  private readonly rotor = el('div', 'radar-rotor');
  private readonly target = el('div', 'radar-target', '◆');
  private readonly north = el('div', 'radar-north', 'N');
  private readonly distance = el('div', 'radar-distance');
  private readonly map: L.Map;
  private readonly route: L.Polyline;
  private readonly home: L.CircleMarker;
  private attribution = '';

  constructor(stage: HTMLElement, private readonly tiles: MinimapTiles, onOpen: () => void) {
    const viewport = el('div', 'radar-viewport');
    const canvas = el('div', 'radar-map minimap');
    this.rotor.append(canvas);
    const arrow = el('div', 'radar-drone', '▲');
    viewport.append(this.rotor, this.north, this.target, arrow);
    const open = el('button', 'radar-open', t('minimap.openNavigation'));
    open.type = 'button';
    open.addEventListener('click', onOpen);
    this.root.append(viewport, this.distance, open);
    stage.append(this.root);
    L.DomEvent.disableClickPropagation(this.root);
    L.DomEvent.disableScrollPropagation(this.root);
    this.map = L.map(canvas, { zoomControl: false, keyboard: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, touchZoom: false, zoomAnimation: false, fadeAnimation: false }).setView([0, 0], 16);
    this.map.attributionControl.setPrefix(false);
    (tiles.createLayer?.() ?? L.tileLayer(tiles.url, { maxZoom: tiles.maxZoom, attribution: tiles.attribution })).addTo(this.map);
    // Credits sit outside the circular crop so provider logos remain readable.
    this.root.append(this.map.attributionControl.getContainer()!);
    this.route = L.polyline([], { color: '#cf87ff', weight: 4, interactive: false }).addTo(this.map);
    this.home = L.circleMarker([0, 0], { radius: 4, color: '#ffd34d', fillOpacity: 1, interactive: false }).addTo(this.map);
    this.target.hidden = true;
    if (tiles.attributionFor) this.map.on('moveend', () => void this.refreshAttribution());
  }

  update(telemetry: MinimapTelemetry, destination: LonLat | null, label: string): void {
    const centerLatLng = this.map.getCenter();
    if (centerLatLng.lat !== telemetry.lat || centerLatLng.lng !== telemetry.lon) {
      this.map.setView([telemetry.lat, telemetry.lon], this.map.getZoom(), { animate: false });
    }
    this.rotor.style.transform = `rotate(${-telemetry.heading}deg)`;
    this.home.setLatLng([telemetry.takeoff.lat, telemetry.takeoff.lon]);
    this.place(this.north, 0, -73, telemetry.heading);
    this.distance.textContent = label;
    this.target.hidden = !destination;
    this.route.setLatLngs(destination ? [[telemetry.lat, telemetry.lon], [destination.lat, destination.lon]] : []);
    if (destination) {
      const center = this.map.latLngToContainerPoint([telemetry.lat, telemetry.lon]);
      const point = this.map.latLngToContainerPoint([destination.lat, destination.lon]);
      const dx = point.x - center.x;
      const dy = point.y - center.y;
      const scale = Math.min(1, 72 / (Math.hypot(dx, dy) || 1));
      this.place(this.target, dx * scale, dy * scale, telemetry.heading);
      this.target.classList.toggle('offscreen', scale < 1);
      this.target.textContent = scale < 1 ? '▲' : '◆';
      if (scale < 1) this.target.style.transform += ` rotate(${Math.atan2(dx, -dy) * 180 / Math.PI - telemetry.heading}deg)`;
    }
  }

  private place(marker: HTMLElement, dx: number, dy: number, heading: number): void {
    const angle = -heading * Math.PI / 180;
    const x = dx * Math.cos(angle) - dy * Math.sin(angle);
    const y = dx * Math.sin(angle) + dy * Math.cos(angle);
    marker.style.transform = `translate(${x}px, ${y}px)`;
  }

  private async refreshAttribution(): Promise<void> {
    const bounds = this.map.getBounds();
    try {
      const credit = await this.tiles.attributionFor!({ north: bounds.getNorth(), south: bounds.getSouth(), east: bounds.getEast(), west: bounds.getWest() }, this.map.getZoom());
      if (credit === this.attribution) return;
      this.map.attributionControl.removeAttribution(this.attribution || this.tiles.attribution);
      this.map.attributionControl.addAttribution(credit);
      this.attribution = credit;
    } catch { /* Keep the provider's static credit on lookup failure. */ }
  }
}
