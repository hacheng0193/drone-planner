import type { Viewer } from 'cesium';
import { groundHeightMostDetailed } from '../../engine/scene';
import { t, type MessageKey } from '../../i18n';
import type { SceneSource } from '../../sources/SceneSource';
import type { AppStore } from '../../state/appStore';
import type { GeoPosition, Shot, ViewState } from '../../state/project';
import type { Rect } from '../../ui/layout';
import { el } from '../../util/dom';
import { ExportPanel } from '../../export/ExportPanel';
import { PlanPanel } from './PlanPanel';
import { PlanScene, type MapPickMode } from './PlanScene';
import { assignPlanViews, offsetRect, planLayout } from './layout';
import { aimShot, moveShotToSurface, setShotAgl, viewDiffers } from '../../engine/planning';
import { LatestOnly } from '../../util/latestOnly';
import { MissionPlayer } from './MissionPlayer';

/** The flight camera (ExploreMode) as planning mode drives it. */
export interface PlanCamera {
  /** Where the camera is fitted, in app coordinates; null restores the flight layout. */
  setArea(area: Rect | null): void;
  /** Keyboard / gamepad / touch flying on or off. */
  setFlying(on: boolean): void;
  capture(): Promise<Shot>;
  /** Live aircraft pose, for the route map marker. */
  pose(): ViewState;
}

export class PlanMode {
  private readonly root=el('div','plan-root');
  private readonly overview=el('div','plan-overview');
  private readonly sidebar=el('aside','plan-sidebar');
  private readonly actions=el('div','plan-actions');
  private readonly deviation=el('div','plan-deviation');
  private readonly swap=el('button','plan-swap','⇄');
  private readonly previewButton: HTMLButtonElement;
  private scene: PlanScene | null=null;
  private player: MissionPlayer | null=null;
  readonly panel: PlanPanel;
  private active=false;
  /** The route map holds the main slot (picking, dragging); the camera shrinks to the corner. */
  private overviewMain=false;
  /** Last shot the camera was moved to; edits that keep its pose do not yank the aircraft back. */
  private applied:Shot|null=null;
  private seekedId:string|null=null;
  private mapShot:Shot|null=null;
  private pickProject:string|null=null;
  private readonly samples=new LatestOnly();
  private readonly caption=el('div','plan-caption',t('plan.mapHint'));

  constructor(private readonly o: {parent:HTMLElement; viewer:Viewer; stage:HTMLElement; store:AppStore; source:()=>SceneSource; camera:PlanCamera; onSelect:(s:Shot)=>void; onError:(e:unknown)=>void}) {
    this.overview.append(this.caption);
    const toggle=el('button','plan-sidebar-toggle',t('plan.sidebar'));
    toggle.type='button';this.sidebar.id='plan-sidebar';toggle.setAttribute('aria-controls','plan-sidebar');toggle.setAttribute('aria-expanded','false');
    toggle.addEventListener('click',()=>toggle.setAttribute('aria-expanded',String(this.root.classList.toggle('plan-editor-open'))));
    this.swap.type='button';this.swap.title=t('plan.swap');this.swap.setAttribute('aria-label',t('plan.swap'));
    this.swap.addEventListener('click',()=>this.setOverviewMain(!this.overviewMain));
    this.deviation.hidden=true;
    this.previewButton=this.button('plan.previewRoute',()=>this.startPreview());
    this.actions.append(this.deviation,this.button('plan.addHere',()=>void this.capture('add')),this.previewButton);
    this.root.append(this.sidebar,this.overview,this.swap,this.actions,toggle); o.parent.append(this.root); this.root.hidden=true;
    this.panel=new PlanPanel(this.sidebar,o.store,s=> {
      if(this.active && s) this.preview(s);
      if(this.active) this.scene?.render(o.store.get().shots,s?.id??null,o.store.get().takeoff);
    },()=>void this.capture('add'),()=>this.scene?.fit(),{
      onPickTarget:()=>this.beginPick('target'),onPickTakeoff:()=>this.beginPick('takeoff'),onSample:s=>void this.sampleShot(s),
    });
    new ExportPanel(this.panel.exportSlot,o.store,o.onError);
    o.store.subscribe(p=> {
      if(!this.active)return;
      this.scene?.render(p.shots,this.panel.selected?.id??null,p.takeoff);
      this.previewButton.disabled=!p.shots.length;
      this.updateDeviation();
    });
    // Clicking the small camera view brings it back to the main slot.
    o.stage.addEventListener('click',()=>{if(this.active && this.overviewMain && !this.player?.active)this.setOverviewMain(false);});
    window.addEventListener('resize',()=> {if(this.active) this.layout();});
  }

  setActive(active: boolean): void {
    this.active=active; this.root.hidden=!active;
    if (!active) {this.samples.cancel();this.player?.stop();}
    if(active && !this.scene) {
      this.scene=new PlanScene(this.overview,this.o.source(),id=>this.panel.select(id),this.o.onError,{
        onMove:(id,p)=>void this.moveShot(id,p),onPick:(mode,p)=>this.picked(mode,p),
      });
      this.player=new MissionPlayer({parent:this.root,viewer:this.o.viewer,stage:this.o.stage,store:this.o.store,
        onSample:s=>this.scene?.setDrone(s),onStop:()=>this.stopPreview()});
    }
    this.scene?.setActive(active);
    if(active) {
      this.applied=null;
      this.panel.render(); this.layout(); this.updateFlying();
      if(this.panel.selected) this.preview(this.panel.selected);
      this.previewButton.disabled=!this.o.store.get().shots.length;
      this.scene?.render(this.o.store.get().shots,this.panel.selected?.id??null,this.o.store.get().takeoff);
      this.scene?.setDrone(this.o.camera.pose()); this.scene?.fit();
    } else {
      this.root.classList.remove('previewing');
      this.o.stage.style.zIndex='';
      this.o.camera.setArea(null);
    }
  }

  /** Live camera changes while flying (ExploreMode.onViewChange). */
  onView(view:ViewState):void {
    if(!this.active || this.player?.active)return;
    this.scene?.setDrone(view);
    this.updateDeviation(view);
  }

  /** F key and the on-screen button: current camera view becomes a new shot after the selected one. */
  addFromCamera():void {void this.capture('add');}

  private button(key:MessageKey,run:()=>void):HTMLButtonElement {const b=el('button',undefined,t(key));b.type='button';b.addEventListener('click',run);return b;}

  private flying():boolean {return this.active && !this.overviewMain && !this.player?.active;}
  private updateFlying():void {this.o.camera.setFlying(this.flying());this.updateDeviation();}

  private updateDeviation(view:ViewState=this.o.camera.pose()):void {
    const shots=this.o.store.get().shots,s=this.panel.selected;
    const show=this.flying() && !!s && viewDiffers(view,s);
    this.deviation.hidden=!show;
    if(!show||!s)return;
    this.deviation.replaceChildren(el('span',undefined,t('plan.deviated',{n:shots.indexOf(s)+1})),
      this.button('plan.updateShot',()=>void this.capture('update')),this.button('plan.revert',()=>this.preview(s,true)));
  }

  private setOverviewMain(on:boolean):void {
    if(on===this.overviewMain)return;
    this.overviewMain=on;this.layout();this.updateFlying();
  }

  private async capture(kind:'add'|'update'):Promise<void> {
    const projectId=this.o.store.get().id,selected=this.panel.selected;
    let shot:Shot;
    try {shot=await this.o.camera.capture();}catch(e){this.o.onError(e);return;}
    if(!this.active || this.o.store.get().id!==projectId)return;
    if(kind==='add' || !selected) {
      this.applied=shot;this.o.store.addShot(shot,selected?.id);this.panel.select(shot.id);return;
    }
    // Keep the shot's identity, schedule and actions; the camera view replaces position and framing.
    const next:Shot={...selected,lat:shot.lat,lon:shot.lon,height:shot.height,altAgl:shot.altAgl,heading:shot.heading,pitch:shot.pitch,
      profileId:shot.profileId,lensIndex:shot.lensIndex,aspect:shot.aspect,target:null};
    if(shot.thumbnail)next.thumbnail=shot.thumbnail;else delete next.thumbnail;
    try {if(this.o.store.applyPlannedShot(selected,next))this.applied=this.panel.selected;}catch(e){this.o.onError(e);}
  }

  private startPreview():void {
    if(!this.player || !this.o.store.get().shots.length)return;
    this.setOverviewMain(false);
    try {this.player.start();}catch(e){this.o.onError(e);return;}
    this.seekedId=this.panel.selected?.id??null;
    this.root.classList.add('previewing');this.updateFlying();
  }
  private stopPreview():void {
    this.root.classList.remove('previewing');
    if(!this.active)return;
    this.updateFlying();
    const s=this.panel.selected;if(s)this.preview(s,true);else this.scene?.setDrone(null);
  }

  private beginPick(mode:MapPickMode):void {
    this.samples.cancel();this.player?.stop();this.setOverviewMain(true);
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

  /** Moves the aircraft to the shot unless it already sits there (time-only edits keep the current flight). */
  private preview(s:Shot,force=false):void {
    if(this.player?.active){
      // Only a new selection seeks; edits to the selected shot just rebuild the running preview.
      if(s.id!==this.seekedId)this.player.seekToWaypoint(this.o.store.get().shots.indexOf(s));
      this.seekedId=s.id;return;
    }
    const same=!force && this.applied?.id===s.id && !viewDiffers(this.applied,s);
    this.applied=s;
    if(!same)this.o.onSelect(s);
    this.layout();this.updateDeviation();
  }

  private layout():void {
    if(!this.active)return;
    const app=this.o.stage.parentElement!.getBoundingClientRect(),box=this.root.getBoundingClientRect();
    const rects=planLayout(box.width,box.height),views=assignPlanViews(rects,this.overviewMain);
    this.o.camera.setArea(offsetRect(views.camera,box.left-app.left,box.top-app.top));
    // The camera sits in the corner above the full-size route map only while the views are swapped.
    this.o.stage.style.zIndex=this.overviewMain?'1':'';
    const v=views.overview;
    Object.assign(this.overview.style,{left:`${v.left}px`,top:`${v.top}px`,width:`${v.width}px`,height:`${v.height}px`});
    for(const [name,r] of [['main',rects.main],['pip',rects.pip]] as const)
      for(const k of ['left','top','width','height'] as const)this.root.style.setProperty(`--${name}-${k}`,`${r[k]}px`);
    this.root.classList.toggle('overview-main',this.overviewMain);
    this.root.classList.toggle('drawer',rects.sidebar===0);
    this.scene?.viewer.resize();
    this.o.viewer.resize();this.o.viewer.scene.requestRender();this.scene?.viewer.scene.requestRender();
  }
}
