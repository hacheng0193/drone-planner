import { describe, expect, it } from 'vitest';
import { createProject, newShot, parseProject, parseViewState, type ViewState } from '../../src/state/project';

const view: ViewState = {
  lat: 25.0339,
  lon: 121.5645,
  height: 150.5,
  heading: 90,
  pitch: -20,
  time: '2026-06-21T10:00:00.000Z',
  profileId: 'air3',
  lensIndex: 1,
  aspect: '16:9',
};

describe('project model', () => {
  it('creates a valid project that survives JSON round-trip', () => {
    const p = createProject(new Date('2026-09-30T00:00:00Z'), 'p1');
    expect(p).toMatchObject({ id: 'p1', schemaVersion: 1, ownerId: null, shots: [], lastView: null, droneProfileId: 'mini4pro' });
    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it('creates photo shots with defaults', () => {
    const s = newShot(view, 42, 'data:image/jpeg;base64,xx');
    expect(s).toMatchObject({ ...view, altAgl: 42, action: 'photo', holdSec: 2, thumbnail: 'data:image/jpeg;base64,xx' });
    expect(s.id).toMatch(/[0-9a-f-]{36}/);
    expect('thumbnail' in newShot(view, null)).toBe(false);
  });

  it('rejects unknown schema versions and garbage', () => {
    const p = { ...createProject(new Date(), 'p1'), schemaVersion: 2 };
    expect(parseProject(p)).toBeNull();
    expect(parseProject('nope')).toBeNull();
    expect(parseProject(null)).toBeNull();
  });

  it('drops invalid shots but keeps valid ones', () => {
    const p = createProject(new Date(), 'p1');
    const good = newShot(view, null);
    const parsed = parseProject({ ...p, shots: [good, { ...good, lat: 999 }, { foo: 1 }] });
    expect(parsed!.shots).toEqual([good]);
  });

  it('validates view states', () => {
    expect(parseViewState(view)).toEqual(view);
    expect(parseViewState({ ...view, lat: 91 })).toBeNull();
    expect(parseViewState({ ...view, aspect: '1:1' })).toBeNull();
    expect(parseViewState({ ...view, time: 'not a date' })).toBeNull();
    expect(parseViewState({ ...view, lensIndex: -1 })).toBeNull();
  });
});
