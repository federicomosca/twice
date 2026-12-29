import type { Item, TreeAccount, TreeProject } from '../db/types'

export type TreeTopic = TreeProject['topics'][number]

/** Every project with its account; the projects without one come last. */
export function treeProjects(
  tree: TreeAccount[],
  unassigned: TreeProject[],
): { project: TreeProject; account: TreeAccount | null }[] {
  return [
    ...tree.flatMap((account) => account.projects.map((project) => ({ project, account }))),
    ...unassigned.map((project) => ({ project, account: null })),
  ]
}

/** Every Item of a project with its Topic; the Quick Items (no Topic) come last. */
export function projectItems(project: TreeProject): { item: Item; topic: TreeTopic | null }[] {
  return [
    ...project.topics.flatMap((topic) => topic.items.map((item) => ({ item, topic }))),
    ...project.looseItems.map((item) => ({ item, topic: null })),
  ]
}

/** The id of the Quick Items of a project, among the open ones of the tree. */
export const quickItemsId = (projectId: string) => `quick:${projectId}`
