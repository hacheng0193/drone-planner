import { classifyLight } from '../engine/shot';
import { sunPosition } from '../engine/sun';
import { timeZoneAt, utcToZoned } from '../engine/time';
import { getLang, t } from '../i18n';
import { getLens, getProfile, lensLabel } from '../profiles/drones';
import type { Project } from '../state/project';

const escape=(v:string|number)=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function shotSheetHtml(project: Project): string {
  const articles=project.shots.map((s,i)=> {
    const profile=getProfile(s.profileId),zone=timeZoneAt(s.lat,s.lon),local=utcToZoned(new Date(s.time),zone);
    const clock=`${local.date} ${String(Math.floor(local.minutes/60)).padStart(2,'0')}:${String(local.minutes%60).padStart(2,'0')} (${zone})`;
    const rows=[
      [t('plan.profile'),`${profile.name} · ${lensLabel(getLens(profile,s.lensIndex))} · ${s.aspect}`],
      [t('plan.lat'),s.lat.toFixed(6)],[t('plan.lon'),s.lon.toFixed(6)],[t('plan.height'),s.height.toFixed(1)],
      [t('plan.agl'),s.altAgl===null?t('plan.unknown'):s.altAgl.toFixed(1)],
      [t('plan.heading'),s.heading.toFixed(1)],[t('plan.pitch'),s.pitch.toFixed(1)],[t('plan.time'),clock],
      [t('plan.action'),t(`action.${s.action}`)],[t('plan.hold'),s.holdSec],
    ];
    const image=s.thumbnail && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s.thumbnail)
      ? `<img src="${escape(s.thumbnail)}" alt="#${i+1}">` : `<div class="placeholder">${escape(t('export.noImage'))}</div>`;
    return `<article><h2>#${i+1} · ${escape(t(`light.${classifyLight(s.heading,sunPosition(new Date(s.time),s.lat,s.lon))}`))}</h2>${image}<dl>${rows.map(([k,v])=>`<dt>${escape(k)}</dt><dd>${escape(v)}</dd>`).join('')}</dl></article>`;
  }).join('');
  return `<!doctype html><html lang="${getLang()}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(project.name)}</title><style>
  body{font:14px system-ui,sans-serif;color:#18202b;margin:24px auto;max-width:1000px;padding:0 16px}h1{font-size:24px}p{line-height:1.6}main{display:grid;grid-template-columns:1fr 1fr;gap:20px}article{border:1px solid #ccd3dd;border-radius:8px;padding:16px;break-inside:avoid}h2{margin:0 0 12px;font-size:18px}img,.placeholder{width:100%;aspect-ratio:16/9;object-fit:contain;background:#f0f3f7}.placeholder{display:grid;place-items:center;color:#677385}dl{display:grid;grid-template-columns:1fr 1.5fr;gap:6px;font-size:12px}dt{color:#5b6472}dd{margin:0;overflow-wrap:anywhere}button{padding:10px 16px;cursor:pointer}@media(max-width:600px){main{grid-template-columns:1fr}}@media print{button{display:none}body{margin:0;max-width:none;padding:0}article{border-radius:0}@page{size:A4;margin:12mm}}
  </style></head><body><button id="print">${escape(t('export.print'))}</button><h1>${escape(project.name)}</h1><p>${escape(t('export.safety'))}</p><p>${escape(t('plan.clearance'))}</p><main>${articles}</main></body></html>`;
}

export function openShotSheet(project:Project):void {
  const win=window.open('','_blank');
  if(!win)throw new Error(t('export.popup'));
  win.opener=null;
  win.document.open();win.document.write(shotSheetHtml(project));win.document.close();
  win.document.getElementById('print')?.addEventListener('click',()=>win.print());
}
