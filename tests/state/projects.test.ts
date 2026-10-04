import { expect, it } from 'vitest';
import { AppStore } from '../../src/state/appStore';
import { createProject, newShot } from '../../src/state/project';
import { importProjectJson, exportProjectJson, copyProject } from '../../src/state/projectTransfer';
import { LocalProjectStore } from '../../src/storage/LocalProjectStore';
import { MemoryStorage } from '../helpers/memoryStorage';
const shot=()=>newShot({lat:25,lon:121,height:100,heading:0,pitch:-20,time:'2026-10-04T00:00:00Z',profileId:'mini4pro',lensIndex:0,aspect:'16:9'},30,'data:image/jpeg;base64,abc');
it('imports a new independent project, preserving parameters without copying map thumbnails',()=> {
 const p={...createProject(),takeoff:{lat:25,lon:121,height:70},shots:[shot()]};
 const imported=importProjectJson(exportProjectJson(p));
 expect(imported.id).not.toBe(p.id);expect(imported.shots[0].id).not.toBe(p.shots[0].id);
 expect(imported.takeoff).toEqual(p.takeoff);expect(imported.shots[0].thumbnail).toBeUndefined();
 const copy=copyProject(p);expect(copy.shots[0].id).not.toBe(p.shots[0].id);
});
it('rejects corrupt or partially invalid backups instead of silently dropping shots',()=> {
 const p=createProject(),s=shot();
 for(const raw of ['oops',JSON.stringify({...p,shots:[{...s,lat:999}]}),JSON.stringify({...p,shots:[s,s]}),JSON.stringify({...p,shots:[{...s,profileId:'unknown'}]}),JSON.stringify({...p,lastView:{foo:1}})]) {
  expect(()=>importProjectJson(raw)).toThrow();
 }
});
it('saves current edits before switching and can open both stored projects again',async()=> {
 const persist=new LocalProjectStore(new MemoryStorage());const a=createProject(),b=createProject();await persist.save(b);
 const store=new AppStore(a,persist,()=>{});store.addShot(shot());await store.openProject(b);
 expect((await persist.get(a.id))!.shots).toHaveLength(1);expect(store.get().id).toBe(b.id);
 await store.openProject((await persist.get(a.id))!);expect(store.get().shots).toHaveLength(1);
});
it('keeps the current project when saving fails',async()=> {
 const persist=new LocalProjectStore(new MemoryStorage(1));const a=createProject();const store=new AppStore(a,persist,()=>{});
 await expect(store.openProject(createProject())).rejects.toThrow();expect(store.get().id).toBe(a.id);
});
it('ignores late map edits after a shot is edited or the project changes',()=> {
 const persist=new LocalProjectStore(new MemoryStorage());const s=shot(),p={...createProject(),shots:[s]};const store=new AppStore(p,persist,()=>{});
 store.updateShot(s.id,{heading:90});expect(store.applyPlannedShot(s,{...s,height:300})).toBe(false);expect(store.get().shots[0].height).toBe(100);
});
it('keeps only view parameters when a captured shot becomes lastView',()=> {
 const s=shot(),p={...createProject(),shots:[s],lastView:s};
 const store=new AppStore(p,new LocalProjectStore(new MemoryStorage()),()=>{});store.setLastView(s);
 expect(store.get().lastView).not.toHaveProperty('thumbnail');
 expect(copyProject(p).lastView).not.toHaveProperty('thumbnail');
 expect(exportProjectJson(p)).not.toContain('thumbnail');
});
