import { editShot } from '../engine/shot';
import { DRONE_PROFILES } from '../profiles/drones';
import { t } from '../i18n';
import { parseProject, parseViewState, type Project } from './project';
export const MAX_PROJECT_JSON_BYTES=5*1024*1024;

/** Fresh shot IDs keep LocalProjectStore thumbnail keys independent between projects. */
export function copyProject(project:Project,name=`${project.name} (${t('projects.copySuffix')})`):Project {
  const now=new Date().toISOString();
  return {...project,lastView:parseViewState(project.lastView),id:crypto.randomUUID(),name,ownerId:null,createdAt:now,updatedAt:now,
    shots:project.shots.map(({thumbnail:_removed,...s})=>({...s,id:crypto.randomUUID()}))};
}
export function exportProjectJson(project:Project):string {
  return JSON.stringify({...project,lastView:parseViewState(project.lastView),ownerId:null,shots:project.shots.map(({thumbnail:_removed,...s})=>s)},null,2);
}
export function importProjectJson(json:string):Project {
  try {
    if(new TextEncoder().encode(json).length>MAX_PROJECT_JSON_BYTES)throw new Error('Oversized backup');
    const raw=JSON.parse(json),p=parseProject(raw);
    if(!p || !p.id.trim() || !p.name.trim() || p.shots.length!==raw.shots.length || new Set(p.shots.map(s=>s.id)).size!==p.shots.length ||
      !DRONE_PROFILES.some(d=>d.id===p.droneProfileId) || (raw.lastView!=null && !p.lastView))throw new Error('Invalid project');
    for(const shot of p.shots) {if(!shot.id.trim())throw new Error('Invalid shot ID');editShot(shot,{});}
    if(p.lastView) {
      const profile=DRONE_PROFILES.find(d=>d.id===p.lastView!.profileId);
      if(!profile || !profile.lenses[p.lastView.lensIndex] || p.lastView.pitch<profile.gimbalPitchRange[0] || p.lastView.pitch>profile.gimbalPitchRange[1])throw new Error('Invalid view');
    }
    return copyProject(p,p.name);
  }catch {throw new Error(t('projects.invalid'));}
}
