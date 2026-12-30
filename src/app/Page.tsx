import { Fragment, type ReactNode } from 'react'
import { AccountsListView } from '../components/project/AccountsView'
import { AccountView } from '../components/project/AccountView'
import { ArchiveView } from '../components/project/ArchiveView'
import { CalendarView } from '../components/calendar/CalendarView'
import { DocumentsView } from '../components/overview/DocumentsView'
import { HomeView } from '../components/overview/HomeView'
import { ItemEditor } from '../components/item/ItemEditor'
import { BookPageView } from '../components/books/BookPageView'
import { BooksView } from '../components/books/BooksView'
import { BookView } from '../components/books/BookView'
import { ManualsView } from '../components/books/ManualsView'
import { KnowledgeView } from '../components/knowledge/KnowledgeView'
import { NewProjectView } from '../components/project/NewProjectView'
import { DailyNotesView, NoteEditorView } from '../components/notes/NotesView'
import { PipelineView } from '../components/overview/PipelineView'
import { ProjectsListView } from '../components/project/ProjectsView'
import { ProjectView } from '../components/project/ProjectView'
import { PropertiesEditorView } from '../components/settings/PropertiesEditorView'
import { ProgressReportView, ProgressListView } from '../components/overview/ProgressView'
import { PickupView } from '../components/overview/PickupView'
import { SettingsView } from '../components/settings/SettingsView'
import { TopicView } from '../components/topic/TopicView'
import { TimelineView } from '../components/time/TimelineView'
import { UpdatesView } from '../components/overview/UpdatesView'
import { VaultSettingsView } from '../components/settings/VaultSettingsView'
import { getAccount } from '../db/accounts'
import { getBook, getBookPage } from '../db/books'
import { getItem } from '../db/items'
import { getNote, isTodayNote } from '../db/notes'
import { getProgressReport } from '../db/progress'
import { getProject } from '../db/projects'
import { getTopic } from '../db/topics'
import { useApp } from './AppContext'

/** A page about one record, new for each; nothing if the record does not exist. */
function show<T extends { id: string }>(
  record: T | null,
  page: (record: T) => ReactNode,
): ReactNode {
  return record ? <Fragment key={record.id}>{page(record)}</Fragment> : null
}

/** The page on screen. */
export function Page({ onUpdateCheck }: { onUpdateCheck: (newVersion: string | null) => void }) {
  const { page } = useApp()
  switch (page.kind) {
    case 'home':
      return <HomeView />
    case 'updates':
      return <UpdatesView />
    case 'pickup':
      return <PickupView />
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
    case 'topic':
      return show(getTopic(page.id), (topic) => <TopicView topic={topic} />)
    case 'item':
      return show(getItem(page.id), (item) => <ItemEditor item={item} />)
    case 'knowledge':
      return show(getProject(page.id), (project) => <KnowledgeView project={project} pageId={page.pageId} />)

    case 'notes':
      return <DailyNotesView />
    case 'note':
      return show(getNote(page.id), (note) =>
        isTodayNote(note) ? <DailyNotesView /> : <NoteEditorView note={note} />,
      )
    case 'books':
      return <BooksView />
    case 'manuals':
      return <ManualsView />
    case 'book':
      return show(getBook(page.id), (book) => <BookView book={book} />)
    case 'book-page':
      return show(getBookPage(page.id), (bookPage) => <BookPageView page={bookPage} />)
    case 'progress':
      return <ProgressListView />
    case 'progress-report':
      return show(getProgressReport(page.id), (report) => <ProgressReportView report={report} />)

    case 'settings':
      return <SettingsView onUpdateCheck={onUpdateCheck} />
    case 'vault-settings':
    case 'vaults':
      return <VaultSettingsView />
    case 'properties-editor':
      return <PropertiesEditorView />
  }
}
