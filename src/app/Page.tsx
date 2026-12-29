import { Fragment, type ReactNode } from 'react'
import { AccountsListView } from '../components/AccountsView'
import { AccountView } from '../components/AccountView'
import { ArchiveView } from '../components/ArchiveView'
import { CalendarView } from '../components/CalendarView'
import { DocumentsView } from '../components/DocumentsView'
import { HomeView } from '../components/HomeView'
import { ItemEditor } from '../components/ItemEditor'
import { LessonEditorView, LessonsListView } from '../components/LessonsView'
import { ManualView } from '../components/ManualView'
import { NewProjectView } from '../components/NewProjectView'
import { DailyNotesView, NoteEditorView } from '../components/NotesView'
import { PipelineView } from '../components/PipelineView'
import { ProjectsListView } from '../components/ProjectsView'
import { ProjectView } from '../components/ProjectView'
import { PropertiesEditorView } from '../components/PropertiesEditorView'
import { SalEditorView, SalListView } from '../components/SalView'
import { SchematicView } from '../components/SchematicView'
import { SettingsView } from '../components/SettingsView'
import { TemaView } from '../components/TemaView'
import { TimelineView } from '../components/TimelineView'
import { UpdatesView } from '../components/UpdatesView'
import { WorkspaceSettingsView } from '../components/WorkspaceSettingsView'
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
