import { Cartesian3, Math as CM, PerspectiveFrustum, type Viewer } from 'cesium';
import { aspectRatio, sensorHorizontalFovRad } from '../../engine/camera';
import { groundHeightMostDetailed, setSceneTime } from '../../engine/scene';
import { t } from '../../i18n';
import { getLens, getProfile } from '../../profiles/drones';
import type { SceneSource } from '../../sources/SceneSource';
import type { AppStore } from '../../state/appStore';
import type { GeoPosition, Shot } from '../../state/project';
import { el } from '../../util/dom';
import { ExportPanel } from '../../export/ExportPanel';
import { PlanPanel } from './PlanPanel';
import { PlanScene, type MapPickMode } from './PlanScene';
import { planPreviewRect } from './layout';
import { aimShot, moveShotToSurface, setShotAgl } from '../../engine/planning';
import { LatestOnly } from '../../util/latestOnly';

export class PlanMode {
  private readonly root=el('div','plan-root');
  private readonly overview=el('div','plan-overview');
  private readonly sidebar=el('aside','plan-sidebar');
  private scene: PlanScene | null=null;
  readonly panel: PlanPanel;
  private active=false;
  private mapShot:Shot|null=null;
  private pickProject:string|null=null;
  private readonly samples=new LatestOnly();
  private readonly caption=el('div','plan-caption',t('plan.mapHint'));

  constructor(private readonly o: {parent:HTMLElement; viewer:Viewer; stage:HTMLElement; store:AppStore; source:()=>SceneSource; onAdd:()=>void; onSelect:(s:Shot)=>void; onError:(e:unknown)=>void}) {
    this.overview.append(this.caption);
    const toggle=el('button','plan-sidebar-toggle',t('plan.sidebar'));
    toggle.type='button';this.sidebar.id='plan-sidebar';toggle.setAttribute('aria-controls','plan-sidebar');toggle.setAttribute('aria-expanded','false');
    toggle.addEventListener('click',()=>toggle.setAttribute('aria-expanded',String(this.root.classList.toggle('plan-editor-open'))));
    this.root.append(this.sidebar,this.overview,toggle,el('div','plan-preview-label',t('plan.preview'))); o.parent.append(this.root); this.root.hidden=true;
    this.panel=new PlanPanel(this.sidebar,o.store,s=> {
      if(this.active && s) this.preview(s);
      if(this.active) this.scene?.render(o.store.get().shots,s?.id??null,o.store.get().takeoff);
    },o.onAdd,()=>this.scene?.fit(),{
      onPickTarget:()=>this.beginPick('target'),onPickTakeoff:()=>this.beginPick('takeoff'),onSample:s=>void this.sampleShot(s),
    });
    new ExportPanel(this.panel.exportSlot,o.store,o.onError);
    o.store.subscribe(p=> {if(this.active) this.scene?.render(p.shots,this.panel.selected?.id??null,p.takeoff);});
    window.addEventListener('resize',()=> {if(this.active) this.layout();});
  }

  setActive(active:boolean): void {
    if (!active) this.samples.cancel();
    this.active=active; this.root.hidden=!active;
    this.o.viewer.scene.requestRenderMode=active;
    this.o.viewer.scene.maximumRenderTimeChange=active?Number.POSITIVE_INFINITY:0;
    if(active && !this.scene) this.scene=new PlanScene(this.overview,this.o.source(),id=>this.panel.select(id),this.o.onError,{
      onMove:(id,p)=>void this.moveShot(id,p),onPick:(mode,p)=>this.picked(mode,p),
    });
    this.scene?.setActive(active);
    if(active) {
      this.panel.render(); this.layout();
      if(this.panel.selected) this.preview(this.panel.selected);
      this.scene?.render(this.o.store.get().shots,this.panel.selected?.id??null,this.o.store.get().takeoff); this.scene?.fit();
    }
  }

  private beginPick(mode:MapPickMode):void {
    this.samples.cancel();
    this.mapShot=this.panel.selected;this.pickProject=this.o.store.get().id;this.scene?.setPickMode(mode);
    this.caption.textContent=`${t(mode==='target'?'plan.pickTarget':'plan.pickTakeoff')} · ${t('plan.pickNotice')}`;
  }
  private picked(mode:Exclude<MapPickMode,null>,p:GeoPosition):void {
    this.caption.textContent=t('plan.mapHint');
    if(!this.active || this.o.store.get().id!==this.pickProject)return;
    try {
      if(mode==='takeoff')this.o.store.setTakeoff(p);
      else if(this.mapShot)this.o.store.applyPlannedShot(this.mapShot,aimShot(this.mapShot,p));
    }catch(e){this.o.onError(e);}
  }
  private async moveShot(id:string,p:GeoPosition):Promise<void> {
    const shot=this.o.store.get().shots.find(s=>s.id===id),projectId=this.o.store.get().id;if(!shot || !this.scene)return;
    const op=this.samples.begin();
    this.caption.textContent=t('plan.sampling');
    try {
      const ground=await groundHeightMostDetailed(this.scene.viewer,p.lon,p.lat);
      if(!op.isCurrent() || !this.active || this.o.store.get().id!==projectId)return;
      if(ground===undefined)throw new Error(t('plan.surfaceMissing'));
      this.o.store.applyPlannedShot(shot,moveShotToSurface(shot,{...p,height:ground}));
    }catch(e){if(op.isCurrent())this.o.onError(e);}finally{if(op.isCurrent())this.caption.textContent=t('plan.mapHint');op.end();}
  }
  private async sampleShot(shot:Shot):Promise<void> {
    if(!this.scene)return;const projectId=this.o.store.get().id;
    const op=this.samples.begin();
    this.caption.textContent=t('plan.sampling');
    try {
      const ground=await groundHeightMostDetailed(this.scene.viewer,shot.lon,shot.lat);
      if(!op.isCurrent() || !this.active || this.o.store.get().id!==projectId)return;
      if(ground===undefined)throw new Error(t('plan.surfaceMissing'));
      const next=setShotAgl(shot,shot.height-ground,ground);this.o.store.applyPlannedShot(shot,next);
    }catch(e){if(op.isCurrent())this.o.onError(e);}finally{if(op.isCurrent())this.caption.textContent=t('plan.mapHint');op.end();}
  }

  select(s:Shot):void {this.panel.select(s.id);}
  refresh():void {if(this.active && this.panel.selected) this.preview(this.panel.selected);}
  private preview(s:Shot):void {
    this.o.onSelect(s);
    setSceneTime(this.o.viewer,new Date(s.time));
    this.o.viewer.camera.setView({destination:Cartesian3.fromDegrees(s.lon,s.lat,s.height),orientation:{heading:CM.toRadians(s.heading),pitch:CM.toRadians(s.pitch),roll:0}});
    const f=this.o.viewer.camera.frustum;
    if(f instanceof PerspectiveFrustum) f.fov=sensorHorizontalFovRad(getLens(getProfile(s.profileId),s.lensIndex).focal35);
    this.layout();
  }

  private layout():void {
    const w=window.innerWidth, h=window.innerHeight;
    const top=document.querySelector<HTMLElement>('.topbar')?.offsetHeight ?? 52;
    const r=planPreviewRect(w,h,top,aspectRatio(this.panel.selected?.aspect??'16:9'));
    Object.assign(this.o.stage.style,{left:`${r.left}px`,top:`${r.top}px`,width:`${r.width}px`,height:`${r.height}px`,right:'auto',bottom:'auto'});
    this.o.viewer.resize(); this.scene?.viewer.resize();
    this.o.viewer.scene.requestRender();
  }
}
