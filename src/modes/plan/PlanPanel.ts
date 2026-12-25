import { classifyLight, nearestNeighborShots, type ShotEdit } from '../../engine/shot';
import { sunPosition } from '../../engine/sun';
import { timeZoneAt, utcToZoned, zonedToUtc } from '../../engine/time';
import { t, type MessageKey } from '../../i18n';
import { DRONE_PROFILES, getProfile, lensLabel } from '../../profiles/drones';
import type { AppStore } from '../../state/appStore';
import { SHOT_ACTIONS, type Shot } from '../../state/project';
import { el } from '../../util/dom';
import { aimShot } from '../../engine/planning';

/** A number as a person would write it: no float noise such as 121.55700000000002. */
const tidy = (n: number, digits: number): string => String(Number(n.toFixed(digits)));

export class PlanPanel {
  private selectedId: string | null = null;
  private lastShots: readonly Shot[] | null = null;
  private lastSelected: Shot | undefined;
  private readonly list = el('div', 'plan-list');
  private readonly editor = el('div', 'plan-editor');
  readonly exportSlot = el('div', 'plan-exports');
  private readonly name = el('input');
  private readonly takeoffSlot = el('section', 'takeoff-panel');
  private lastTakeoff: unknown;

  constructor(parent: HTMLElement, private readonly store: AppStore, private readonly onSelect: (s: Shot | null) => void, onAdd: () => void, onFit: () => void,
    private readonly h: {onPickTarget?:()=>void;onPickTakeoff?:()=>void;onSample?:(s:Shot)=>void} = {}) {
    const name = this.name;
    name.value = store.get().name;
    name.setAttribute('aria-label', t('plan.name'));
    name.addEventListener('change', () => {
      if (name.value.trim()) store.rename(name.value);
      else name.value = store.get().name;
    });
    const tools = el('div', 'plan-tools');
    tools.append(this.button('plan.add', onAdd), this.button('plan.sort', () => {
      store.reorderShots(nearestNeighborShots(store.get().shots).map(s => s.id));
    }), this.button('plan.fit', onFit));
    parent.append(el('h2', undefined, t('plan.title')), name, tools, this.takeoffSlot, this.list, this.editor, this.exportSlot);
    store.subscribe(() => this.render());
  }

  get selected(): Shot | null { return this.store.get().shots.find(s => s.id === this.selectedId) ?? null; }
  select(id: string): void { this.selectedId = id; this.lastShots = null; this.render(); }

  render(): void {
    if (document.activeElement !== this.name) this.name.value = this.store.get().name;
    if (this.lastTakeoff !== this.store.get().takeoff || !this.takeoffSlot.childNodes.length) this.renderTakeoff();
    const shots = this.store.get().shots;
    if (shots === this.lastShots) return;
    this.lastShots = shots;
    if (!shots.some(s => s.id === this.selectedId)) this.selectedId = shots[0]?.id ?? null;
    this.list.replaceChildren(...shots.map((s, i) => {
      const b = el('button', s.id === this.selectedId ? 'selected' : '', `#${i + 1} · ${s.altAgl === null ? '?' : s.altAgl.toFixed(0)} m · ${t(`light.${classifyLight(s.heading, sunPosition(new Date(s.time), s.lat, s.lon))}`)}`);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(s.id === this.selectedId));
      b.addEventListener('click', () => this.select(s.id));
      return b;
    }));
    const s = this.selected;
    this.editor.replaceChildren();
    if (s) this.editor.append(this.form(s));
    else this.editor.append(el('p', undefined, t('plan.empty')));
    if (s !== this.lastSelected) {
      this.lastSelected = s ?? undefined;
      this.onSelect(s);
    }
  }

  private renderTakeoff(): void {
    const position = this.store.get().takeoff;
    this.lastTakeoff = position;
    this.takeoffSlot.replaceChildren(el('strong',undefined,t('plan.takeoffTitle')));
    if (this.h.onPickTakeoff) this.takeoffSlot.append(this.button('plan.pickTakeoff',this.h.onPickTakeoff));
    if (!position) {this.takeoffSlot.append(el('small',undefined,t('plan.noTakeoff')));return;}
    const inputs = (['lat','lon','height'] as const).map(k => {
      const input=el('input');input.type='number';input.step='any';input.value=String(position[k]);input.dataset.takeoff=k;
      const label=el('label',undefined,t(`plan.${k}`));label.append(input);this.takeoffSlot.append(label);return input;
    });
    const error=el('p','plan-error');error.setAttribute('role','alert');
    this.takeoffSlot.append(this.button('plan.takeoffSave',()=>{try{
      if(inputs.some(e=>!e.value.trim()))throw new Error();
      this.store.setTakeoff({lat:Number(inputs[0].value),lon:Number(inputs[1].value),height:Number(inputs[2].value)});
    }catch{error.textContent=t('plan.invalid');}}),error,el('small',undefined,t('plan.takeoffEstimate')));
  }

  private button(key: MessageKey, run: () => void): HTMLButtonElement {
    const b = el('button', undefined, t(key)); b.type = 'button'; b.addEventListener('click', run); return b;
  }

  private form(s: Shot): HTMLFormElement {
    const form = el('form');
    const error = el('p', 'plan-error'); error.setAttribute('role', 'alert');
    const field = (name: string, key: MessageKey, input: HTMLInputElement | HTMLSelectElement) => {
      input.name = name; const label = el('label', undefined, t(key)); label.append(input); form.append(label); return input;
    };
    // Fields show rounded numbers; one left as shown keeps the shot's exact value, so saving does not nudge it.
    const shown = new Map<string, string>();
    const num = (n: 'lat' | 'lon' | 'height' | 'heading' | 'pitch' | 'holdSec'): number => {
      const v = (form.elements.namedItem(n) as HTMLInputElement).value;
      return v === shown.get(n) ? s[n] : Number(v);
    };
    for (const [name, key, min, max] of [
      ['lat', 'plan.lat', -90, 90], ['lon','plan.lon',-180,180], ['height','plan.height',-1000,15000],
      ['heading','plan.heading',0,360], ['pitch','plan.pitch', ...getProfile(s.profileId).gimbalPitchRange], ['holdSec','plan.hold',0,3600],
    ] as const) {
      const input = el('input'); input.type = 'number'; input.step = 'any'; input.required = true;
      input.min = String(min); input.max = String(max); input.value = tidy(s[name], name === 'lat' || name === 'lon' ? 6 : 1); shown.set(name, input.value); field(name, key, input);
    }
    const agl = el('input'); agl.type='number';agl.step='any';agl.min='0';agl.max='15000';agl.disabled=s.altAgl===null;
    agl.value=s.altAgl===null?'':tidy(s.altAgl,1);agl.placeholder=t('plan.unknown');field('altAgl','plan.aglEdit',agl);
    const height=form.elements.namedItem('height') as HTMLInputElement;
    const sameLocation=()=>num('lat')===s.lat && num('lon')===s.lon;
    agl.addEventListener('input',()=> {if(s.altAgl!==null && sameLocation() && agl.value.trim())height.value=tidy(s.height-s.altAgl+Number(agl.value),1);});
    height.addEventListener('input',()=> {if(s.altAgl!==null && sameLocation())agl.value=tidy(num('height')-(s.height-s.altAgl),1);});
    for(const k of ['lat','lon']) (form.elements.namedItem(k) as HTMLInputElement).addEventListener('input',()=> {
      agl.disabled=s.altAgl===null || !sameLocation();if(agl.disabled)agl.value='';else agl.value=tidy(num('height')-(s.height-s.altAgl!),1);
    });
    if(this.h.onSample)form.append(this.button('plan.sample',()=>this.h.onSample!(s)));
    if(s.altAgl===null)form.append(el('small',undefined,t('plan.groundUnknown')));
    form.append(el('small', undefined, t('plan.clearance')));
    if(this.h.onPickTarget)form.append(this.button('plan.pickTarget',this.h.onPickTarget));
    if(s.target) {
      form.append(el('small',undefined,`${t('plan.target')}: ${s.target.lat.toFixed(6)}, ${s.target.lon.toFixed(6)} · ${s.target.height.toFixed(1)} m`),
        this.button('plan.clearTarget',()=>this.store.updateShot(s.id,{target:null})),el('small',undefined,t('plan.targetNote')));
      // Check the unconstrained orientation using a broad profile solely to display a limit warning.
      const maxPitch=getProfile(s.profileId).gimbalPitchRange[1];
      const targetView=aimShot({...s,profileId:'mini4pro'},s.target);
      if(targetView.pitch>=maxPitch)form.append(el('small','plan-error',t('plan.targetLimit')));
    }
    const zone = timeZoneAt(s.lat, s.lon), local = utcToZoned(new Date(s.time), zone);
    const time = el('input'); time.type = 'datetime-local'; time.required = true;
    time.value = `${local.date}T${String(Math.floor(local.minutes / 60)).padStart(2,'0')}:${String(local.minutes % 60).padStart(2,'0')}`;
    field('time','plan.time',time); form.append(el('small', undefined, zone));
    const select = (name: string, key: MessageKey, options: [string, string][], value: string) => {
      const input = el('select');
      for (const [v, text] of options) { const o = el('option',undefined,text); o.value = v; input.append(o); }
      input.value = value; field(name,key,input); return input;
    };
    const profile = select('profileId','plan.profile',DRONE_PROFILES.map(p => [p.id,p.name]),s.profileId);
    const lens = select('lensIndex','plan.lens',getProfile(s.profileId).lenses.map((l,i)=>[String(i),lensLabel(l)]),String(s.lensIndex));
    profile.addEventListener('change',()=> {
      const p = getProfile(profile.value);
      lens.replaceChildren(...p.lenses.map((l,i)=> {const o = el('option',undefined,lensLabel(l)); o.value=String(i); return o;}));
      const pitch = form.elements.namedItem('pitch') as HTMLInputElement;
      pitch.min=String(p.gimbalPitchRange[0]); pitch.max=String(p.gimbalPitchRange[1]);
      pitch.value=String(Math.max(p.gimbalPitchRange[0],Math.min(p.gimbalPitchRange[1],Number(pitch.value))));
    });
    select('aspect','plan.aspect',[['16:9','16:9'],['4:3','4:3']],s.aspect);
    select('action','plan.action',SHOT_ACTIONS.map(a => [a,t(`action.${a}`)]),s.action);
    const submit = el('button', undefined, t('plan.save')); submit.type='submit'; form.append(error,submit);
    form.addEventListener('submit', e => {
      e.preventDefault();
      try {
        const val = (n:string) => (form.elements.namedItem(n) as HTMLInputElement).value;
        const patch: ShotEdit = {};
        for (const n of ['lat','lon','height','heading','pitch','holdSec'] as const) {
          if (!val(n).trim()) throw new Error('Empty field'); patch[n]=num(n);
        }
        if (!val('lensIndex').trim()) throw new Error('Empty field'); patch.lensIndex=Number(val('lensIndex'));
        const [date,clock] = val('time').split('T');
        if (!date || !clock) throw new Error('Missing date');
        const [hours,minutes] = clock.split(':').map(Number);
        // A coordinate edit changes the time zone: the displayed wall time is interpreted at the new location.
        patch.time = zonedToUtc({date,minutes:hours*60+minutes},timeZoneAt(patch.lat!,patch.lon!)).toISOString();
        patch.profileId = val('profileId'); patch.aspect = val('aspect') as Shot['aspect']; patch.action=val('action') as Shot['action'];
        this.store.updateShot(s.id,patch);
      } catch { error.textContent=t('plan.invalid'); }
    });
    const tools=el('div','plan-tools');
    const move=(delta:number)=> {
      const ids=this.store.get().shots.map(s=>s.id), i=ids.indexOf(s.id), j=i+delta;
      if (j<0 || j>=ids.length) return; [ids[i],ids[j]]=[ids[j],ids[i]]; this.store.reorderShots(ids);
    };
    const up=this.button('plan.up',()=>move(-1)), down=this.button('plan.down',()=>move(1));
    const idx=this.store.get().shots.findIndex(v=>v.id===s.id); up.disabled=idx===0; down.disabled=idx===this.store.get().shots.length-1;
    const del=this.button('plan.delete',()=>this.store.removeShot(s.id)); del.dataset.command='delete';
    tools.append(up,down,del); form.append(tools); return form;
  }
}
