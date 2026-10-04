import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { editShot } from '../engine/shot';
import type { Shot } from '../state/project';

export const MAX_KMZ_BYTES = 10 * 1024 * 1024;
const MAX_EXPANDED = 20 * 1024 * 1024;
const KML = 'http://www.opengis.net/kml/2.2';
const TEMPLATE = 'wpmz/template.kml', WAYLINES = 'wpmz/waylines.wpml';
export interface MissionTemplate { files: Record<string, Uint8Array>; }
export interface MissionOptions { takeoffHeight: number; speed: number; }

function parseXml(xml: string, minimalTemplate = false): XMLDocument {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('DTD / entities are not supported');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length || doc.documentElement.localName !== 'kml' || doc.documentElement.namespaceURI !== KML) throw new Error('Invalid DJI KML / WPML');
  const folders = doc.getElementsByTagNameNS(KML, 'Folder');
  if (folders.length > 1 || (!minimalTemplate && (folders.length !== 1 || !folders[0].getElementsByTagNameNS(KML,'Placemark').length))) throw new Error('A single waypoint route is required');
  if (doc.getElementsByTagNameNS(KML,'Document').length !== 1) throw new Error('One KML Document is required');
  const config = Array.from(doc.getElementsByTagName('*')).find(e=>e.localName==='missionConfig');
  if (!config?.namespaceURI || !/^http:\/\/www\.(dji|uav)\.com\/wpmz\/1\.0\.\d+$/.test(config.namespaceURI)) throw new Error('Missing DJI missionConfig');
  if (!config.getElementsByTagNameNS(config.namespaceURI,'droneEnumValue').length) throw new Error('Missing drone metadata');
  return doc;
}

export function readMissionTemplate(bytes: Uint8Array): MissionTemplate {
  if (bytes.length > MAX_KMZ_BYTES) throw new Error('KMZ exceeds 10 MB');
  let expanded = 0;
  const files = unzipSync(bytes, { filter: entry => {
    expanded += entry.originalSize;
    if (expanded > MAX_EXPANDED || entry.name.split('/').includes('..') || entry.name.startsWith('/')) throw new Error('Invalid or oversized KMZ');
    return true;
  }});
  if (!files[TEMPLATE] || !files[WAYLINES]) throw new Error('KMZ must contain wpmz/template.kml and wpmz/waylines.wpml');
  const template=parseXml(strFromU8(files[TEMPLATE]),true);
  const waylines=parseXml(strFromU8(files[WAYLINES]));
  const namespace=(doc:XMLDocument)=>Array.from(doc.getElementsByTagName('*')).find(e=>e.localName==='missionConfig')!.namespaceURI;
  if(namespace(template)!==namespace(waylines)) throw new Error('Template and waylines namespaces differ');
  const kind=Array.from(template.getElementsByTagName('*')).find(e=>e.localName==='templateType')?.textContent;
  if(kind && kind!=='waypoint') throw new Error('Only waypoint templates are supported');
  const device=(doc:XMLDocument)=> {
    const config=Array.from(doc.getElementsByTagName('*')).find(e=>e.localName==='missionConfig')!;
    const values=Array.from(config.getElementsByTagName('*'));
    const enumValue=values.find(e=>e.localName==='droneEnumValue')?.textContent?.trim();
    const subValue=values.find(e=>e.localName==='droneSubEnumValue')?.textContent?.trim() ?? '0';
    // Native Fly consumer missions use a shared family code; it cannot distinguish Mini/Air/Mavic.
    // Preserve it, reject enterprise/unknown families, and require same-model confirmation in the UI.
    if(enumValue!=='68' || subValue!=='0') throw new Error('Unsupported drone metadata; use a native consumer DJI Fly template');
    const lenses=Array.from(doc.getElementsByTagName('*')).filter(e=>e.localName==='payloadLensIndex');
    if(lenses.some(e=>e.textContent?.trim()!=='wide')) throw new Error('Template must use only the wide lens');
    return values.filter(e=>['droneEnumValue','droneSubEnumValue','payloadEnumValue','payloadSubEnumValue','payloadPositionIndex'].includes(e.localName))
      .map(e=>`${e.localName}:${e.textContent?.trim()}`).sort().join('|');
  };
  if(device(template)!==device(waylines)) throw new Error('Template and waylines device metadata differ');
  return { files };
}

function validate(shots: readonly Shot[], o: MissionOptions): void {
  if(shots.length<2 || shots.length>99) throw new Error('DJI Fly export requires 2–99 waypoints');
  if(!Number.isFinite(o.takeoffHeight) || !Number.isFinite(o.speed) || o.speed<0.1 || o.speed>15) throw new Error('Invalid takeoff height or speed');
  if(new Set(shots.map(s=>s.profileId)).size!==1 || shots.some(s=>s.lensIndex!==0)) throw new Error('Use one drone profile and the wide lens for all waypoints');
  let recording=false;
  for(const s of shots) {
    editShot(s,{});
    const height=s.height-o.takeoffHeight;
    if(height<1.2 || height>500 || s.holdSec>3600) throw new Error('Waypoint heights must be 1.2–500 m above takeoff; hold must be ≤ 3600 s');
    if(s.action==='videoStart') {if(recording) throw new Error('Recording already started'); recording=true;}
    if(s.action==='videoStop') {if(!recording) throw new Error('Stop recording requires a previous start'); recording=false;}
  }
  if(recording) throw new Error('Add a stop recording waypoint before export');
}

function buildXml(input: Uint8Array, shots: readonly Shot[], o: MissionOptions, template: boolean, fallback: Uint8Array): string {
  const doc=parseXml(strFromU8(input),template);
  let folder=doc.getElementsByTagNameNS(KML,'Folder')[0];
  if (!folder) { folder=doc.createElementNS(KML,'Folder'); doc.getElementsByTagNameNS(KML,'Document')[0].append(folder); }
  const config=Array.from(doc.getElementsByTagName('*')).find(e=>e.localName==='missionConfig')!, ns=config.namespaceURI!;
  const node=(name:string,value?:string|number)=> {const n=doc.createElementNS(ns,`wpml:${name}`); if(value!==undefined)n.textContent=String(value); return n;};
  const set=(parent:Element,name:string,value:string|number)=> {
    let n=Array.from(parent.children).find(e=>e.namespaceURI===ns && e.localName===name);
    if(!n){n=node(name); parent.append(n);} n.textContent=String(value); return n;
  };
  const remove=(parent:Element,names:string[])=> {for(const e of Array.from(parent.children)) if(names.includes(e.localName))e.remove();};
  const heading=(angle:number)=> {
    const n=node('waypointHeadingParam');
    n.append(node('waypointHeadingMode','smoothTransition'),node('waypointHeadingAngle',angle>180?angle-360:angle),node('waypointHeadingPathMode','followBadArc'));return n;
  };
  const turn=()=>{const n=node('waypointTurnParam');n.append(node('waypointTurnMode','toPointAndStopWithDiscontinuityCurvature'),node('waypointTurnDampingDist',0));return n;};
  const prototype=folder.getElementsByTagNameNS(KML,'Placemark')[0] ?? doc.importNode(parseXml(strFromU8(fallback)).getElementsByTagNameNS(KML,'Placemark')[0],true);
  remove(folder,['Placemark','startActionGroup','endActionGroup','distance','duration']);
  set(folder,'autoFlightSpeed',o.speed);
  set(folder,'templateId',0);
  if(template) {
    set(folder,'templateType','waypoint');
    let coord=Array.from(folder.children).find(e=>e.localName==='waylineCoordinateSysParam');
    if(!coord){coord=node('waylineCoordinateSysParam');folder.append(coord);}
    set(coord,'coordinateMode','WGS84'); set(coord,'heightMode','relativeToStartPoint');
    set(folder,'globalHeight',shots[0].height-o.takeoffHeight);
    set(folder,'gimbalPitchMode','usePointSetting');
    set(folder,'globalWaypointTurnMode','toPointAndStopWithDiscontinuityCurvature');
  } else {set(folder,'executeHeightMode','relativeToStartPoint');set(folder,'waylineId',0);}
  shots.forEach((s,i)=> {
    const pm=prototype.cloneNode(true) as Element;
    // Start from native per-point metadata but remove every old execution setting and action.
    remove(pm,['Point','actionGroup','waypointHeadingParam','waypointTurnParam','name','description','lookAt','LookAt','Camera','isRisky']);
    const point=doc.createElementNS(KML,'Point'), coordinates=doc.createElementNS(KML,'coordinates'); coordinates.textContent=`${s.lon},${s.lat}`; point.append(coordinates); pm.prepend(point);
    set(pm,'index',i); set(pm,'waypointSpeed',o.speed); set(pm,'useStraightLine',1);
    if(template) {
      set(pm,'useGlobalHeight',0);set(pm,'useGlobalSpeed',0);set(pm,'useGlobalHeadingParam',0);set(pm,'useGlobalTurnParam',0);
      set(pm,'height',s.height-o.takeoffHeight);set(pm,'ellipsoidHeight',s.height);set(pm,'gimbalPitchAngle',s.pitch);
      remove(pm,['executeHeight']);
    } else {set(pm,'executeHeight',s.height-o.takeoffHeight);remove(pm,['height','ellipsoidHeight']);}
    pm.append(heading(s.heading),turn());
    const group=node('actionGroup'); group.append(node('actionGroupId',i),node('actionGroupStartIndex',i),node('actionGroupEndIndex',i),node('actionGroupMode','sequence'));
    const trigger=node('actionTrigger'); trigger.append(node('actionTriggerType','reachPoint'));group.append(trigger);
    let actionId=0;
    const action=(func:string,params:Record<string,string|number>)=> {
      const a=node('action'), p=node('actionActuatorFuncParam');for(const [key,value] of Object.entries(params))p.append(node(key,value));
      a.append(node('actionId',actionId++),node('actionActuatorFunc',func),p);group.append(a);
    };
    action('gimbalRotate',{gimbalHeadingYawBase:'north',gimbalRotateMode:'absoluteAngle',gimbalPitchRotateEnable:1,gimbalPitchRotateAngle:s.pitch,gimbalRollRotateEnable:0,gimbalRollRotateAngle:0,gimbalYawRotateEnable:0,gimbalYawRotateAngle:0,gimbalRotateTimeEnable:0,gimbalRotateTime:0,payloadPositionIndex:0});
    if(s.action!=='none') action(({photo:'takePhoto',videoStart:'startRecord',videoStop:'stopRecord'} as const)[s.action],{payloadPositionIndex:0,payloadLensIndex:'wide',useGlobalPayloadLensIndex:0});
    if(s.holdSec>0)action('hover',{hoverTime:s.holdSec});
    pm.append(group);folder.append(pm);
  });
  return '<?xml version="1.0" encoding="UTF-8"?>\n'+new XMLSerializer().serializeToString(doc.documentElement);
}

/** Device enums, mission config and resources come from the user's own native Fly mission. */
export function exportMission(template: MissionTemplate, shots: readonly Shot[], options: MissionOptions): {wpml:string;kmz:Uint8Array} {
  validate(shots,options);
  const wpml=buildXml(template.files[WAYLINES],shots,options,false,template.files[WAYLINES]);
  const kml=buildXml(template.files[TEMPLATE],shots,options,true,template.files[WAYLINES]);
  return {wpml,kmz:zipSync({...template.files,[TEMPLATE]:strToU8(kml),[WAYLINES]:strToU8(wpml)})};
}
