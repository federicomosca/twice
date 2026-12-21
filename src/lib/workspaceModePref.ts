export type WorkspaceMode = 'single' | 'multi'

const KEY = 'twice.workspaceMode.v1'

/**
 * Workspace mode: single (mono, default) or multi.
 * Single hides create/switch chrome; multi keeps full vault list.
 */
export function loadWorkspaceModePref(): WorkspaceMode {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw === 'single' || raw === 'multi') return raw
    // Aliases
    if (raw === 'mono') return 'single'
  } catch {
    /* ignore */
  }
  return 'single'
}

export function saveWorkspaceModePref(mode: WorkspaceMode): void {
  try {
    localStorage.setItem(KEY, mode)
  } catch {
    /* ignore */
  }
}
