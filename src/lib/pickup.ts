/** What the Pickup page shows: the work not finished, project by project. */
import type { Item, ItemStatus, Tree, TreeProject } from '../db/types'
import { isOpenItemStatus } from './itemStatus'
import { byName, compareProjects, sortTopics } from './sort'
import { treeProjects, type TreeTopic } from './tree'

/** Some Items of a Topic, or some Quick Items when there is no Topic. */
export type PickupSection = { topic: TreeTopic | null; items: Item[] }

export type PickupGroup = {
  project: TreeProject
  accountName: string
  sections: PickupSection[]
}

/** The Items with a wanted status, Topic by Topic; the Quick Items come last. */
function sectionsWith(
  project: TreeProject,
  wanted: (status: ItemStatus) => boolean,
): PickupSection[] {
  return [...sortTopics(project.topics), null]
    .map((topic) => ({
      topic,
      items: (topic?.items ?? project.looseItems).filter((item) => wanted(item.status)),
    }))
    .filter(({ items }) => items.length > 0)
}

/**
 * Each project once: among the active ones when an Item is to do or in
 * progress, among the others when all that is left is suspended.
 */
export function listPickup(tree: Tree): { active: PickupGroup[]; inactive: PickupGroup[] } {
  const active: PickupGroup[] = []
  const inactive: PickupGroup[] = []
  for (const { project, account } of treeProjects(tree)) {
    const open = sectionsWith(project, isOpenItemStatus)
    const openTopics = new Set(open.map(({ topic }) => topic))
    // A Topic with nothing open still shows what is suspended in it.
    const suspended = sectionsWith(project, (status) => status === 'suspended').filter(
      ({ topic }) => !openTopics.has(topic),
    )
    const all = [...open, ...suspended]
    if (all.length === 0) continue
    const group = {
      project,
      accountName: account?.name ?? '',
      sections: [...all.filter(({ topic }) => topic), ...all.filter(({ topic }) => !topic)],
    }
    if (open.length > 0) active.push(group)
    else inactive.push(group)
  }
  active.sort((a, b) => compareProjects(a.project, b.project))
  inactive.sort((a, b) => byName(a.project, b.project))
  return { active, inactive }
}
