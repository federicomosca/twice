import { Fragment, type ReactNode } from 'react'
import { AccountsListView } from '../components/project/AccountsView'
import { AccountView } from '../components/project/AccountView'
import { ArchiveView } from '../components/project/ArchiveView'
import { CalendarView } from '../components/calendar/CalendarView'
import { DocumentsView } from '../components/overview/DocumentsView'
import { HomeView } from '../components/overview/HomeView'
import { ItemEditor } from '../components/item/ItemEditor'
import { LessonEditorView, LessonsListView } from '../components/notes/LessonsView'
import { ManualView } from '../components/knowledge/ManualView'
import { NewProjectView } from '../components/project/NewProjectView'
import { DailyNotesView, NoteEditorView } from '../components/notes/NotesView'
import { PipelineView } from '../components/overview/PipelineView'
import { ProjectsListView } from '../components/project/ProjectsView'
import { ProjectView } from '../components/project/ProjectView'
import { PropertiesEditorView } from '../components/settings/PropertiesEditorView'
import { SalEditorView, SalListView } from '../components/overview/SalView'
import { SchematicView } from '../components/overview/SchematicView'
import { SettingsView } from '../components/settings/SettingsView'
import { TemaView } from '../components/topic/TemaView'
import { TimelineView } from '../components/time/TimelineView'
import { UpdatesView } from '../components/overview/UpdatesView'
import { WorkspaceSettingsView } from '../components/settings/WorkspaceSettingsView'
import { getAccount } from '../db/accounts'
import { getLesson } from '../db/books'
import { getItem } from '../db/items'
import { getNote, isTodayDailyNote } from '../db/notes'
import { getSal } from '../db/progress'
import { getProject } from '../db/projects'
import { getTema } from '../db/topics'
import type { UpdateCheckResult } from '../lib/appUpdater'
import { useApp } from './AppContext'

/** A page about one record, new for each; nothing if the record does not exist. */
function show<T extends { id: string }>(
  record: T | null,
  page: (record: T) => ReactNode,
): ReactNode {
  return record ? <Fragment key={record.id}>{page(record)}</Fragment> : null
}

/** The page on screen. */
export function Page({ onUpdateCheck }: { onUpdateCheck: (result: UpdateCheckResult) => void }) {
  const { page } = useApp()
  switch (page.kind) {
    case 'home':
      return <HomeView />
    case 'updates':
      return <UpdatesView />
    case 'schematic':
      return <SchematicView />
    case 'pipeline':
      return <PipelineView />
    case 'calendar':
      return <CalendarView />
    case 'timeline':
      return <TimelineView />
    case 'documents':
      return <DocumentsView />

    case 'accounts':
      return <AccountsListView />
    case 'account':
      return show(getAccount(page.id), (account) => <AccountView account={account} />)
    case 'projects':
      return <ProjectsListView />
    case 'new-project':
      return <NewProjectView key={page.accountId} accountId={page.accountId} />
    case 'archive':
      return <ArchiveView />
    case 'project':
      return show(getProject(page.id), (project) => <ProjectView project={project} />)
    case 'tema':
      return show(getTema(page.id), (tema) => <TemaView tema={tema} />)
    case 'item':
      return show(getItem(page.id), (item) => <ItemEditor item={item} />)
    case 'manual':
      return show(getProject(page.id), (project) => <ManualView project={project} pageId={page.pageId} />)

    case 'notes':
      return <DailyNotesView />
    case 'note':
      return show(getNote(page.id), (note) =>
        isTodayDailyNote(note) ? <DailyNotesView /> : <NoteEditorView note={note} />,
      )
    case 'lessons':
      return <LessonsListView />
    case 'lesson':
      return show(getLesson(page.id), (lesson) => <LessonEditorView lesson={lesson} />)
    case 'sals':
      return <SalListView />
    case 'sal':
      return show(getSal(page.id), (sal) => <SalEditorView sal={sal} />)

    case 'settings':
      return <SettingsView onUpdateCheck={onUpdateCheck} />
    case 'workspace-settings':
    case 'workspaces':
      return <WorkspaceSettingsView />
    case 'properties-editor':
      return <PropertiesEditorView />
  }
}
