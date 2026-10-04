// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';
import { ProjectManager } from '../../src/ui/projectManager';
import { AppStore } from '../../src/state/appStore';
import { createProject } from '../../src/state/project';
import { LocalProjectStore } from '../../src/storage/LocalProjectStore';
import { MemoryStorage } from '../helpers/memoryStorage';
import { t } from '../../src/i18n';
it('copies the live view and reopening the current row preserves unsaved edits',async()=> {
 const persist=new LocalProjectStore(new MemoryStorage()),p=createProject(),store=new AppStore(p,persist,()=>{});
 await persist.save(p);const host=document.createElement('div');document.body.append(host);
 const view={lat:25,lon:121,height:100,heading:0,pitch:-20,time:p.dateTime,profileId:p.droneProfileId,lensIndex:0,aspect:'16:9' as const};
 const manager=new ProjectManager(host,store,persist,{beforeSwitch:()=>store.setLastView(view),onOpened:()=>{},allowThumbnails:true});
 manager.show();await vi.waitFor(()=>expect(host.querySelector('dialog')!.hasAttribute('aria-busy')).toBe(false));
 [...host.querySelectorAll('button')].find(b=>b.textContent===t('projects.copy'))!.click();
 await vi.waitFor(()=>expect(store.get().id).not.toBe(p.id));expect(store.get().lastView).toEqual(view);
 await vi.waitFor(()=>expect(host.querySelector('dialog')!.hasAttribute('aria-busy')).toBe(false));
 manager.show();await vi.waitFor(()=>expect(host.querySelector('dialog')!.hasAttribute('aria-busy')).toBe(false));
 store.rename('unsaved');host.querySelector<HTMLButtonElement>('button[aria-current=true]')!.click();expect(store.get().name).toBe('unsaved');
 host.remove();
});
