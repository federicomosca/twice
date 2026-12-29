import type { ItemRelationMode } from '../db/types'
import { tr } from './i18n/tr'

const LABELS = { related: 'Related to', depends_on: 'Depends on', blocks: 'Blocks' }

/** The ways an Item relates to another, in the order they are listed. */
export const RELATION_MODES: ItemRelationMode[] = ['related', 'depends_on', 'blocks']

export const relationLabel = (mode: ItemRelationMode) => tr(LABELS[mode])
