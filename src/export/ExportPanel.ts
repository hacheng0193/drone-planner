import { t } from '../i18n';
import type { AppStore } from '../state/appStore';
import { el } from '../util/dom';
import { openShotSheet } from './shotsheet';
import { exportMission, MAX_KMZ_BYTES, readMissionTemplate, type MissionTemplate } from './wpml';

function download(data: Uint8Array | string, name:string, type:string):void {
  const blob=new Blob([typeof data==='string'?data:new Uint8Array(data).buffer],{type}),url=URL.createObjectURL(blob);
  const a=el('a'); a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
}

export class ExportPanel {
  private template:MissionTemplate|null=null;
  constructor(parent:HTMLElement,store:AppStore,onError:(e:unknown)=>void) {
    const sheet=el('button',undefined,t('export.sheet'));sheet.type='button';
    sheet.addEventListener('click',()=> {try{openShotSheet(store.get());}catch(e){onError(e);}});
    const sync=()=>{sheet.disabled=!store.get().shots.length;};store.subscribe(sync);sync();
    const details=el('details'),summary=el('summary',undefined,t('export.title'));details.append(summary);
    const status=el('p');status.setAttribute('role','status');
    const file=el('input');file.type='file';file.accept='.kmz';
    const fileLabel=el('label',undefined,t('export.template'));fileLabel.append(file);
    let sequence=0;
    file.addEventListener('change',()=> {
      const current=++sequence;this.template=null;status.textContent='';confirm.checked=false;
      const selected=file.files?.[0];if(!selected)return;
      void (async()=> {
        try {
          if(selected.size>MAX_KMZ_BYTES)throw new Error('KMZ exceeds 10 MB');
          const template=readMissionTemplate(new Uint8Array(await selected.arrayBuffer()));
          if(current!==sequence)return;this.template=template;status.textContent=t('export.ready',{name:selected.name});
        }catch(e){if(current===sequence)status.textContent=t('export.failed',{message:e instanceof Error?e.message:String(e)});}
      })();
    });
    const takeoff=el('input');takeoff.type='number';takeoff.step='any';takeoff.placeholder='WGS84';
    const heightLabel=el('label',undefined,t('export.takeoff'));heightLabel.append(takeoff);
    const speed=el('input');speed.type='number';speed.min='0.1';speed.max='15';speed.step='0.1';speed.value=String(store.get().flightSpeed);
    const speedLabel=el('label',undefined,t('export.speed'));speedLabel.append(speed);
    const confirm=el('input');confirm.type='checkbox';
    const confirmLabel=el('label','export-confirm',t('export.confirm'));confirmLabel.prepend(confirm);
    let projectId=store.get().id;
    let reference=store.get().takeoff;
    if(reference)takeoff.value=String(reference.height);
    store.subscribe(p=>{
      const changed=p.id!==projectId;
      if(changed){projectId=p.id;sequence++;this.template=null;file.value='';status.textContent='';confirm.checked=false;}
      if(document.activeElement!==speed)speed.value=String(p.flightSpeed);
      if(changed || p.takeoff!==reference){reference=p.takeoff;takeoff.value=p.takeoff?String(p.takeoff.height):'';confirm.checked=false;}
    });
    takeoff.addEventListener('input',()=>{confirm.checked=false;});
    speed.addEventListener('change',()=>{
      try{store.setFlightSpeed(Number(speed.value));}catch{speed.value=String(store.get().flightSpeed);status.textContent=t('export.speedInvalid');}
    });
    const buttons=el('div','plan-tools');
    for(const kind of ['kmz','wpml'] as const) {
      const button=el('button',undefined,t(`export.${kind}`));button.type='button';
      button.addEventListener('click',()=> {
        try {
          if(!this.template || !confirm.checked || !takeoff.value.trim())throw new Error(t('export.needTemplate'));
          const result=exportMission(this.template,store.get().shots,{takeoffHeight:Number(takeoff.value),speed:store.get().flightSpeed});
          const filename=store.get().name.replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_')||'mission';
          download(result[kind],`${filename}.${kind}`,kind==='kmz'?'application/vnd.google-earth.kmz':'application/xml');status.textContent='';
        }catch(e){status.textContent=t('export.failed',{message:e instanceof Error?e.message:String(e)});}
      });buttons.append(button);
    }
    details.append(el('p',undefined,t('export.note')),fileLabel,status,heightLabel,speedLabel,confirmLabel,buttons);
    const guide=el('details'),heading=el('summary',undefined,t('export.guide')),steps=el('ol');
    for(const key of ['export.step1','export.step2','export.step3','export.step4','export.step5'] as const)steps.append(el('li',undefined,t(key)));
    const official=el('a',undefined,t('export.official'));official.href='https://repair.dji.com/help/content?customId=01700007343&lang=en&re=US&spaceId=17';official.target='_blank';official.rel='noopener noreferrer';
    guide.append(heading,el('p',undefined,t('export.guideIntro')),steps,official);
    parent.append(sheet,details,guide);
  }
}
