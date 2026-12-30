import { createContext, useContext } from 'react'
import type { NavSelection, Tree } from '../db/types'
import type { Vault } from './useVault'

/** What the “new …” dialog is asked to create, and where. */
export type NewRecord =
  | { type: 'account' }
  | { type: 'note' }
  | { type: 'book' }
  /** Without a `projectId` the dialog asks for it. */
  | { type: 'topic'; projectId?: string; dueAt?: string }
  | {
      type: 'item'
      projectId?: string
      topicId?: string | null
      dueAt?: string
      /** Offers to relate the new Item to this one. */
      relateToItemId?: string
    }

export type Deletion = {
  title: string
  message: string
  run: () => void
  /** Shown once deleted. */
  done?: string
  /** The page that opens then, when the one on screen is gone. */
  after?: NavSelection
}

/** What every page can ask of the app, instead of receiving it as props. */
export type AppContextValue = {
  /** The page on screen. */
  page: NavSelection
  /** Open a page; “Back to” returns to the current one. In the sidebar, to the one that holds it. */
  open: (page: NavSelection) => void
  /** Open a page in place of the current one. */
  replace: (page: NavSelection) => void
  /** Go to the page this one was opened from, or to `fallback` when there is none. */
  back: (fallback: NavSelection) => void
  /** The page this one was opened from. */
  previous: NavSelection | null
  /** Open a record just created, if the user wants so (Settings, “Open on create”). */
  openCreated: (page: NavSelection) => void
  openNotes: () => void
  openTodayProgress: () => void

  /** Everything not archived: the pages that list projects or Items start from here. */
  tree: Tree
  /** Show the vault as it is now: call it after each change. */
  refresh: () => void
  /** For the fields one types in: runs a change whose `refresh` waits for a pause. */
  typing: (change: () => void) => void
  /** Changes at each `refresh`: a `useMemo` that reads the vault names it, to read again. */
  tick: number
  vault: Vault

  /** A short message at the bottom; `path` adds a button that shows the file. */
  flash: (message: string, path?: string) => void
  create: (record: NewRecord) => void
  /** Ask, then delete. */
  askDelete: (deletion: Deletion) => void
  /** Propose to write about this Topic in the Knowledge of its project. */
  askForKnowledge: (topicId: string, closing?: boolean) => void
}

export const AppContext = createContext<AppContextValue | null>(null)

export function useApp(): AppContextValue {
  const app = useContext(AppContext)
  if (!app) throw new Error('useApp needs AppContext around it')
  return app
}
