import { t } from '../i18n';
import type { AppStore } from '../state/appStore';
import { createProject, type Project } from '../state/project';
import { copyProject, exportProjectJson, importProjectJson, MAX_PROJECT_JSON_BYTES } from '../state/projectTransfer';
import type { ProjectStore } from '../storage/ProjectStore';
import { el } from '../util/dom';

export class ProjectManager {
  private readonly dialog=el('dialog','project-dialog');
  private readonly list=el('div','project-list');
  private readonly status=el('p');
  private busy=false;
  constructor(parent:HTMLElement,private readonly store:AppStore,private readonly persist:ProjectStore,
    private readonly h:{beforeSwitch:()=>void;onOpened:(p:Project)=>void;allowThumbnails:boolean}) {
    const title=el('h2',undefined,t('projects.title')),tools=el('div','plan-tools');
    const run=(work:()=>Promise<void>)=>void this.run(work);
    const button=(text:Parameters<typeof t>[0],action:()=>void)=>{const b=el('button',undefined,t(text));b.type='button';b.addEventListener('click',action);return b;};
    tools.append(button('projects.new',()=>run(()=>this.open(createProject()))),button('projects.copy',()=>run(()=>{this.h.beforeSwitch();return this.open(copyProject(store.get()));})),
      button('projects.export',()=> {
        const blob=new Blob([exportProjectJson(store.get())],{type:'application/json'}),url=URL.createObjectURL(blob),a=el('a');
        a.href=url;a.download=`${store.get().name.replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_')||'project'}.json`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
      }));
    const name=el('input');name.value=store.get().name;name.setAttribute('aria-label',t('plan.name'));
    const rename=button('projects.rename',()=>run(async()=> {store.rename(name.value);if(!await store.flush())throw new Error(t('projects.saveBeforeSwitch'));await this.refresh();}));
    const file=el('input');file.type='file';file.accept='.json,application/json';
    const label=el('label',undefined,t('projects.import'));label.append(file);
    file.addEventListener('change',()=> {const picked=file.files?.[0];file.value='';if(!picked)return;run(async()=> {
      if(picked.size>MAX_PROJECT_JSON_BYTES)throw new Error(t('projects.invalid'));
      await this.open(importProjectJson(await picked.text()));
    });});
    const close=button('projects.close',()=>this.dialog.close());this.status.setAttribute('role','status');
    this.dialog.append(title,el('p',undefined,t('projects.note')),name,rename,tools,label,this.status,this.list,close);parent.append(this.dialog);
    store.subscribe(p=>{if(document.activeElement!==name)name.value=p.name;});
  }
  show():void {this.dialog.showModal();void this.run(()=>this.refresh());}
  private error(e:unknown):void {this.status.textContent=e instanceof Error?e.message:String(e);}
  private async run(work:()=>Promise<void>):Promise<void> {
    if(this.busy)return;this.busy=true;this.status.textContent=t('projects.loading');this.dialog.setAttribute('aria-busy','true');
    // Keep all controls disabled through async reads/writes to prevent overlapping project transitions.
    for(const e of this.dialog.querySelectorAll<HTMLButtonElement|HTMLInputElement>('button,input'))e.disabled=true;
    try{await work();this.status.textContent='';}catch(e){this.error(e);}finally{
      this.busy=false;this.dialog.removeAttribute('aria-busy');for(const e of this.dialog.querySelectorAll<HTMLButtonElement|HTMLInputElement>('button,input'))e.disabled=false;
    }
  }
  private async refresh():Promise<void> {
    const projects=await this.persist.list();this.list.replaceChildren(...projects.map(p=> {
      const b=el('button',undefined,`${p.name} · ${p.shotCount} · ${new Date(p.updatedAt).toLocaleDateString()}`);b.type='button';b.dataset.projectId=p.id;b.setAttribute('aria-current',String(p.id===this.store.get().id));
      b.addEventListener('click',()=>{
        if(p.id===this.store.get().id){this.dialog.close();return;}
        void this.run(async()=>{const project=await this.persist.get(p.id);if(!project)throw new Error(t('projects.invalid'));await this.open(project);});
      });return b;
    }));
  }
  private async open(project:Project):Promise<void> {
    this.h.beforeSwitch();
    const next=this.h.allowThumbnails?project:{...project,shots:project.shots.map(({thumbnail:_removed,...s})=>s)};
    await this.store.openProject(next);this.h.onOpened(this.store.get());await this.refresh();this.dialog.close();
  }
}
