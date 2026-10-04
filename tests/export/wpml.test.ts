// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { strToU8, strFromU8, zipSync, unzipSync } from 'fflate';
import { readMissionTemplate, exportMission } from '../../src/export/wpml';
import { newShot } from '../../src/state/project';
const ns='http://www.dji.com/wpmz/1.0.6';
const xml=(template:boolean)=>`<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2" xmlns:wpml="${ns}"><Document><wpml:missionConfig><wpml:droneInfo><wpml:droneEnumValue>68</wpml:droneEnumValue></wpml:droneInfo></wpml:missionConfig><Folder><wpml:templateId>0</wpml:templateId>${template?'<wpml:templateType>waypoint</wpml:templateType><wpml:waylineCoordinateSysParam><wpml:heightMode>relativeToStartPoint</wpml:heightMode></wpml:waylineCoordinateSysParam>':'<wpml:executeHeightMode>relativeToStartPoint</wpml:executeHeightMode>'}<Placemark><Point><coordinates>121,25</coordinates></Point><wpml:index>0</wpml:index><wpml:actionGroup><wpml:actionGroupId>99</wpml:actionGroupId></wpml:actionGroup></Placemark></Folder></Document></kml>`;
const bytes=()=>zipSync({'wpmz/template.kml':strToU8(xml(true)),'wpmz/waylines.wpml':strToU8(xml(false)),'wpmz/res/keep.txt':strToU8('keep')});
const shots=()=>[100,120].map((height,i)=>newShot({lat:25+i/100,lon:121+i/100,height,heading:270,pitch:-35,time:'2026-10-04T08:00:00Z',profileId:'mini4pro',lensIndex:0,aspect:'16:9'},30));
const opts={takeoffHeight:70,speed:3};
describe('template based WPML / KMZ',()=> {
 it('preserves device metadata and resources, writes coordinate order and takeoff-relative height in both XML files',()=> {
  const result=exportMission(readMissionTemplate(bytes()),shots(),opts);
  const files=unzipSync(result.kmz);
  expect(strFromU8(files['wpmz/res/keep.txt'])).toBe('keep');
  const doc=new DOMParser().parseFromString(result.wpml,'application/xml');
  expect(doc.getElementsByTagNameNS(ns,'droneEnumValue')[0].textContent).toBe('68');
  expect([...doc.getElementsByTagName('coordinates')].map(e=>e.textContent)).toEqual(['121,25','121.01,25.01']);
  expect([...doc.getElementsByTagNameNS(ns,'executeHeight')].map(e=>e.textContent)).toEqual(['30','50']);
  expect([...doc.getElementsByTagNameNS(ns,'index')].map(e=>e.textContent)).toEqual(['0','1']);
  expect([...doc.getElementsByTagNameNS(ns,'waypointHeadingAngle')].map(e=>e.textContent)).toEqual(['-90','-90']);
  expect([...doc.getElementsByTagNameNS(ns,'actionActuatorFunc')].map(e=>e.textContent)).toEqual(['gimbalRotate','takePhoto','hover','gimbalRotate','takePhoto','hover']);
  const tdoc=new DOMParser().parseFromString(strFromU8(files['wpmz/template.kml']),'application/xml');
  expect([...tdoc.getElementsByTagNameNS(ns,'height')].map(e=>e.textContent)).toEqual(['30','50']);
  expect([...tdoc.getElementsByTagNameNS(ns,'ellipsoidHeight')].map(e=>e.textContent)).toEqual(['100','120']);
  expect(doc.getElementsByTagNameNS(ns,'actionGroupId')[0].textContent).toBe('0');
 });
 it('exports recording actions in the planned order and refuses unmatched recording',()=> {
  const s=shots(); s[0].action='videoStart'; s[1].action='videoStop';
  const result=exportMission(readMissionTemplate(bytes()),s,opts);
  expect(result.wpml).toContain('startRecord'); expect(result.wpml).toContain('stopRecord');
  s[1].action='none'; expect(()=>exportMission(readMissionTemplate(bytes()),s,opts)).toThrow();
 });
 it('rejects empty routes, missing reference, mixed profiles, unsupported lenses and invalid altitudes',()=> {
  const t=readMissionTemplate(bytes());
  expect(()=>exportMission(t,[],opts)).toThrow();
  expect(()=>exportMission(t,shots(),{...opts,takeoffHeight:NaN})).toThrow();
  const s=shots(); s[1].profileId='air3'; expect(()=>exportMission(t,s,opts)).toThrow();
  s[0].profileId='air3'; s[0].lensIndex=1; expect(()=>exportMission(t,s,opts)).toThrow();
  expect(()=>exportMission(t,shots(),{...opts,takeoffHeight:110})).toThrow();
 });
 it('rejects invalid archives, missing files, multiple routes and DTDs',()=> {
  expect(()=>readMissionTemplate(new Uint8Array([1,2]))).toThrow();
  expect(()=>readMissionTemplate(zipSync({'x':strToU8('hello')}))).toThrow();
  const multi=xml(false).replace('</Document>','<Folder/></Document>');
  expect(()=>readMissionTemplate(zipSync({'wpmz/template.kml':strToU8(xml(true)),'wpmz/waylines.wpml':strToU8(multi)}))).toThrow();
  expect(()=>readMissionTemplate(zipSync({'wpmz/template.kml':strToU8('<!DOCTYPE kml>'+xml(true)),'wpmz/waylines.wpml':strToU8(xml(false))}))).toThrow();
 });
});

it('supports native Fly namespace and a minimal template without a Folder',()=> {
 const native='http://www.uav.com/wpmz/1.0.2';
 const minimal=xml(true).replace(/<Folder>[\s\S]*<\/Folder>/,'').replaceAll(ns,native);
 const waylines=xml(false).replaceAll(ns,native);
 const template=readMissionTemplate(zipSync({'wpmz/template.kml':strToU8(minimal),'wpmz/waylines.wpml':strToU8(waylines)}));
 const result=exportMission(template,shots(),opts);
 const doc=new DOMParser().parseFromString(result.wpml,'application/xml');
 expect(doc.getElementsByTagNameNS(native,'executeHeight')[1].textContent).toBe('50');
 expect(doc.getElementsByTagNameNS(native,'gimbalHeadingYawBase')[0].textContent).toBe('north');
 expect(doc.getElementsByTagNameNS(native,'payloadLensIndex')[0].textContent).toBe('wide');
});

it('rejects enterprise drone metadata, inconsistent metadata and telephoto templates',()=> {
 for(const value of [xml(false).replace('>68<','>67<'),xml(false).replace('</Folder>','<wpml:payloadParam><wpml:payloadLensIndex>zoom</wpml:payloadLensIndex></wpml:payloadParam></Folder>')]) {
  expect(()=>readMissionTemplate(zipSync({'wpmz/template.kml':strToU8(xml(true)),'wpmz/waylines.wpml':strToU8(value)}))).toThrow();
 }
 const enterprise=xml(true).replace('>68<','>67<');
 expect(()=>readMissionTemplate(zipSync({'wpmz/template.kml':strToU8(enterprise),'wpmz/waylines.wpml':strToU8(xml(false).replace('>68<','>67<'))}))).toThrow();
});

it('keeps template association consistent when the uploaded route has a nonzero template ID',()=> {
 const template=readMissionTemplate(zipSync({'wpmz/template.kml':strToU8(xml(true).replace('<wpml:templateId>0','<wpml:templateId>7')),'wpmz/waylines.wpml':strToU8(xml(false).replace('<wpml:templateId>0','<wpml:templateId>7'))}));
 const result=exportMission(template,shots(),opts),files=unzipSync(result.kmz);
 const id=(file:Uint8Array)=>new DOMParser().parseFromString(strFromU8(file),'application/xml').getElementsByTagNameNS(ns,'templateId')[0].textContent;
 expect(id(files['wpmz/template.kml'])).toBe('0');expect(id(files['wpmz/waylines.wpml'])).toBe('0');
});

it('rejects a KMZ whose two documents use different WPML namespaces',()=> {
 expect(()=>readMissionTemplate(zipSync({'wpmz/template.kml':strToU8(xml(true)),'wpmz/waylines.wpml':strToU8(xml(false).replaceAll(ns,'http://www.uav.com/wpmz/1.0.2'))}))).toThrow();
});
