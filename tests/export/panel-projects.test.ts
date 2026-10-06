// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';
import { ExportPanel } from '../../src/export/ExportPanel';
import { AppStore } from '../../src/state/appStore';
import { createProject } from '../../src/state/project';
import { LocalProjectStore } from '../../src/storage/LocalProjectStore';
import { MemoryStorage } from '../helpers/memoryStorage';
vi.mock('../../src/export/wpml',()=>({MAX_KMZ_BYTES:10e6,readMissionTemplate:()=>({}),exportMission:vi.fn()}));
it('discards a pending template read and restores a shared takeoff reference after switching projects',async()=> {
 const a={...createProject(),takeoff:{lat:25,lon:121,height:70}};
 const store=new AppStore(a,new LocalProjectStore(new MemoryStorage()),()=>{}),host=document.createElement('div');
 new ExportPanel(host,store,()=>{});
 let finish!:(v:ArrayBuffer)=>void;
 const pending=new Promise<ArrayBuffer>(resolve=>{finish=resolve;});
 const file=new File(['x'],'old.kmz');Object.defineProperty(file,'arrayBuffer',{value:()=>pending});
 const input=host.querySelector<HTMLInputElement>('input[type=file]')!;
 Object.defineProperty(input,'files',{value:[file]});input.dispatchEvent(new Event('change'));
 await store.openProject({...createProject(),takeoff:a.takeoff});finish(new ArrayBuffer(1));
 await pending;await Promise.resolve();
 expect(host.querySelector('[role=status]')!.textContent).toBe('');
 expect(host.querySelector<HTMLInputElement>('input[placeholder=WGS84]')!.value).toBe('70');
});
it('stores the route speed in the project and follows project switches',async()=> {
 const store=new AppStore(createProject(),new LocalProjectStore(new MemoryStorage()),()=>{}),host=document.createElement('div');
 new ExportPanel(host,store,()=>{});
 const speed=host.querySelector<HTMLInputElement>('input[max="15"]')!;
 expect(speed.value).toBe('3');
 speed.value='6';speed.dispatchEvent(new Event('change'));
 expect(store.get().flightSpeed).toBe(6);
 speed.value='99';speed.dispatchEvent(new Event('change'));
 expect(store.get().flightSpeed).toBe(6);expect(speed.value).toBe('6');
 await store.openProject({...createProject(),flightSpeed:9});
 expect(speed.value).toBe('9');
});
