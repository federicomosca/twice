import { shortcutLabel, type ShortcutId } from '../shortcutPref'
import type { AppLanguage } from '../languagePref'
import type { DefaultPageKind } from '../defaultPagePref'
import { MESSAGES_IT } from './messagesIt'

export type MessageKey = keyof typeof EN

const EN = {
  // Nav / chrome
  'nav.home': 'Home',
  'nav.updates': 'Updates',
  'nav.pickup': 'Pickup',
  'nav.pipeline': 'Pipeline',
  'nav.calendar': 'Calendar',
  'nav.time': 'Time',
  'nav.settings': 'Settings',
  'nav.workspaces': 'Vaults',
  'nav.notes': 'Notes',
  'nav.note': 'Note',
  'nav.learn': 'Books',
  'nav.sal': 'Progress',
  'nav.accounts': 'Accounts',
  'nav.documents': 'Documents',
  'nav.account': 'Account',
  'nav.projects': 'Projects',
  'nav.portfolio': 'Portfolio',
  'nav.archive': 'Archive',
  'nav.project': 'Project',
  'nav.tema': 'Topic',
  'nav.item': 'Item',
  'nav.workspace': 'Vault',
  'nav.importExport': 'Import / Export',
  'nav.brandHome': 'TWICE — cut once',

  // Common
  'common.on': 'On',
  'common.off': 'Off',
  'common.cancel': 'Cancel',
  'common.save': 'Save',
  'common.delete': 'Delete',
  'common.light': 'Light',
  'common.dark': 'Dark',

  // New project page
  'project.new': 'New project',
  'project.newLead':
    'Create a project. Account is optional — leave empty for solo work.',
  'project.accountOptional': 'Account (optional)',
  'project.accountNone': '— None —',
  'project.name': 'Project name',
  'project.namePlaceholder': 'e.g. Customer portal',
  'project.create': 'Create project',
  'project.add': 'Project',
  'project.sidebarLabel': 'Projects',
  'projects.empty': 'No projects yet. Create one with + Project.',
  'projects.noAccount': 'No account',
  'project.emptyHint': 'No projects yet. Use + Project to create one.',

  // Settings
  'settings.title': 'Settings',
  'settings.about': 'About',
  'settings.appearance': 'Appearance',
  'settings.language': 'Language',
  'settings.defaultPage.last': 'Last page',
  'settings.defaultPage': 'Open at start',
  'settings.theme': 'Theme',
  'settings.workspaceMode': 'Vault mode',
  'settings.workspaceModeHint':
    'Single: one vault. Multi: create and switch between vaults.',
  'settings.workspaceMode.single': 'Single',
  'settings.workspaceMode.multi': 'Multi',
  'settings.idleFlash': 'Taskbar idle flash',
  'settings.idleFlashHint':
    'Flash the taskbar when no timer has been running for a while.',
  'settings.officeArrival': 'Office arrival prompt',
  'settings.officeArrivalHint':
    'Ask for the arrival time on the first open of a weekday.',
  'settings.openOnCreate': 'Open on create',
  'settings.openOnCreateHint':
    'Open a record right after creating it.',
  'settings.openOnCreate.onTitle': 'Navigate to the new record',
  'settings.openOnCreate.offTitle': 'Stay on the current view',
  'settings.spellcheck': 'Spellcheck',
  'settings.spellcheck.offTitle': 'Spellcheck off',
  'settings.spellcheck.onTitle': 'Use the browser dictionary',
  'settings.openAtLogin': 'Open at Windows login',
  'settings.closeWindow': 'Close window',
  'settings.close.background': 'Background',
  'settings.close.backgroundTitle':
    'Hide to the system tray (open again from the tray)',
  'settings.close.quit': 'Quit',
  'settings.close.quitTitle': 'Exit the app when the window closes',
  'settings.updates': 'Updates',
  'settings.data': 'Data',
  'settings.encrypt': 'Encrypt data',
  'settings.exportAll': 'Export all vaults…',
  'settings.exportAllBusy': 'Exporting…',
  'settings.exportAllDone': 'Exported {n} vault dump(s).',
  'settings.exportAllEmpty': 'No vault dumps found to export.',

  // Office arrival
  'officeArrival.title': 'Office arrival',
  'officeArrival.arrival': 'Arrival',
  'officeArrival.notNow': 'Not now',
  'officeArrival.save': 'Save',

  // Home
  'home.title': 'Home',
  'home.lead':
    'Local work hub for accounts, projects, Topics, and Items — with Pickup, Pipeline, Progress, time tracking, notes, and Books.',
  'home.features': 'How it works',
  'home.updates': 'Updates',
  'home.openUpdates': 'Open updates history',
  'home.shortcuts': 'Shortcuts',

  // Time tracker
  'timeTracker.title': 'Time tracker',

  // Vaults (UI); code still uses workspace* ids
  'workspaces.new': 'Vault',
  'workspaces.vaults': 'Vaults',
  'workspaces.active': 'Active',
  'workspaces.singleHint':
    'Single-vault mode — this vault only. Switch to Multi in Settings to create or switch vaults.',
  'workspaces.settings': 'Vault settings',
  'workspaces.createTitle': 'Create new vault',
  'workspaces.createName': 'Vault name',
  'workspaces.createPlaceholder': 'e.g. Personal',
  'workspaces.createConfirm': 'Create',
  'workspaces.createImport': 'Import…',
  'workspaces.export': 'Export',
  'workspaces.import': 'Import',
  'workspaces.entity.project': 'Project Settings',
  'workspaces.entity.projectUrls': 'URLs',
  'workspaces.entity.projectLocalPaths': 'Local paths',
  'workspaces.entity.projectDocuments': 'Documents',
  'workspaces.entity.tema': 'Topic Settings',
  'workspaces.entity.propertiesEditor': 'Properties Editor',
  'workspaces.entity.logicalName': 'Logical name',
  'workspaces.entity.label': 'Label',
  'workspaces.entity.dueDates': 'Due dates',
  'workspaces.entity.priority': 'Priority',
  'workspaces.entity.stages': 'Stages',
  'workspaces.entity.types': 'Types',
  'workspaces.entity.statuses': 'Statuses',
  'workspaces.entity.artifactTags': 'Artifact tags',
  'workspaces.entity.addTag': 'Add tag',
  'workspaces.entity.noTags': 'No tags yet.',
  'workspaces.entity.tagPlaceholder': 'Tag',
  'nav.workspaceSettings': 'Vault settings',
  'nav.workspacePick': 'Switch vault',
  'nav.workspaceAdd': '+ Create new vault',
  'nav.propertiesEditor': 'Properties Editor',
} as const

export function translate(lang: AppLanguage, key: MessageKey): string {
  const italian = lang === 'it' ? MESSAGES_IT[key] : undefined
  // {key:id} shows the user's own shortcut for that action.
  return (italian ?? EN[key] ?? key).replace(/\{key:(\w+)\}/g, (_, id: ShortcutId) =>
    shortcutLabel(id),
  )
}

export function defaultPageLabel(
  lang: AppLanguage,
  page: DefaultPageKind,
): string {
  switch (page) {
    case 'last':
      return translate(lang, 'settings.defaultPage.last')
    case 'home':
      return translate(lang, 'nav.home')
    case 'schematic':
      return translate(lang, 'nav.pickup')
    case 'pipeline':
      return translate(lang, 'nav.pipeline')
    case 'sals':
      return translate(lang, 'nav.sal')
    case 'notes':
      return translate(lang, 'nav.notes')
    case 'timeline':
      return translate(lang, 'nav.time')
    case 'lessons':
      return translate(lang, 'nav.learn')
    case 'calendar':
      return translate(lang, 'nav.calendar')
    case 'accounts':
      return translate(lang, 'nav.accounts')
    case 'documents':
      return translate(lang, 'nav.documents')
    case 'projects':
      return translate(lang, 'nav.projects')
    case 'workspaces':
      return translate(lang, 'nav.workspaces')
    case 'settings':
      return translate(lang, 'nav.settings')
  }
}

export const DEFAULT_PAGE_OPTIONS: DefaultPageKind[] = [
  'last',
  'home',
  'schematic',
  'pipeline',
  'sals',
  'notes',
  'projects',
  'timeline',
  'lessons',
  'calendar',
  'accounts',
  'documents',
  'workspaces',
  'settings',
]
