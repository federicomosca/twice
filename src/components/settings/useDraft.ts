/** The pages of Settings change a draft: nothing applies until Save. */
import { useState } from 'react'
import { useMissingFolder } from '../../hooks/useMissingFolder'
import { isDesktopApp } from '../../lib/desktop'

export function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

/** `saved` with the fields changed so far over it. */
export function useDraft<T extends object>(saved: T) {
  const [edits, setEdits] = useState<Partial<T>>({})
  const draft = { ...saved, ...edits }
  return {
    draft,
    dirty: !sameJson(draft, saved),
    patch: (fields: Partial<T>) => setEdits((now) => ({ ...now, ...fields })),
    save: (persist: (draft: T) => void) => {
      persist(draft)
      setEdits({})
    },
    cancel: () => setEdits({}),
  }
}

/** The draft of a section that writes in a folder, which must exist before Save. */
export function useFolderDraft<T extends { folder: string }>(
  load: () => T,
  persist: (draft: T) => void,
  /** Whether what it does with the folder is on. */
  usesFolder: (draft: T) => boolean,
) {
  const [saved, setSaved] = useState(load)
  const section = useDraft(saved)
  const folder = useMissingFolder()
  return {
    ...section,
    folder,
    save: () =>
      section.save((draft) => {
        persist({ ...draft, folder: draft.folder.trim() })
        setSaved(load())
      }),
    cancel: () => {
      folder.clearError()
      section.cancel()
    },
    /** True when the section can be saved now. */
    checkFolder: async (): Promise<boolean> => {
      folder.clearError()
      const path = section.draft.folder.trim()
      if (!section.dirty || !path || !isDesktopApp() || !usesFolder(section.draft)) return true
      return folder.check(path)
    },
  }
}
