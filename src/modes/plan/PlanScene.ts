import { BoundingSphere, Cartographic, ConstantProperty, type Entity, Cartesian2, Cartesian3, Color, ConstantPositionProperty, HeadingPitchRange, Math as CM, Matrix4, ScreenSpaceEventHandler, ScreenSpaceEventType, Transforms, type Viewer } from 'cesium';
import { aspectRatio, sensorHorizontalFovRad, verticalFovRad } from '../../engine/camera';
import { createViewer, setSceneTime } from '../../engine/scene';
import { sunPosition } from '../../engine/sun';
import { getLens, getProfile } from '../../profiles/drones';
import type { SceneSource } from '../../sources/SceneSource';
import type { GeoPosition, Shot } from '../../state/project';
import { t } from '../../i18n';
export type MapPickMode = 'target' | 'takeoff' | null;

/** Separate Cesium ownership for the overhead view; the original Viewer remains the live preview. */
export class PlanScene {
  readonly viewer: Viewer;
  private shots: readonly Shot[] = [];
  private selected: string | null = null;
  private pickMode: MapPickMode = null;
  private drag: {id:string;position:GeoPosition|null} | null = null;
  private active=false;
  private takeoff:GeoPosition|null|undefined;
  private drone:Entity|null=null;
  private droneHeading:Entity|null=null;
  private dronePosition:Cartesian3|null=null;

  constructor(container: HTMLElement, source: SceneSource, onSelect: (id: string) => void, onError: (e: unknown) => void,
    private readonly h:{onMove:(id:string,p:GeoPosition)=>void;onPick:(mode:Exclude<MapPickMode,null>,p:GeoPosition)=>void}) {
    this.viewer = createViewer(container);
    this.viewer.shadows = false;
    this.viewer.scene.requestRenderMode = true;
    this.viewer.scene.maximumRenderTimeChange = Number.POSITIVE_INFINITY;
    this.viewer.useDefaultRenderLoop = false;
    void source.load(this.viewer).catch(onError);
    const handler = new ScreenSpaceEventHandler(this.viewer.scene.canvas);
    handler.setInputAction((e: {position: Cartesian2}) => {
      if(this.pickMode) {
        const p=this.surfaceAt(e.position);
        if(!p){onError(new Error(t('plan.surfaceMissing')));return;}
        const mode=this.pickMode;this.setPickMode(null);this.h.onPick(mode,p);return;
      }
      const picked = this.viewer.scene.pick(e.position);
      const id = picked?.id?.id;
      if (typeof id === 'string' && id.startsWith('shot:')) onSelect(id.slice(5));
    }, ScreenSpaceEventType.LEFT_CLICK);
    handler.setInputAction((e:{position:Cartesian2})=> {
      if(this.pickMode)return;
      const picked=this.viewer.scene.pick(e.position),id=picked?.id?.id;
      if(typeof id!=='string' || !id.startsWith('shot:'))return;
      onSelect(id.slice(5));this.drag={id:id.slice(5),position:null};
      this.viewer.scene.screenSpaceCameraController.enableInputs=false;
    },ScreenSpaceEventType.LEFT_DOWN);
    handler.setInputAction((e:{endPosition:Cartesian2})=> {
      if(!this.drag)return;
      const p=this.surfaceAt(e.endPosition);if(!p)return;this.drag.position=p;
      const shot=this.shots.find(s=>s.id===this.drag!.id),entity=this.viewer.entities.getById(`shot:${this.drag.id}`);
      if(entity && shot)entity.position=new ConstantPositionProperty(Cartesian3.fromDegrees(p.lon,p.lat,shot.height));
      this.viewer.scene.requestRender();
    },ScreenSpaceEventType.MOUSE_MOVE);
    handler.setInputAction(()=>this.finishDrag(true),ScreenSpaceEventType.LEFT_UP);
    window.addEventListener('pointerup',()=>this.finishDrag(true));
    window.addEventListener('blur',()=>this.finishDrag(false));
    window.addEventListener('keydown',e=>{if(this.active && e.key==='Escape'){this.setPickMode(null);this.finishDrag(false);}});
  }

  setPickMode(mode:MapPickMode):void {this.finishDrag(false);this.pickMode=mode;this.viewer.scene.canvas.style.cursor=mode?'crosshair':'';}
  private finishDrag(apply:boolean):void {
    const drag=this.drag;this.drag=null;this.viewer.scene.screenSpaceCameraController.enableInputs=true;
    if(drag?.position && apply)this.h.onMove(drag.id,drag.position);
    if(drag){const selected=this.selected;this.selected=null;this.render(this.shots,selected,this.takeoff);}
  }
  private surfaceAt(screen:Cartesian2):GeoPosition|null {
    const scene=this.viewer.scene;
    let position=scene.pickPositionSupported?scene.pickPosition(screen):undefined;
    if(!position){const ray=this.viewer.camera.getPickRay(screen);if(ray)position=scene.globe.pick(ray,scene);}
    if(!position)return null;const c=Cartographic.fromCartesian(position);
    return {lon:CM.toDegrees(c.longitude),lat:CM.toDegrees(c.latitude),height:c.height};
  }
  setActive(active: boolean): void { this.active=active;this.viewer.useDefaultRenderLoop = active; if (active) this.viewer.resize();else{this.setPickMode(null);this.finishDrag(false);} }

  render(shots: readonly Shot[], selected: string | null, takeoff?:GeoPosition|null): void {
    if (shots === this.shots && selected === this.selected && takeoff === this.takeoff) return;
    const firstRoute = !this.shots.length && shots.length > 0;
    this.shots = shots;
    this.selected = selected;
    this.takeoff = takeoff;
    const entities=this.viewer.entities; entities.removeAll();
    if(this.drone){entities.add(this.drone);entities.add(this.droneHeading!);}
    const positions=shots.map(s=>Cartesian3.fromDegrees(s.lon,s.lat,s.height));
    if (positions.length>1) entities.add({polyline:{positions,width:3,material:Color.CYAN}});
    shots.forEach((s,i)=> {
      const origin=positions[i], matrix=Transforms.eastNorthUpToFixedFrame(origin);
      const world=(v:Cartesian3)=>Matrix4.multiplyByPoint(matrix,v,new Cartesian3());
      entities.add({id:`shot:${s.id}`,position:origin,point:{pixelSize:s.id===selected?14:9,color:s.id===selected?Color.ORANGE:Color.CYAN,disableDepthTestDistance:Number.POSITIVE_INFINITY},label:{text:String(i+1),font:'16px sans-serif',pixelOffset:new Cartesian2(0,-20),fillColor:Color.WHITE,disableDepthTestDistance:Number.POSITIVE_INFINITY}});
      // Camera axes in local ENU. Draw a finite visualization, not a ground-footprint estimate.
      const h=CM.toRadians(s.heading), p=CM.toRadians(s.pitch);
      const direction=new Cartesian3(Math.sin(h)*Math.cos(p),Math.cos(h)*Math.cos(p),Math.sin(p));
      const right=new Cartesian3(Math.cos(h),-Math.sin(h),0);
      const up=Cartesian3.cross(right,direction,new Cartesian3());
      const hfov=sensorHorizontalFovRad(getLens(getProfile(s.profileId),s.lensIndex).focal35);
      const length=60, halfW=Math.tan(hfov/2)*length, halfH=Math.tan(verticalFovRad(hfov,aspectRatio(s.aspect))/2)*length;
      const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>world(new Cartesian3(direction.x*length+right.x*halfW*x+up.x*halfH*y,direction.y*length+right.y*halfW*x+up.y*halfH*y,direction.z*length+right.z*halfW*x+up.z*halfH*y)));
      for(const corner of corners) entities.add({polyline:{positions:[origin,corner],width:1,material:Color.DEEPSKYBLUE.withAlpha(0.65)}});
      entities.add({polyline:{positions:[...corners,corners[0]],width:1,material:Color.DEEPSKYBLUE}});
      if(s.target){const target=Cartesian3.fromDegrees(s.target.lon,s.target.lat,s.target.height);entities.add({position:target,point:{pixelSize:10,color:Color.LIME,disableDepthTestDistance:Number.POSITIVE_INFINITY}});entities.add({polyline:{positions:[origin,target],width:2,material:Color.LIME.withAlpha(.7)}});}
      const sun=sunPosition(new Date(s.time),s.lat,s.lon), a=CM.toRadians(sun.azimuthDeg);
      if(sun.altitudeDeg>0) entities.add({polyline:{positions:[origin,world(new Cartesian3(Math.sin(a)*100,Math.cos(a)*100,0))],width:2,material:Color.GOLD}});
    });
    if(takeoff)entities.add({position:Cartesian3.fromDegrees(takeoff.lon,takeoff.lat,takeoff.height),point:{pixelSize:12,color:Color.YELLOW,disableDepthTestDistance:Number.POSITIVE_INFINITY},label:{text:'H',font:'16px sans-serif',pixelOffset:new Cartesian2(0,-18),disableDepthTestDistance:Number.POSITIVE_INFINITY}});
    const shot=shots.find(s=>s.id===selected)??shots[0];
    if(shot) setSceneTime(this.viewer,new Date(shot.time));
    if (firstRoute) this.fit();
    this.viewer.scene.requestRender();
  }

  /** Live aircraft marker (flight or mission preview); null hides it. */
  setDrone(p:{lon:number;lat:number;height:number;heading:number}|null):void {
    if(!p){if(this.drone){this.viewer.entities.remove(this.drone);this.viewer.entities.remove(this.droneHeading!);this.drone=this.droneHeading=null;this.viewer.scene.requestRender();}return;}
    const origin=Cartesian3.fromDegrees(p.lon,p.lat,p.height),h=CM.toRadians(p.heading);
    const first=!this.dronePosition;this.dronePosition=origin;
    // Without a route there is nothing else to frame: start over the aircraft instead of the globe.
    if(first && !this.shots.length)this.fit();
    const ahead=Matrix4.multiplyByPoint(Transforms.eastNorthUpToFixedFrame(origin),new Cartesian3(Math.sin(h)*40,Math.cos(h)*40,0),new Cartesian3());
    if(!this.drone){
      this.drone=this.viewer.entities.add({id:'drone',position:origin,point:{pixelSize:13,color:Color.WHITE,outlineColor:Color.DEEPPINK,outlineWidth:3,disableDepthTestDistance:Number.POSITIVE_INFINITY}});
      this.droneHeading=this.viewer.entities.add({id:'drone-heading',polyline:{positions:[origin,ahead],width:3,material:Color.DEEPPINK}});
    } else {
      this.drone.position=new ConstantPositionProperty(origin);
      this.droneHeading!.polyline!.positions=new ConstantProperty([origin,ahead]);
    }
    this.viewer.scene.requestRender();
  }

  fit(): void {
    const points=this.shots.map(s=>Cartesian3.fromDegrees(s.lon,s.lat,s.height));
    if(!points.length && this.dronePosition)points.push(this.dronePosition);
    if (!points.length) return;
    const sphere=BoundingSphere.fromPoints(points);
    this.viewer.camera.viewBoundingSphere(sphere,new HeadingPitchRange(0,-CM.PI_OVER_TWO,Math.max(250,sphere.radius*3)));
    this.viewer.camera.lookAtTransform(Matrix4.IDENTITY);
  }
}
