import { Cartesian3, Math as CM, PerspectiveFrustum, type Viewer } from 'cesium';
import { aspectRatio, sensorHorizontalFovRad } from '../../engine/camera';
import { setSceneTime } from '../../engine/scene';
import { t } from '../../i18n';
import { getLens, getProfile } from '../../profiles/drones';
import type { SceneSource } from '../../sources/SceneSource';
import type { AppStore } from '../../state/appStore';
import type { Shot } from '../../state/project';
import { el } from '../../util/dom';
import { ExportPanel } from '../../export/ExportPanel';
import { PlanPanel } from './PlanPanel';
import { PlanScene } from './PlanScene';
import { planPreviewRect } from './layout';

export class PlanMode {
  private readonly root=el('div','plan-root');
  private readonly overview=el('div','plan-overview');
  private readonly sidebar=el('aside','plan-sidebar');
  private scene: PlanScene | null=null;
  readonly panel: PlanPanel;
  private active=false;

  constructor(private readonly o: {parent:HTMLElement; viewer:Viewer; stage:HTMLElement; store:AppStore; source:()=>SceneSource; onAdd:()=>void; onSelect:(s:Shot)=>void; onError:(e:unknown)=>void}) {
    const caption=el('div','plan-caption',t('plan.overview')); this.overview.append(caption);
    const toggle=el('button','plan-sidebar-toggle',t('plan.sidebar'));
    toggle.type='button';this.sidebar.id='plan-sidebar';toggle.setAttribute('aria-controls','plan-sidebar');toggle.setAttribute('aria-expanded','false');
    toggle.addEventListener('click',()=>toggle.setAttribute('aria-expanded',String(this.root.classList.toggle('plan-editor-open'))));
    this.root.append(this.sidebar,this.overview,toggle,el('div','plan-preview-label',t('plan.preview'))); o.parent.append(this.root); this.root.hidden=true;
    this.panel=new PlanPanel(this.sidebar,o.store,s=> {
      if(this.active && s) this.preview(s);
      if(this.active) this.scene?.render(o.store.get().shots,s?.id??null);
    },o.onAdd,()=>this.scene?.fit());
    new ExportPanel(this.panel.exportSlot,o.store,o.onError);
    o.store.subscribe(p=> {if(this.active) this.scene?.render(p.shots,this.panel.selected?.id??null);});
    window.addEventListener('resize',()=> {if(this.active) this.layout();});
  }

  setActive(active:boolean): void {
    this.active=active; this.root.hidden=!active;
    this.o.viewer.scene.requestRenderMode=active;
    this.o.viewer.scene.maximumRenderTimeChange=active?Number.POSITIVE_INFINITY:0;
    if(active && !this.scene) this.scene=new PlanScene(this.overview,this.o.source(),id=>this.panel.select(id),this.o.onError);
    this.scene?.setActive(active);
    if(active) {
      this.panel.render(); this.layout();
      if(this.panel.selected) this.preview(this.panel.selected);
      this.scene?.render(this.o.store.get().shots,this.panel.selected?.id??null); this.scene?.fit();
    }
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
