/** The tree: the projects with their Topics and Items inside, all read at once. */
import { sortItems, sortTopicsInProject } from '../lib/sort'
import { mapAccount } from './accounts'
import { mapItem } from './items'
import { getProject, mapProject } from './projects'
import { allRows } from './rows'
import { mapTopic } from './topics'
import type { Item, Project, Topic, Tree, TreeProject } from './types'

function nest(projects: Project[], topics: Topic[], items: Item[]): TreeProject[] {
  const topicsOf = Map.groupBy(topics, (topic) => topic.project_id)
  const itemsOf = Map.groupBy(items, (item) => item.topic_id)
  const looseOf = Map.groupBy(itemsOf.get(null) ?? [], (item) => item.project_id)
  return projects.map((project) => ({
    ...project,
    topics: sortTopicsInProject(
      (topicsOf.get(project.id) ?? []).map((topic) => ({
        ...topic,
        items: sortItems(itemsOf.get(topic.id) ?? []),
      })),
    ),
    looseItems: sortItems(looseOf.get(project.id) ?? []),
  }))
}

/** Every account and every project that is not archived. */
export function readTree(): Tree {
  const projects = nest(
    allRows(`SELECT * FROM projects WHERE archived = 0 ORDER BY name COLLATE NOCASE`).map(mapProject),
    allRows(`SELECT * FROM topics`).map(mapTopic),
    allRows(`SELECT * FROM items`).map(mapItem),
  )
  const projectsOf = Map.groupBy(projects, (project) => project.account_id)
  return {
    accounts: allRows(`SELECT * FROM accounts ORDER BY name COLLATE NOCASE`).map((row) => {
      const account = mapAccount(row)
      return { ...account, projects: projectsOf.get(account.id) ?? [] }
    }),
    unassigned: projectsOf.get(null) ?? [],
  }
}

/** One project, archived or not. */
export function getTreeProject(id: string): TreeProject | null {
  const project = getProject(id)
  if (!project) return null
  const of = { ':id': id }
  return nest(
    [project],
    allRows(`SELECT * FROM topics WHERE project_id = :id`, of).map(mapTopic),
    allRows(`SELECT * FROM items WHERE project_id = :id`, of).map(mapItem),
  )[0]
}
