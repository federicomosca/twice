import type { WorkspaceSettings } from '../db/types'
import { boolPref } from './boolPref'
import type { ShortcutId } from './shortcutPref'

/**
 * Short help behind the “?” of each page: the question the page answers, what
 * is on it, and the first thing to do. Written in English, shown through `tr`.
 * `**words**` are the names of controls, shown in bold.
 */
export type PageHelpText = {
  question: string
  about: string
  start: string
  shortcut?: ShortcutId
}

export const PAGE_HELP = {
  pickup: {
    question: 'Where was I?',
    about: 'Everything still open, project by project. HOT projects come first.',
    start: 'open a project, add a Topic and its first Item. It will show up here.',
    shortcut: 'pickup',
  },
  pipeline: {
    question: 'What is still to be released?',
    about: 'Finished components on their way to production. A Topic leaves the last column when all its Items are done and released.',
    start:
      'on an Item turn on **Release artifact**, name the component and mark the Item **Done**. It will show up here.',
    shortcut: 'pipeline',
  },
  progress: {
    question: 'Where do we stand?',
    about: 'The state of each project, day by day, with your notes for the next meeting.',
    start: 'write under a project what happened and what comes next.',
    shortcut: 'sal',
  },
  time: {
    question: 'How long did it take?',
    about: 'Your tracked hours by account, project or topic, ready to export.',
    start: 'press **Start timer** when you begin working. Your hours will show up here.',
    shortcut: 'time',
  },
  calendar: {
    question: 'What is due this week?',
    about: 'Due dates and planned work, day by day.',
    start: 'click a day and add a Topic or an Item to it.',
    shortcut: 'calendar',
  },
  notes: {
    question: 'Where do I write this down?',
    about: 'Today’s note is always open. Your other notes are listed below it.',
    start: 'just type. Press **New note** when something deserves a note of its own.',
    shortcut: 'notes',
  },
  books: {
    question: 'Haven’t I solved this before?',
    about: 'What you learnt, one page per problem, collected in Books.',
    start: 'press **New page**, or the book button on an Item you have solved.',
    shortcut: 'learn',
  },
  manual: {
    question: 'What does this software do today?',
    about: 'The Knowledge of a project: one page per area, with links to the Topics behind it.',
    start: 'create an area, or write a few lines when a Topic closes. Type [[ to link a Topic.',
    shortcut: 'knowledge',
  },
  documents: {
    question: 'Where did I put that file?',
    about: 'Every document you imported, linked to your work or not.',
    start: 'press **Import** or drop a file here. You can link it to a project, Topic, Item or note later.',
    shortcut: 'documents',
  },
  accounts: {
    question: 'Who do I work for?',
    about: 'Your clients. Each account holds its own projects.',
    start: 'create an account with the name of a client, then add a project to it.',
    shortcut: 'portfolio',
  },
  projects: {
    question: 'What am I working on?',
    about: 'All your projects, grouped by client.',
    start: 'create a project and open it to add its Topics.',
    shortcut: 'portfolio',
  },
  account: {
    question: 'What do I do for this client?',
    about: 'The projects, the notes and the tracked time of one client.',
    start: 'add a project, or write down what is worth remembering about the client.',
  },
  project: {
    question: 'What is in this project?',
    about: 'A project is made of Topics: problems to solve or things to build.',
    start: 'add a **Topic**. An Item with no Topic goes under **Quick Items**.',
    shortcut: 'newTopic',
  },
  topic: {
    question: 'What do I want to achieve?',
    about: 'A Topic is a goal. Its Items are the steps to get there.',
    start: 'add the first **Item**, then the ones that follow.',
    shortcut: 'newItem',
  },
  item: {
    question: 'What is the next step?',
    about: 'An Item is a single step, with its notes, status, due date and time.',
    start: 'write what you need in the notes and change the status as you go.',
    shortcut: 'newItem',
  },
  archive: {
    question: 'Where are the closed projects?',
    about: 'Projects you archived. Nothing is lost.',
    start: 'archive a project from its page. **Restore** brings it back.',
  },
  properties: {
    question: 'Do the words fit my work?',
    about: 'The stages, types, statuses and priorities you find on Topics and Items.',
    start: 'rename a label to match the words you use.',
  },
  vaultSettings: {
    question: 'How do I set up this vault?',
    about: 'The vault holds all your work. Here you choose its pages and protect its data.',
    start: 'turn on the live backup in the **Data** section.',
  },
  settings: {
    question: 'How do I want Twice to work?',
    about: 'Language, theme, shortcuts and updates. They apply to every vault on this PC.',
    start: 'choose which page opens at start.',
  },
} as const satisfies Record<string, PageHelpText>

export type PageHelpId = keyof typeof PAGE_HELP

const SEEN_KEY = 'twice.pageHelpSeen.v1'
const FAREWELL_KEY = 'twice.pageHelpFarewell.v1'

/** Whether the “?” are shown. Turned off once every one has been opened. */
export const pageHelpPref = boolPref('twice.pageHelp.v1', true)

/** Window event fired when an open help is closed, leaving the page included. */
export const PAGE_HELP_CLOSED_EVENT = 'twice-page-help-closed'

function loadSeen(): string[] {
  try {
    const seen: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]')
    return Array.isArray(seen) ? seen.map(String) : []
  } catch {
    return []
  }
}

/** True once the help of this page has been opened on this PC. */
export function isPageHelpSeen(page: PageHelpId): boolean {
  return loadSeen().includes(page)
}

export function markPageHelpSeen(page: PageHelpId): void {
  try {
    localStorage.setItem(
      SEEN_KEY,
      JSON.stringify([...new Set([...loadSeen(), page])]),
    )
  } catch {
    /* ignore */
  }
}

/** The pages a vault shows: hidden features cannot be asked to be opened. */
export function reachableHelpPages(s: WorkspaceSettings): PageHelpId[] {
  const hidden: Partial<Record<PageHelpId, boolean>> = {
    pipeline: !s.nav_pipeline,
    time: !s.show_time_tracking,
    calendar: !s.nav_calendar,
    books: !s.nav_learn,
    accounts: !s.accounts_enabled,
    account: !s.accounts_enabled,
  }
  return (Object.keys(PAGE_HELP) as PageHelpId[]).filter((id) => !hidden[id])
}

/** True when the user has to be told, once, that the “?” are going away. */
export function isHelpFarewellDue(s: WorkspaceSettings): boolean {
  try {
    if (localStorage.getItem(FAREWELL_KEY)) return false
  } catch {
    return false
  }
  return pageHelpPref.load() && reachableHelpPages(s).every(isPageHelpSeen)
}

export function markHelpFarewellShown(): void {
  try {
    localStorage.setItem(FAREWELL_KEY, '1')
  } catch {
    /* ignore */
  }
}
