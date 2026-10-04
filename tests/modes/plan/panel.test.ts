// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import { PlanPanel } from '../../../src/modes/plan/PlanPanel';
import { AppStore } from '../../../src/state/appStore';
import { createProject, newShot } from '../../../src/state/project';
import { LocalProjectStore } from '../../../src/storage/LocalProjectStore';
import { MemoryStorage } from '../../helpers/memoryStorage';

it('edits shared shots, invalidates stale thumbnails and selects a neighbor after deletion', () => {
  const p = createProject();
  p.shots = [0, 1].map(i => newShot({lat:25,lon:121+i/100,height:100,heading:0,pitch:-20,time:'2026-10-04T08:00:00Z',profileId:'mini4pro',lensIndex:0,aspect:'16:9'},30,'data:image/jpeg;base64,abc'));
  const store = new AppStore(p,new LocalProjectStore(new MemoryStorage()),()=>{});
  const root = document.createElement('div');
  let selected = '';
  const panel = new PlanPanel(root, store, s => {selected = s?.id ?? '';}, ()=>{}, ()=>{});
  panel.render();
  const heading = root.querySelector<HTMLInputElement>('[name=heading]')!;
  heading.value = '90';
  root.querySelector('form')!.dispatchEvent(new Event('submit', {cancelable:true}));
  expect(store.get().shots[0].heading).toBe(90);
  expect(store.get().shots[0].thumbnail).toBeUndefined();
  root.querySelector<HTMLButtonElement>('[data-command=delete]')!.click();
  expect(store.get().shots).toHaveLength(1);
  expect(selected).toBe(p.shots[1].id);
});

it('does not apply invalid edits or reorder with duplicate IDs', () => {
  const p = createProject();
  p.shots = [newShot({lat:25,lon:121,height:100,heading:0,pitch:-20,time:'2026-10-04T08:00:00Z',profileId:'mini4pro',lensIndex:0,aspect:'16:9'},30)];
  const store = new AppStore(p,new LocalProjectStore(new MemoryStorage()),()=>{});
  const root = document.createElement('div');
  new PlanPanel(root,store,()=>{},()=>{},()=>{}).render();
  root.querySelector<HTMLInputElement>('[name=lat]')!.value = '95';
  root.querySelector('form')!.dispatchEvent(new Event('submit',{cancelable:true}));
  expect(store.get().shots[0].lat).toBe(25);
  expect(root.querySelector('[role=alert]')!.textContent).toBeTruthy();
  expect(()=>store.reorderShots(['x'])).toThrow();
});

it('edits AGL through a known surface and shows the new name after a project switch', async () => {
  const p = createProject();
  p.shots = [newShot({lat:25,lon:121,height:100,heading:0,pitch:-20,time:'2026-10-04T08:00:00Z',profileId:'mini4pro',lensIndex:0,aspect:'16:9'},30)];
  const persist = new LocalProjectStore(new MemoryStorage());
  const store = new AppStore(p,persist,()=>{}),root=document.createElement('div');
  new PlanPanel(root,store,()=>{},()=>{},()=>{}).render();
  const agl=root.querySelector<HTMLInputElement>('[name=altAgl]')!;
  expect(agl.disabled).toBe(false);agl.value='60';agl.dispatchEvent(new Event('input'));
  root.querySelector('form')!.dispatchEvent(new Event('submit',{cancelable:true}));
  expect(store.get().shots[0]).toMatchObject({height:130,altAgl:60});
  const next={...createProject(),name:'Second project'};await store.openProject(next);
  expect(root.querySelector<HTMLInputElement>('[aria-label="專案名稱"]')!.value).toBe('Second project');
});
