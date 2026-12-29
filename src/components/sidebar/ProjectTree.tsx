import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { useApp } from '../../app/AppContext'
import { compareHotProjects } from '../../db/projects'
import type { TreeProject } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { projectItems, treeProjects, quickItemsId } from '../../lib/tree'
import {
  IconAccount,
  IconCollapse,
  IconExpand,
  IconPlus,
  IconProject,
} from '../common/KindIcons'
import { ProjectBranch } from './ProjectBranch'

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })

/** The projects with something to do first, then in the order the user gave them. */
function compareHot(a: TreeProject, b: TreeProject): number {
  const [aToDo, bToDo] = [a, b].map((project) =>
    projectItems(project).some(({ item }) => item.status === 'todo'),
  )
  if (aToDo !== bToDo) return aToDo ? -1 : 1
  return compareHotProjects(a, b)
}

/** The Hot projects, then the others by account, with their Topics and Items. */
export function ProjectTree() {
  const { page, open, tree, unassignedProjects } = useApp()
  /** The projects and Topics open in the tree. */
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(new Set())

  const projects = useMemo(
    () => treeProjects(tree, unassignedProjects).map(({ project }) => project),
    [tree, unassignedProjects],
  )
  const hot = projects.filter((project) => project.hot).sort(compareHot)
  const groups = [...tree]
    .sort(byName)
    .map((account) => ({
      account,
      projects: account.projects.filter((project) => !project.hot).sort(byName),
    }))
    .filter((group) => group.projects.length > 0)
  const unassigned = unassignedProjects.filter((project) => !project.hot).sort(byName)

  // Open whatever contains the Topic or Item on screen.
  useEffect(() => {
    if (page.kind !== 'topic' && page.kind !== 'item') return
    for (const project of projects) {
      const topic = project.topics.find(
        ({ id, items }) => id === page.id || items.some((item) => item.id === page.id),
      )
      const quick = project.looseItems.some((item) => item.id === page.id)
      if (!topic && !quick) continue
      setOpenIds((ids) => {
        const next = new Set(ids).add(project.id)
        if (quick) return next.add(quickItemsId(project.id))
        return topic && page.kind === 'item' ? next.add(topic.id) : next
      })
      return
    }
  }, [page, projects])

  const toggle = (id: string) =>
    setOpenIds((ids) => {
      const next = new Set(ids)
      if (!next.delete(id)) next.add(id)
      return next
    })
  const openAll = () =>
    setOpenIds(
      new Set(
        projects.flatMap((p) => [p.id, quickItemsId(p.id), ...p.topics.map((topic) => topic.id)]),
      ),
    )

  const branches = (list: TreeProject[]) =>
    list.map((project) => (
      <ProjectBranch key={project.id} project={project} openIds={openIds} onToggle={toggle} />
    ))

  return (
    <>
      <div className="sidebar-toolbar">
        <button
          type="button"
          className={`sidebar-label sidebar-label-btn${page.kind === 'projects' ? ' active' : ''}`}
          onClick={() => open({ kind: 'projects' })}
          title={tr('Projects')}
        >
          {tr('Projects')}
        </button>
        <div className="toolbar-actions">
          <ToolbarButton label={tr('Collapse all')} onClick={() => setOpenIds(new Set())}>
            <IconCollapse className="toolbar-icon" />
          </ToolbarButton>
          <ToolbarButton label={tr('Expand all')} onClick={openAll}>
            <IconExpand className="toolbar-icon" />
          </ToolbarButton>
          <ToolbarButton
            label={tr('New project')}
            className={`add-action sidebar-add-project${page.kind === 'new-project' ? ' active' : ''}`}
            onClick={() => open({ kind: 'new-project' })}
          >
            <IconPlus className="toolbar-icon" />
          </ToolbarButton>
        </div>
      </div>

      <nav className="tree">
        {projects.length === 0 ? (
          <p className="empty-hint">{tr('No projects yet. Use + Project to create one.')}</p>
        ) : null}
        {hot.length > 0 ? (
          <div className="tree-account-group tree-hot-group">
            <div className="tree-account-heading tree-hot-heading">
              <span className="tree-account-heading-label">{tr('HOT')}</span>
            </div>
            {branches(hot)}
          </div>
        ) : null}
        {groups.map(({ account, projects }) => (
          <div key={account.id} className="tree-account-group">
            <div
              className="tree-account-heading"
              style={{ '--account-color': account.color } as CSSProperties}
            >
              <span
                className="tree-account-dot"
                style={{ background: account.color }}
                aria-hidden
              />
              <IconAccount className="kind-icon tree-account-heading-icon" />
              <span className="tree-account-heading-label">{account.name}</span>
            </div>
            {branches(projects)}
          </div>
        ))}
        {unassigned.length > 0 ? (
          <div className="tree-account-group">
            <div className="tree-account-heading">
              <IconProject className="kind-icon tree-account-heading-icon" />
              <span className="tree-account-heading-label">{tr('No account')}</span>
            </div>
            {branches(unassigned)}
          </div>
        ) : null}
        <button
          type="button"
          className={`tree-archive-link ${page.kind === 'archive' ? 'active' : ''}`}
          onClick={() => open({ kind: 'archive' })}
        >{tr('Archive')}</button>
      </nav>
    </>
  )
}

function ToolbarButton(props: {
  label: string
  className?: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      className={`ghost tiny-icon ${props.className ?? ''}`.trim()}
      onClick={props.onClick}
      title={props.label}
      aria-label={props.label}
    >
      {props.children}
    </button>
  )
}
