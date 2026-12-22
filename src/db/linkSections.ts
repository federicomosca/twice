import { getProjectConfig } from './queries'
import type { Project } from './types'

/** Which link blocks a Project, its Temi and its Items show. */
export function linkSections(project: Project | null | undefined): {
  showUrls: boolean
  showLocalPaths: boolean
} {
  if (!project) return { showUrls: true, showLocalPaths: true }
  const config = getProjectConfig(project)
  return {
    showUrls: Boolean(config.project_urls),
    showLocalPaths: Boolean(config.project_local_paths),
  }
}
