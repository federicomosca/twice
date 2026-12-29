/** The Pickup page: what is still open, project by project. */
import { compareTemi, sortItems } from '../lib/itemSort'
import { isOpenItemStatus, isPickupSuspendedStatus } from '../lib/itemStatus'
import { compareHotProjects, listTree, listUnassignedTreeProjects } from './projects'
import type { Item, ItemPriority, Project, TemaType, TreeProject } from './types'

export type SchematicTemaSection = {
  /** null = Quick Items (loose). */
  temaId: string | null
  temaTitle: string
  /** Tema type badge; null for Quick Items. */
  temaType: TemaType | null
  /** 1 = top; list badge only when 1. Quick Items use default 2. */
  temaPriority: ItemPriority
  openItems: Item[]
  /** All child items — Tema list color. Empty for Quick Items. */
  itemStatuses: Array<{ status: string }>
}

export type SchematicGroup = {
  project: Project
  accountName: string
  /** Open items grouped under Tema headers (then Quick Items). */
  sections: SchematicTemaSection[]
}

function schematicSectionsForProject(
  project: TreeProject,
  include: (status: string) => boolean,
): SchematicTemaSection[] {
  const sections: SchematicTemaSection[] = []
  for (const tema of project.temi) {
    const openItems = sortItems(
      tema.items.filter((i) => include(i.status)),
      () => tema.stage,
    )
    if (openItems.length === 0) continue
    sections.push({
      temaId: tema.id,
      temaTitle: tema.title,
      temaType: tema.tema_type,
      temaPriority: tema.priority,
      openItems,
      itemStatuses: tema.items.map((i) => ({ status: i.status })),
    })
  }
  const looseOpen = sortItems(
    project.looseItems.filter((i) => include(i.status)),
  )
  if (looseOpen.length > 0) {
    sections.push({
      temaId: null,
      temaTitle: 'Quick Items',
      temaType: null,
      temaPriority: 2,
      openItems: looseOpen,
      itemStatuses: [],
    })
  }
  if (sections.length === 0) return sections
  sections.sort((a, b) => {
    if (a.temaId == null) return 1
    if (b.temaId == null) return -1
    const temaA = project.temi.find((t) => t.id === a.temaId)
    const temaB = project.temi.find((t) => t.id === b.temaId)
    if (temaA && temaB) return compareTemi(temaA, temaB)
    return a.temaTitle.localeCompare(b.temaTitle, undefined, {
      sensitivity: 'base',
    })
  })
  return sections
}

function compareSchematicGroups(a: SchematicGroup, b: SchematicGroup): number {
  if (a.project.hot !== b.project.hot) return a.project.hot ? -1 : 1
  if (a.project.hot && b.project.hot) {
    return compareHotProjects(a.project, b.project)
  }
  return a.project.name.localeCompare(b.project.name, undefined, {
    sensitivity: 'base',
  })
}

/**
 * Pickup sections for a project that has open work: Temi with to do / in
 * progress items first (open items only), then Temi with only suspended items,
 * then Quick Items (open, or suspended when nothing is open there).
 */
function activePickupSections(
  open: SchematicTemaSection[],
  suspended: SchematicTemaSection[],
): SchematicTemaSection[] {
  const openTemaIds = new Set(
    open.filter((s) => s.temaId != null).map((s) => s.temaId),
  )
  const openTemi = open.filter((s) => s.temaId != null)
  const suspendedTemi = suspended.filter(
    (s) => s.temaId != null && !openTemaIds.has(s.temaId),
  )
  const quick =
    open.find((s) => s.temaId == null) ??
    suspended.find((s) => s.temaId == null)
  return [...openTemi, ...suspendedTemi, ...(quick ? [quick] : [])]
}

export type SchematicPickup = {
  /** Projects with ≥1 to do / in progress item (Hot first). */
  active: SchematicGroup[]
  /** Projects with no open item but ≥1 suspended one (Done stays out). */
  inactive: SchematicGroup[]
}

/**
 * Pickup: each project appears once. Any to do / in progress item puts it in
 * `active`; otherwise suspended-only projects go to `inactive` (bottom).
 */
export function listSchematicPickup(): SchematicPickup {
  const active: SchematicGroup[] = []
  const inactive: SchematicGroup[] = []
  const visit = (project: TreeProject, accountName: string) => {
    const open = schematicSectionsForProject(project, isOpenItemStatus)
    const suspended = schematicSectionsForProject(
      project,
      isPickupSuspendedStatus,
    )
    if (open.length > 0) {
      active.push({
        project,
        accountName,
        sections: activePickupSections(open, suspended),
      })
    } else if (suspended.length > 0) {
      inactive.push({ project, accountName, sections: suspended })
    }
  }
  for (const account of listTree()) {
    for (const project of account.projects) visit(project, account.name)
  }
  for (const project of listUnassignedTreeProjects()) visit(project, '')
  active.sort(compareSchematicGroups)
  // Hot alone is not enough: suspended-only projects sort by name.
  inactive.sort((a, b) =>
    a.project.name.localeCompare(b.project.name, undefined, {
      sensitivity: 'base',
    }),
  )
  return { active, inactive }
}
