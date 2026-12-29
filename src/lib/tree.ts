import type { Item, TreeAccount, TreeProject } from '../db/types'

export type TreeTema = TreeProject['temi'][number]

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
export function projectItems(project: TreeProject): { item: Item; tema: TreeTema | null }[] {
  return [
    ...project.temi.flatMap((tema) => tema.items.map((item) => ({ item, tema }))),
    ...project.looseItems.map((item) => ({ item, tema: null })),
  ]
}
