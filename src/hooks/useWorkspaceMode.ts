import { useCallback, useEffect, useState } from 'react'
import {
  loadWorkspaceModePref,
  saveWorkspaceModePref,
  type WorkspaceMode,
} from '../lib/workspaceModePref'

const EVENT = 'twice-workspace-mode-change'

export function useWorkspaceMode(): {
  workspaceMode: WorkspaceMode
  setWorkspaceMode: (mode: WorkspaceMode) => void
} {
  const [workspaceMode, setState] = useState<WorkspaceMode>(() =>
    typeof window === 'undefined' ? 'single' : loadWorkspaceModePref(),
  )

  useEffect(() => {
    const onChange = () => setState(loadWorkspaceModePref())
    window.addEventListener(EVENT, onChange)
    return () => window.removeEventListener(EVENT, onChange)
  }, [])

  const setWorkspaceMode = useCallback((mode: WorkspaceMode) => {
    saveWorkspaceModePref(mode)
    setState(mode)
    window.dispatchEvent(new Event(EVENT))
  }, [])

  return { workspaceMode, setWorkspaceMode }
}
