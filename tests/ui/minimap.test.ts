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
    minimap.update({ ...t, lat: 25.05 });
    expect(map.getCenter().lat).toBeCloseTo(25.05, 5);
  });
});
