import type { ProjectStore } from '../storage/ProjectStore';
import { createProject, type Project } from './project';

export async function loadOrCreateProject(store: ProjectStore): Promise<Project> {
  const [latest] = await store.list();
  if (latest) {
    const project = await store.get(latest.id);
    if (project) return project;
  }
  const created = createProject();
  try {
    await store.save(created);
  } catch {
    // The app still works in memory; AppStore will surface later save errors.
  }
  return created;
}
