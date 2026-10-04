// @vitest-environment happy-dom
import L from 'leaflet';
import { describe, expect, it, vi } from 'vitest';
import { Minimap } from '../../src/ui/minimap/Minimap';
import { OSM_TILES } from '../../src/ui/minimap/tiles';

function setup() {
  const stage = document.createElement('div');
  document.body.append(stage);
  const onPickTakeoff = vi.fn();
  const minimap = new Minimap(stage, OSM_TILES, onPickTakeoff);
  const root = stage.querySelector<HTMLElement>('.minimap')!;
  const map = (minimap as unknown as { map: L.Map }).map;
  return { stage, root, map, minimap, onPickTakeoff };
}

const click = (el: Element) => el.dispatchEvent(new MouseEvent('click', { bubbles: true }));

describe('Minimap', () => {
  it('asks before changing the takeoff point, and only moves on confirm', () => {
    const { root, map, onPickTakeoff } = setup();
    map.fire('click', { latlng: L.latLng(25.04, 121.56) });
    expect(root.textContent).toContain('將起飛點改到這裡');
    expect(root.textContent).toContain('25.04000, 121.56000');
    click(root.querySelector('.takeoff-confirm')!);
    expect(onPickTakeoff).toHaveBeenCalledExactlyOnceWith(25.04, 121.56);
  });

  it('cancelling the prompt changes nothing', () => {
    const { root, map, onPickTakeoff } = setup();
    map.fire('click', { latlng: L.latLng(25.04, 121.56) });
    click(root.querySelector('.takeoff-cancel')!);
    expect(onPickTakeoff).not.toHaveBeenCalled();
    expect(root.querySelector('.takeoff-confirm')).toBeNull();
  });

  it('toggles between small and large sizes', () => {
    const { root } = setup();
    expect(root.classList.contains('large')).toBe(false);
    click(root.querySelector('.minimap-size')!);
    expect(root.classList.contains('large')).toBe(true);
    click(root.querySelector('.minimap-size')!);
    expect(root.classList.contains('large')).toBe(false);
  });

  it('stops following the drone after a drag and re-centres on request', () => {
    const { root, map, minimap } = setup();
    const t = { lon: 121.56, lat: 25.04, heading: 0, hfovRad: 1.2, takeoff: { lon: 121.56, lat: 25.04 } };
    minimap.update(t);
    map.fire('dragstart');
    minimap.update({ ...t, lat: 25.05 });
    expect(map.getCenter().lat).toBeCloseTo(25.04, 5);
    click(root.querySelector('.minimap-recenter')!);
    expect(root.querySelector('.takeoff-prompt')).toBeNull();
    minimap.update({ ...t, lat: 25.06 });
    expect(map.getCenter().lat).toBeCloseTo(25.06, 5);
  });
});


describe('navigation maps', () => {
  const telemetry = { lon: 121.56, lat: 25.04, heading: 90, hfovRad: 1.2, takeoff: { lon: 121.56, lat: 25.03 } };

  it('sets a shared destination without moving takeoff and clears both indicators', () => {
    const { stage, root, map, minimap, onPickTakeoff } = setup();
    minimap.update(telemetry);
    map.fire('click', { latlng: L.latLng(25.05, 121.56) });
    const navigate = root.querySelector('.navigation-pick');
    expect(navigate).not.toBeNull();
    click(navigate!);
    expect(onPickTakeoff).not.toHaveBeenCalled();
    expect(root.querySelector('.navigation-distance')?.textContent).toContain('1.1 km');
    const radar = stage.querySelector<HTMLElement>('.navigation-radar')!;
    expect(radar.querySelector<HTMLElement>('.radar-target')?.hidden).toBe(false);
    expect(radar.querySelector('.radar-target')?.textContent).toBe('▲');
    expect(radar.querySelector<HTMLElement>('.radar-target')?.style.transform).toContain('rotate(-90deg)');
    expect(radar.querySelector<HTMLElement>('.radar-rotor')?.style.transform).toBe('rotate(-90deg)');
    click(root.querySelector('.navigation-clear')!);
    expect(radar.querySelector<HTMLElement>('.radar-target')?.hidden).toBe(true);
    expect(root.querySelector<HTMLButtonElement>('.navigation-clear')?.disabled).toBe(true);
  });

  it('keeps return guidance tied to takeoff while the interactive map is hidden', () => {
    const { stage, root, minimap } = setup();
    minimap.update(telemetry);
    click(root.querySelector('.navigation-home')!);
    expect(root.querySelector('.navigation-distance')?.textContent).toContain('1.1 km');
    minimap.toggle();
    minimap.update({ ...telemetry, takeoff: { lon: 121.56, lat: 25.04 } });
    expect(stage.querySelector('.radar-distance')?.textContent).toContain('已抵達');
    minimap.toggle();
    expect(root.querySelector('.navigation-distance')?.textContent).toContain('已抵達');
  });
});
