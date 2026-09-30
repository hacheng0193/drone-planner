import { parseViewState, type ViewState } from './project';

export function encodeViewHash(v: ViewState): string {
  const p = new URLSearchParams();
  p.set('v', [v.lat.toFixed(6), v.lon.toFixed(6), v.height.toFixed(1), v.heading.toFixed(1), v.pitch.toFixed(1)].join(','));
  p.set('t', v.time);
  p.set('p', `${v.profileId}.${v.lensIndex}`);
  p.set('a', v.aspect);
  return `#${p.toString()}`;
}

export function decodeViewHash(hash: string): ViewState | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const v = p.get('v')?.split(',').map(Number);
  const profile = p.get('p')?.split('.');
  if (!v || v.length !== 5 || !profile || profile.length !== 2) return null;
  const [lat, lon, height, heading, pitch] = v;
  return parseViewState({
    lat,
    lon,
    height,
    heading,
    pitch,
    time: p.get('t'),
    profileId: profile[0],
    lensIndex: Number(profile[1]),
    aspect: p.get('a'),
  });
}
