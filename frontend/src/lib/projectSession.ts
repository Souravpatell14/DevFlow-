const LAST_PROJECT_STORAGE_KEY = 'buildflow_last_project_id';

export function getLastActiveProjectId(): string | null {
  try {
    return window.localStorage.getItem(LAST_PROJECT_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setLastActiveProjectId(projectId: string): void {
  try {
    window.localStorage.setItem(LAST_PROJECT_STORAGE_KEY, projectId);
  } catch {
    // Ignore storage errors
  }
}

export function clearLastActiveProjectId(): void {
  try {
    window.localStorage.removeItem(LAST_PROJECT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
