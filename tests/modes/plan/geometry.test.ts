import { expect, it } from 'vitest';
import { setShotAgl, moveShotToSurface, aimShot } from '../../../src/engine/planning';
import { createProject, newShot, parseProject } from '../../../src/state/project';
const shot=()=>newShot({lat:0,lon:0,height:100,heading:0,pitch:-20,time:'2026-10-04T00:00:00Z',profileId:'mini4pro',lensIndex:0,aspect:'16:9'},30);
it('converts AGL with known ground and keeps AGL when dragging to another surface',()=> {
 const s=shot();expect(setShotAgl(s,60).height).toBe(130);
 expect(moveShotToSurface(s,{lat:1,lon:1,height:200})).toMatchObject({lat:1,lon:1,height:230,altAgl:30});
 expect(()=>setShotAgl({...s,altAgl:null},60)).toThrow();
 expect(()=>setShotAgl(s,-1)).toThrow();
});
it('aims east and directly down, clamps pitch to profile limits and keeps heading when target is directly below',()=> {
 const s=shot();const east=aimShot(s,{lat:0,lon:0.001,height:100});
 expect(east.heading).toBeCloseTo(90,3);expect(east.pitch).toBeCloseTo(0,1);
 const below=aimShot({...s,heading:123},{lat:0,lon:0,height:0});expect(below).toMatchObject({heading:123,pitch:-90});
 const above=aimShot(s,{lat:0,lon:0,height:200});expect(above.pitch).toBe(60);
 expect(()=>aimShot(s,{lat:0,lon:0,height:100})).toThrow();
});
it('persists optional takeoff and target while keeping old projects readable',()=> {
 const p=createProject();const s=shot();
 const extra={...p,takeoff:{lat:25,lon:121,height:50},shots:[{...s,target:{lat:1,lon:2,height:10}}]};
 expect(parseProject(JSON.parse(JSON.stringify(extra)))).toEqual(extra);
 expect(parseProject(p)).toEqual(p);
 expect(parseProject({...p,takeoff:{lat:91,lon:1,height:0}})).toBeNull();
});
it('retains a target when a new profile clamps pitch, but manual aiming releases it',async()=> {
 const {editShot}=await import('../../../src/engine/shot');
 const s=aimShot(shot(),{lat:0,lon:0,height:200});
 expect(editShot(s,{profileId:'mavic3pro',pitch:35})).toMatchObject({target:s.target,pitch:35});
 expect(editShot(s,{profileId:'mavic3pro'})).toMatchObject({target:s.target,pitch:35});
 expect(editShot(s,{pitch:20}).target).toBeNull();
});
