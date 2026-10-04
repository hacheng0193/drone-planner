import { BoundingSphere, Cartesian2, Cartesian3, Color, HeadingPitchRange, Math as CM, Matrix4, ScreenSpaceEventHandler, ScreenSpaceEventType, Transforms, type Viewer } from 'cesium';
import { aspectRatio, sensorHorizontalFovRad, verticalFovRad } from '../../engine/camera';
import { createViewer, setSceneTime } from '../../engine/scene';
import { sunPosition } from '../../engine/sun';
import { getLens, getProfile } from '../../profiles/drones';
import type { SceneSource } from '../../sources/SceneSource';
import type { Shot } from '../../state/project';

/** Separate Cesium ownership for the overhead view; the original Viewer remains the live preview. */
export class PlanScene {
  readonly viewer: Viewer;
  private shots: readonly Shot[] = [];
  private selected: string | null = null;

  constructor(container: HTMLElement, source: SceneSource, onSelect: (id: string) => void, onError: (e: unknown) => void) {
    this.viewer = createViewer(container);
    this.viewer.shadows = false;
    this.viewer.scene.requestRenderMode = true;
    this.viewer.scene.maximumRenderTimeChange = Number.POSITIVE_INFINITY;
    this.viewer.useDefaultRenderLoop = false;
    void source.load(this.viewer).catch(onError);
    const handler = new ScreenSpaceEventHandler(this.viewer.scene.canvas);
    handler.setInputAction((e: {position: Cartesian2}) => {
      const picked = this.viewer.scene.pick(e.position);
      const id = picked?.id?.id;
      if (typeof id === 'string' && id.startsWith('shot:')) onSelect(id.slice(5));
    }, ScreenSpaceEventType.LEFT_CLICK);
  }

  setActive(active: boolean): void { this.viewer.useDefaultRenderLoop = active; if (active) this.viewer.resize(); }

  render(shots: readonly Shot[], selected: string | null): void {
    if (shots === this.shots && selected === this.selected) return;
    const firstRoute = !this.shots.length && shots.length > 0;
    this.shots = shots;
    this.selected = selected;
    const entities=this.viewer.entities; entities.removeAll();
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
      const sun=sunPosition(new Date(s.time),s.lat,s.lon), a=CM.toRadians(sun.azimuthDeg);
      if(sun.altitudeDeg>0) entities.add({polyline:{positions:[origin,world(new Cartesian3(Math.sin(a)*100,Math.cos(a)*100,0))],width:2,material:Color.GOLD}});
    });
    const shot=shots.find(s=>s.id===selected)??shots[0];
    if(shot) setSceneTime(this.viewer,new Date(shot.time));
    if (firstRoute) this.fit();
    this.viewer.scene.requestRender();
  }

  fit(): void {
    if (!this.shots.length) return;
    const sphere=BoundingSphere.fromPoints(this.shots.map(s=>Cartesian3.fromDegrees(s.lon,s.lat,s.height)));
    this.viewer.camera.viewBoundingSphere(sphere,new HeadingPitchRange(0,-CM.PI_OVER_TWO,Math.max(250,sphere.radius*3)));
    this.viewer.camera.lookAtTransform(Matrix4.IDENTITY);
  }
}
