/**
 * Projects and Accounts are two views of one section. The last one chosen is
 * the one the console button shows and opens.
 */
export type ProjectsView = 'projects' | 'accounts'

const KEY = 'twice.projectsView.v1'

export function loadProjectsView(): ProjectsView {
  try {
    return localStorage.getItem(KEY) === 'accounts' ? 'accounts' : 'projects'
  } catch {
    return 'projects'
  }
}

export function saveProjectsView(view: ProjectsView): void {
  try {
    localStorage.setItem(KEY, view)
  } catch {
    /* ignore */
  }
}
