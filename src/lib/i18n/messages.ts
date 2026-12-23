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
  'nav.account': 'Account',
  'nav.projects': 'Projects',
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
  'common.back': 'Back',
  'common.cancel': 'Cancel',
  'common.save': 'Save',
  'common.delete': 'Delete',
  'common.clear': 'Clear',
  'common.open': 'Open',
  'common.light': 'Light',
  'common.dark': 'Dark',
  'common.tracked': 'tracked',
  'common.created': 'created',
  'common.updated': 'updated',

  // New project page
  'project.new': 'New project',
  'project.newLead':
    'Create a project. Account is optional — leave empty for solo work.',
  'project.newLeadNoAccount': 'Create a project for this vault.',
  'project.accountOptional': 'Account (optional)',
  'project.accountNone': '— None —',
  'project.name': 'Project name',
  'project.namePlaceholder': 'e.g. Customer portal',
  'project.type': 'Type',
  'project.create': 'Create project',
  'project.add': 'Project',
  'project.sidebarLabel': 'Projects',
  'projects.empty': 'No projects yet. Create one with + Project.',
  'projects.noAccount': 'No account',
  'project.emptyHint': 'No projects yet. Use + Project to create one.',
  'project.emptyHintNoAccount': 'No projects yet. Use + Project to create one.',

  // Settings
  'settings.title': 'Settings',
  'settings.backWorkspace': '← Home',
  'settings.about': 'About',
  'settings.aboutBody':
    'Local-first work app — TWICE, cut once.',
  'settings.appearance': 'Appearance',
  'settings.appearanceHint': 'Light or dark theme for this browser.',
  'settings.language': 'Language',
  'settings.languageHint': 'Language of the app.',
  'settings.language.en': 'English',
  'settings.language.it': 'Italian',
  'settings.defaultPage': 'Open at start',
  'settings.defaultPage.last': 'Last page',
  'settings.theme': 'Theme',
  'settings.defaultPageHint':
    'Which page opens when the app starts (after What’s new, if any).',
  'settings.workspaceMode': 'Vault mode',
  'settings.workspaceModeHint':
    'Single: one vault. Multi: create and switch between vaults.',
  'settings.workspaceMode.single': 'Single',
  'settings.workspaceMode.multi': 'Multi',
  'settings.idleFlash': 'Taskbar idle flash',
  'settings.idleFlashHint':
    'Flash the taskbar after 23 minutes with no running timer.',
  'settings.encryptAllHint':
    'When on, Export all vaults asks for a password and encrypts plaintext dumps (AES-GCM). Vaults already encrypted stay as they are. Per-vault Encrypt data lives in Vault settings.',
  'settings.officeArrival': 'Office arrival prompt',
  'settings.officeArrivalHint':
    'Ask for the arrival time on the first open of a weekday.',
  'settings.replayTutorial': 'Guided tour',
  'settings.replayTutorialHint':
    'Walk through the main pages again, using your current vault as the example.',
  'settings.replayTutorialButton': 'Replay tutorial',
  'tutorial.next': 'Next',
  'tutorial.prev': 'Back',
  'tutorial.skip': 'Skip tour',
  'tutorial.done': 'Done',
  'tutorial.step': 'Step',
  'tutorial.welcome.title': 'Welcome to TWICE',
  'tutorial.welcome.body':
    'A short tour of a normal working day: open the app, see what is pending, work with a timer, take notes, prepare your Progress. The demo vault is only an example — nothing here changes your data.',
  'tutorial.arrival.title': 'Start with your arrival time',
  'tutorial.arrival.body':
    'Each morning the app can ask when you clocked in. Knowing it, you also know when your day ends: arriving at 8:15 with 8 hours plus a 1-hour break means leaving at 17:15.',
  'tutorial.arrival.toggle': 'Ask for my arrival time on the first open of each weekday',
  'tutorial.pickup.title': 'Pickup: your starting page',
  'tutorial.pickup.body':
    'Everything still open, sorted by priority — the most important at the top. This is where you land after opening the app ({key:pickup}).',
  'tutorial.containers.title': 'Everything lives in containers',
  'tutorial.containers.body':
    'An Item is the only real content. Everything else is a container: a Topic holds Items, a Project holds Topics, an Account (the customer) holds Projects, and the Vault holds it all. One Vault is usually enough; create more only if you want fully separate spaces.',
  'tutorial.temi.title': 'Topics and Items',
  'tutorial.temi.body':
    'A Topic is what you have to achieve at a macro level; its Items are the steps to get there. Items have a type (bug fix, new feature, change to an existing one) and follow the usual life cycle up to production. Use the + on a project to add a Topic.',
  'tutorial.pipeline.title': 'Pipeline: what still has to move',
  'tutorial.pipeline.body':
    'Not every finished Item is a component of the software. Turn on Release for the ones that are (a web resource, a plugin, a configuration record…). Once Done they wait here, per Topic, until you promote them from Dev to UAT to Production — then they disappear.',
  'tutorial.sal.title': 'Progress: the overview of all projects',
  'tutorial.sal.body':
    'See at a glance which projects are open, on stand-by, in production (nothing left to do) or archived because they are closed for good ({key:sal}).',
  'tutorial.salMemo.title': 'Progress as your memo',
  'tutorial.salMemo.body':
    'Before meeting your manager, review the Progress page: fix what changed and write down the next steps. You are never unprepared. Afterwards, turn what was asked into new Topics and Items.',
  'tutorial.time.title': 'Track time on every activity',
  'tutorial.time.body':
    'Start a timer on what you are doing. The Time dashboard then shows how long each project took ({key:time}).',
  'tutorial.calendar.title': 'Calendar',
  'tutorial.calendar.body':
    'Due dates, planned activities and your arrival markers, on a plain calendar ({key:calendar}).',
  'tutorial.notes.title': 'Notes, always ready',
  'tutorial.notes.body':
    'Press {key:notes} and type straight away: it lands in the daily note. Later you can keep it, move it into an Item, or mark it as Knowledge to tell lasting notes from quick ones.',
  'tutorial.learn.title': 'Books: your personal wiki',
  'tutorial.learn.body':
    'Whatever you learn while working goes here. From an Item, make it a page: the link remembers why the page exists — the problem you hit and solved.',
  'tutorial.finish.title': 'You are ready',
  'tutorial.finish.body':
    'Open the app, check Pickup, Calendar and Progress, work with a timer, keep notes and pages. You can read the same flow again on the Home page.',
  'settings.timeTracking': 'Time tracking UI',
  'settings.timeTrackingHint':
    'Moved to Vault settings — each vault controls Time tracking and additional nav.',
  'settings.openOnCreate': 'Open on create',
  'settings.openOnCreateHint':
    'Open a record right after creating it.',
  'settings.openOnCreate.onTitle': 'Navigate to the new record',
  'settings.openOnCreate.offTitle': 'Stay on the current view',
  'settings.spellcheck': 'Spellcheck',
  'settings.spellcheckHint':
    'Browser spellcheck in note editors. Default is off.',
  'settings.spellcheck.offTitle': 'Spellcheck off',
  'settings.spellcheck.onTitle': 'Use the browser dictionary',
  'settings.openAtLogin': 'Open at Windows login',
  'settings.openAtLoginHint':
    'When on, the desktop app starts at Windows sign-in (this user). Saved here; applied when TWICE runs as the desktop app. Off by default.',
  'settings.closeWindow': 'Close window',
  'settings.closeWindowHint':
    'When you close the main window: keep TWICE in the system tray, or quit completely. First close asks if you have not chosen yet.',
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
  'settings.exportAllHint':
    'Download a .b64 (or encrypted) dump for every vault — USB / backup. Per-vault import/export lives in Vault settings.',
  'settings.exportAllDone': 'Exported {n} vault dump(s).',
  'settings.exportAllEmpty': 'No vault dumps found to export.',

  // Office arrival
  'officeArrival.title': 'Office arrival',
  'officeArrival.lead':
    'First open today — set when you arrived. Expected leave is arrival + 9 hours (Calendar marker only; no time track).',
  'officeArrival.saved': 'Office arrival saved · leave marker +9h on Calendar',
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
  'home.feature.tree.title': 'Accounts → Projects → Topics → Items',
  'home.feature.tree.body':
    'Organize client work in a tree. Topics group related Items; Items carry status and priority.',
  'home.feature.pickup.title': 'Pickup',
  'home.feature.pickup.body':
    'To do and in-progress Items across projects, grouped by Topic — Hot first. Suspended at the bottom.',
  'home.feature.pipeline.title': 'Pipeline',
  'home.feature.pipeline.body':
    'Board of Topics in Think, DEV, and UAT — change stage on the Topic page.',
  'home.feature.sal.title': 'Progress',
  'home.feature.sal.body':
    'Daily status for projects: Hot, online/offline, phase (when the project type enables it), and notes for the day.',
  'home.feature.time.title': 'Time',
  'home.feature.time.body':
    'Track time on Items and Topics; filter by account, project, and period in grid or list.',
  'home.feature.notes.title': 'Notes, Books & Calendar',
  'home.feature.notes.body':
    'Daily and free notes (knowledge / question flags), pages in Books copied from knowledge notes or Items, and Topic due dates.',
  'home.feature.workspaces.title': 'Vaults',
  'home.feature.workspaces.body':
    'Local-only data. Manage vaults from Vault settings (vault icon next to app Settings); export/import a .b64 dump there. Optional encryption per vault. App Settings can export all vaults.',

  // Time tracker
  'timeTracker.title': 'Time tracker',
  'timeTracker.tracked': 'Tracked time',

  // Vaults (UI); code still uses workspace* ids
  'workspaces.new': 'Vault',
  'workspaces.vaults': 'Vaults',
  'workspaces.active': 'Active',
  'workspaces.singleHint':
    'Single-vault mode — this vault only. Switch to Multi in Settings to create or switch vaults.',
  'workspaces.settings': 'Vault settings',
  'workspaces.settingsHint':
    'Settings for this vault: time tracking, accounts, additional nav, Project / Topic toggles, and encryption.',
  'workspaces.encryptHint':
    'Encrypt this vault at rest (password → PBKDF2 + AES-GCM). Unlock, export/import, and delete of an encrypted vault require the password. There is no recovery without it.',
  'workspaces.defaultTemplate': 'Default project template',
  'workspaces.defaultTemplateHint':
    'Applied when you create a new project (unless you choose another type later).',
  'workspaces.defaultTemplate.none': '— Type default (software development) —',
  'workspaces.defaultTemplate.new': 'New template',
  'workspaces.timeTracking': 'Time tracking',
  'workspaces.timeTrackingHint':
    'On = Time page, timer chrome, and tracked-time badges. Off disables the feature and its nav (not nav-only). Entries stay in the vault.',
  'workspaces.accounts': 'Accounts',
  'workspaces.accountsHint':
    'On = Account nav and account fields. Off = solo projects (no Account required); disables the feature and its nav together.',
  'workspaces.navAdditional': 'Additional features',
  'workspaces.navAdditionalHint':
    'Core Home grid (always on): Progress, Notes, Projects, Pickup. Time and Account toggles disable the whole feature (not nav-only). Pipeline, Books, and Calendar are nav-only.',
  'workspaces.nav.pipeline': 'Pipeline',
  'workspaces.nav.pipelineHint':
    'Board of Topics by stage — THINK, DEV, and UAT columns. Change stage on the Topic page.',
  'workspaces.nav.time': 'Time',
  'workspaces.nav.timeHint':
    'Time tracking: timer, badges, and the Time page (feature and nav together).',
  'workspaces.nav.learn': 'Books',
  'workspaces.nav.learnHint':
    'Pages you copy from notes and Items — an ordered list in Books.',
  'workspaces.nav.accounts': 'Account',
  'workspaces.nav.accountsHint':
    'Client accounts for projects (feature and nav together). Off = solo projects without Account.',
  'workspaces.nav.calendar': 'Calendar',
  'workspaces.nav.calendarHint':
    'Calendar of Topic due dates and office arrival / leave markers.',
  'workspaces.createTitle': 'Create new vault',
  'workspaces.createName': 'Vault name',
  'workspaces.createPlaceholder': 'e.g. Personal',
  'workspaces.createConfirm': 'Create',
  'workspaces.createImport': 'Import…',
  'workspaces.createNavHint':
    'All start off. Time and Account turn the feature on or off with their nav — not nav-only.',
  'workspaces.importExportHint':
    'Export or import this vault as a .b64 dump (encrypted when Encrypt data is on).',
  'workspaces.export': 'Export',
  'workspaces.import': 'Import',
  'workspaces.entity.project': 'Project Settings',
  'workspaces.entity.projectHint':
    'Default show/hide for URLs, local paths, and documents on new projects. Each project can override these on its page.',
  'workspaces.entity.projectUrls': 'URLs',
  'workspaces.entity.projectLocalPaths': 'Local paths',
  'workspaces.entity.projectDocuments': 'Documents',
  'workspaces.entity.tema': 'Topic Settings',
  'workspaces.entity.temaHint':
    'Due dates and priority on Topics. Stage, type, status, artifact, and priority labels are in Properties Editor.',
  'workspaces.entity.item': 'Item Editor',
  'workspaces.entity.itemHint':
    'Four statuses (labels only). Types and stages match Topic plus a Custom free-text option. Artifacts are vault-wide tags with autocomplete. New Items inherit Topic type and stage; changing the Topic does not rewrite existing Items.',
  'workspaces.entity.propertiesEditor': 'Properties Editor',
  'workspaces.entity.propertiesEditorHint':
    'Edit labels for the fixed stages, types, statuses, and priorities. Manage artifact tags (add, rename, remove). Logical names stay fixed. Custom stage/type text lives on each Topic and Item. Save or Cancel before leaving.',
  'workspaces.entity.logicalName': 'Logical name',
  'workspaces.entity.label': 'Label',
  'workspaces.entity.customFields': 'Custom stage & type',
  'workspaces.entity.customFieldsHint':
    'Show the free-text Custom option next to stage and type on Topics and items. Values already set stay visible.',
  'workspaces.entity.customStage': 'Custom stage',
  'workspaces.entity.customType': 'Custom type',
  'workspaces.entity.dueDates': 'Due dates',
  'workspaces.entity.priority': 'Priority',
  'workspaces.entity.stages': 'Stages',
  'workspaces.entity.types': 'Types',
  'workspaces.entity.statuses': 'Statuses',
  'workspaces.entity.artifactCategories': 'Artifact categories',
  'workspaces.entity.artifacts': 'Artifacts',
  'workspaces.entity.artifactTags': 'Artifact tags',
  'workspaces.entity.artifactTagsHint':
    'Vault-wide tags for the Item artifact field. Rename updates Items that use the tag; remove clears it on those Items.',
  'workspaces.entity.addTag': 'Add tag',
  'workspaces.entity.noTags': 'No tags yet.',
  'workspaces.entity.tagPlaceholder': 'Tag',
  'nav.workspaceSettings': 'Vault settings',
  'nav.workspacePick': 'Switch vault',
  'nav.workspaceAdd': '+ Create new vault',
  'nav.propertiesEditor': 'Properties Editor',
  'nav.templates': 'Templates',
  'templates.lead':
    'Edit standard and custom project templates here. On a project page you only pick a type.',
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
  'workspaces',
  'settings',
]
