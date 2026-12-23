/** What the note editor needs from the app to link and open its elements. */
import { createContext } from 'react'
import type { NavSelection } from '../db/types'
import type { SwitcherHit } from './quickSearch'

export type EntityLinks = {
  search: (query: string) => SwitcherHit[]
  open: (selection: NavSelection) => void
  /** Changes when the vault does, so that names are read again. */
  tick: number
}

export const EntityLinksContext = createContext<EntityLinks | null>(null)
