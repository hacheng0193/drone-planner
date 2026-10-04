import { describe, expect, it } from 'vitest';
import { classifyLight, nearestNeighborShots, editShot } from '../../../src/engine/shot';
import { newShot } from '../../../src/state/project';
const shot = (lon = 121) => newShot({ lat: 25, lon, height: 100, heading: 0, pitch: -20, time: '2026-10-04T08:00:00Z', profileId: 'mini4pro', lensIndex: 0, aspect: '16:9' }, 30, 'data:image/jpeg;base64,abc');
describe('planning shot operations', () => {
  it('keeps the first shot and greedily chooses the nearest next without mutating input', () => {
    const a = shot(121), b = shot(122), c = shot(121.1);
    const input = [a, b, c];
    expect(nearestNeighborShots(input).map(s => s.id)).toEqual([a.id, c.id, b.id]);
    expect(input).toEqual([a,b,c]);
    expect(nearestNeighborShots([])).toEqual([]);
  });
  it('distinguishes back/front/side light, wraparound, night and overhead', () => {
    expect(classifyLight(355, {azimuthDeg: 5, altitudeDeg: 20})).toBe('back');
    expect(classifyLight(0, {azimuthDeg: 180, altitudeDeg: 20})).toBe('front');
    expect(classifyLight(0, {azimuthDeg: 90, altitudeDeg: 20})).toBe('side');
    expect(classifyLight(0, {azimuthDeg: 0, altitudeDeg: -1})).toBe('night');
    expect(classifyLight(0, {azimuthDeg: 0, altitudeDeg: 85})).toBe('overhead');
  });
  it('invalidates the image on pose edits and AGL on position edits; height delta keeps known ground', () => {
    const s = shot();
    expect(editShot(s, { heading: 360 })).toMatchObject({heading: 0, altAgl: 30});
    expect(editShot(s, {heading: 20}).thumbnail).toBeUndefined();
    expect(editShot(s, {lon: 120}).altAgl).toBeNull();
    expect(editShot(s, {height: 110}).altAgl).toBe(40);
    expect(editShot(s, {action: 'none'}).thumbnail).toBe(s.thumbnail);
  });
  it('rejects invalid fields and incompatible lenses', () => {
    const s = shot();
    for (const p of [{ lat: 91 }, {holdSec: -1}, {pitch: -100}, {height: NaN}, {lensIndex: 3}, {profileId: 'unknown'}]) {
      expect(() => editShot(s, p)).toThrow();
    }
  });
});
