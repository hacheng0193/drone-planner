import { Cartesian3, Matrix4, Transforms } from 'cesium';
import { getProfile } from '../profiles/drones';
import { parseGeoPosition, type GeoPosition, type Shot, type ViewState } from '../state/project';
import { normalizeDeg360 } from './geo';

/** Orientation in the shot's ENU frame, so long distances and longitude wrap remain well-defined. */
export function aimShot(shot: Shot, target: GeoPosition): Shot {
  if (!parseGeoPosition(target)) throw new Error('Invalid target');
  const origin=Cartesian3.fromDegrees(shot.lon,shot.lat,shot.height);
  const inverse=Matrix4.inverseTransformation(Transforms.eastNorthUpToFixedFrame(origin),new Matrix4());
  const point=Matrix4.multiplyByPoint(inverse,Cartesian3.fromDegrees(target.lon,target.lat,target.height),new Cartesian3());
  const horizontal=Math.hypot(point.x,point.y);
  if(Math.hypot(horizontal,point.z)<0.001)throw new Error('Target and camera occupy the same position');
  const range=getProfile(shot.profileId).gimbalPitchRange;
  const pitch=Math.atan2(point.z,horizontal)*180/Math.PI;
  const next={...shot,target,heading:horizontal<0.001?shot.heading:normalizeDeg360(Math.atan2(point.x,point.y)*180/Math.PI),pitch:Math.max(range[0],Math.min(range[1],pitch))};
  delete next.thumbnail;return next;
}

export function setShotAgl(shot:Shot,agl:number,groundHeight?:number):Shot {
  const ground=groundHeight ?? (shot.altAgl===null?undefined:shot.height-shot.altAgl);
  if(!Number.isFinite(agl) || agl<0 || agl>15000 || ground===undefined || !Number.isFinite(ground))throw new Error('Known surface height and nonnegative AGL are required');
  const next={...shot,height:ground+agl,altAgl:agl};delete next.thumbnail;
  return next.target?aimShot(next,next.target):next;
}

export function moveShotToSurface(shot:Shot,surface:GeoPosition):Shot {
  if(!parseGeoPosition(surface))throw new Error('Invalid surface position');
  const next={...shot,lat:surface.lat,lon:surface.lon,height:shot.altAgl===null?shot.height:surface.height+shot.altAgl};
  // Known AGL follows the new surface. Otherwise preserve absolute height and expose the new clearance.
  next.altAgl=shot.altAgl ?? next.height-surface.height;delete next.thumbnail;
  return next.target?aimShot(next,next.target):next;
}

/** Whether the live camera no longer matches a saved view (time is ignored: it follows the time panel). */
export function viewDiffers(a: ViewState, b: ViewState): boolean {
  const angle = (x: number, y: number) => Math.abs(((x - y) % 360 + 540) % 360 - 180);
  return Math.abs(a.lat - b.lat) > 2e-6 || Math.abs(a.lon - b.lon) > 2e-6 || Math.abs(a.height - b.height) > 0.3 ||
    angle(a.heading, b.heading) > 0.5 || Math.abs(a.pitch - b.pitch) > 0.5 ||
    a.lensIndex !== b.lensIndex || a.aspect !== b.aspect || a.profileId !== b.profileId;
}
