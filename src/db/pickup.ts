/** The Pickup page: what is still open, project by project. */
import { treeProjects } from '../lib/tree'
import { compareTopics, sortItems } from '../lib/itemSort'
import { isOpenItemStatus, isPickupSuspendedStatus } from '../lib/itemStatus'
import { compareHotProjects, listTree, listUnassignedTreeProjects } from './projects'
import type { Item, ItemPriority, Project, TopicType, TreeProject } from './types'

export type PickupTopicSection = {
  /** null = Quick Items (loose). */
  topicId: string | null
  topicTitle: string
  /** Topic type badge; null for Quick Items. */
  topicType: TopicType | null
  /** 1 = top; list badge only when 1. Quick Items use default 2. */
  topicPriority: ItemPriority
  openItems: Item[]
  /** All child items — Topic list color. Empty for Quick Items. */
  itemStatuses: Array<{ status: string }>
}

export type PickupGroup = {
  project: Project
  accountName: string
  /** Open items grouped under Topic headers (then Quick Items). */
  sections: PickupTopicSection[]
}

function pickupSectionsForProject(
  project: TreeProject,
  include: (status: string) => boolean,
): PickupTopicSection[] {
  const sections: PickupTopicSection[] = []
  for (const topic of project.topics) {
    const openItems = sortItems(
      topic.items.filter((i) => include(i.status)),
      () => topic.stage,
    )
    if (openItems.length === 0) continue
    sections.push({
      topicId: topic.id,
      topicTitle: topic.title,
      topicType: topic.topic_type,
      topicPriority: topic.priority,
      openItems,
      itemStatuses: topic.items.map((i) => ({ status: i.status })),
    })
  }
  const looseOpen = sortItems(
    project.looseItems.filter((i) => include(i.status)),
  )
  if (looseOpen.length > 0) {
    sections.push({
      topicId: null,
      topicTitle: 'Quick Items',
      topicType: null,
      topicPriority: 2,
      openItems: looseOpen,
      itemStatuses: [],
    })
  }
  if (sections.length === 0) return sections
  sections.sort((a, b) => {
    if (a.topicId == null) return 1
    if (b.topicId == null) return -1
    const topicA = project.topics.find((t) => t.id === a.topicId)
    const topicB = project.topics.find((t) => t.id === b.topicId)
    if (topicA && topicB) return compareTopics(topicA, topicB)
    return a.topicTitle.localeCompare(b.topicTitle, undefined, {
      sensitivity: 'base',
    })
  })
  return sections
}

function comparePickupGroups(a: PickupGroup, b: PickupGroup): number {
  if (a.project.hot !== b.project.hot) return a.project.hot ? -1 : 1
  if (a.project.hot && b.project.hot) {
    return compareHotProjects(a.project, b.project)
  }
  return a.project.name.localeCompare(b.project.name, undefined, {
    sensitivity: 'base',
  })
}

/**
 * Pickup sections for a project that has open work: Topics with to do / in
 * progress items first (open items only), then Topics with only suspended items,
 * then Quick Items (open, or suspended when nothing is open there).
 */
function activePickupSections(
  open: PickupTopicSection[],
  suspended: PickupTopicSection[],
): PickupTopicSection[] {
  const openTopicIds = new Set(
    open.filter((s) => s.topicId != null).map((s) => s.topicId),
  )
  const openTopics = open.filter((s) => s.topicId != null)
  const suspendedTopics = suspended.filter(
    (s) => s.topicId != null && !openTopicIds.has(s.topicId),
  )
  const quick =
    open.find((s) => s.topicId == null) ??
    suspended.find((s) => s.topicId == null)
  return [...openTopics, ...suspendedTopics, ...(quick ? [quick] : [])]
}

export type Pickup = {
  /** Projects with ≥1 to do / in progress item (Hot first). */
  active: PickupGroup[]
  /** Projects with no open item but ≥1 suspended one (Done stays out). */
  inactive: PickupGroup[]
}

/**
 * Pickup: each project appears once. Any to do / in progress item puts it in
 * `active`; otherwise suspended-only projects go to `inactive` (bottom).
 */
export function listPickup(): Pickup {
  const active: PickupGroup[] = []
  const inactive: PickupGroup[] = []
  for (const { project, account } of treeProjects(listTree(), listUnassignedTreeProjects())) {
    const accountName = account?.name ?? ''
    const open = pickupSectionsForProject(project, isOpenItemStatus)
    const suspended = pickupSectionsForProject(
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
  active.sort(comparePickupGroups)
  // Hot alone is not enough: suspended-only projects sort by name.
  inactive.sort((a, b) =>
    a.project.name.localeCompare(b.project.name, undefined, {
      sensitivity: 'base',
    }),
  )
  return { active, inactive }
}
