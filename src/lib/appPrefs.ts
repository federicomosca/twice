/** The choices of the user on this computer, one per line (see `pref.ts`). */
import type { NavSelection } from '../db/types'
import { boolPref, choicePref, jsonPref, pref } from './pref'

/* ---------- Appearance ---------- */

type ThemeMode = 'light' | 'dark'
export const themePref = pref<ThemeMode>('twice.theme', (stored) => {
  if (stored === 'dark' || stored === 'light') return stored
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
})

export type AppLanguage = 'en' | 'it'
export const languagePref = choicePref<AppLanguage>('twice.language.v1', ['en', 'it'], 'en')

export const spellcheckPref = boolPref('twice.spellcheck.v1', false)

/* ---------- Behaviour ---------- */

/** Pages that can open at start; `last` is the one the app was left on. */
export const DEFAULT_PAGES = [
  'last',
  'home',
  'pickup',
  'pipeline',
  'progress',
  'notes',
  'projects',
  'timeline',
  'books',
  'calendar',
  'accounts',
  'documents',
  'vaults',
  'settings',
] as const satisfies readonly ('last' | NavSelection['kind'])[]
export type DefaultPage = (typeof DEFAULT_PAGES)[number]
export const defaultPagePref = choicePref<DefaultPage>(
  'twice.defaultPage.v1',
  DEFAULT_PAGES,
  'pickup',
)

/** `multi` shows how to create and switch vaults. */
export type VaultMode = 'single' | 'multi'
export const vaultModePref = choicePref<VaultMode>(
  'twice.vaultMode.v1',
  ['single', 'multi'],
  'single',
)

/** Open a record right after creating it. */
export const openOnCreatePref = boolPref('twice.openOnCreate.v1', true)

export const openAtLoginPref = boolPref('twice.openAtLogin.v1', false)

/** What closing the window does; null = not chosen yet, ask. */
export type CloseBehavior = 'background' | 'quit'
export const closeBehaviorPref = pref<CloseBehavior | null>('twice.closeBehavior.v1', (stored) =>
  stored === 'background' || stored === 'quit' ? stored : null,
)

/** Look for a new version when the app starts. */
export const checkOnStartupPref = boolPref('twice.updater.checkOnStartup', false)

export const exportAllEncryptPref = boolPref('twice.exportAllEncrypt.v1', false)

/* ---------- Time ---------- */

/** Minutes without using the PC (or without a timer); 0 = never. */
export const IDLE_MINUTES = [0, 1, 3, 5, 15, 30, 60] as const

/** Flash the taskbar when no timer runs for a while. */
export const idleTaskbarFlashPref = boolPref('twice.idleTaskbarFlash.v1', true)
export const IDLE_FLASH_MINUTES: readonly number[] = IDLE_MINUTES.filter((m) => m > 0)
export const idleFlashMinutesPref = choicePref(
  'twice.idleFlashMinutes.v1',
  IDLE_FLASH_MINUTES,
  30,
)

/** Ask for the arrival time on the first open of the day. */
export const officeArrivalPref = boolPref('twice.officeArrivalPrompt.v1', false)

/** The days it asks, 0 = Monday: Monday to Friday until the user chooses, none = never. */
export const officeAskDaysPref = pref('twice.officeAskDays.v1', (stored) =>
  [0, 1, 2, 3, 4, 5, 6].filter((day) => (stored ?? '0,1,2,3,4').includes(String(day))),
)

/** The last day the user chose not to be asked; '' = never. */
export const officeSkippedDayPref = pref('twice.officeSkippedDay.v1', (stored) => stored ?? '')

/** Minutes from the arrival at the office to the expected end. */
export const officeMinutesPref = pref('twice.officeMinutes.v1', (stored) => {
  const minutes = Number(stored)
  return Number.isInteger(minutes) && minutes > 0 && minutes < 24 * 60 ? minutes : 9 * 60
})

export type TimePeriod = 'week' | 'month' | 'year'
export type TimeGroup = 'account' | 'project' | 'topic'
/** What the Time page was last showing. */
export const timeDashPref = jsonPref<{ period: TimePeriod; group: TimeGroup }>(
  'twice.timeDash.v2',
  ({ period, group }) => ({
    period: period === 'month' || period === 'year' ? period : 'week',
    group: group === 'account' || group === 'topic' ? group : 'project',
  }),
)

/* ---------- Open, closed and sorted ---------- */

export const sidebarCollapsedPref = boolPref('twice.sidebarCollapsed.v1', false)
export const topicNotesOpenPref = boolPref('twice.topicNotesOpen.v1', true)

/** Projects and Accounts are two views of one section: the last one chosen. */
export type ProjectsView = 'projects' | 'accounts'
export const projectsViewPref = choicePref<ProjectsView>(
  'twice.projectsView.v1',
  ['projects', 'accounts'],
  'projects',
)

/** How the Items of a Topic or a project are sorted; `label` goes through `tr`. */
export const ITEM_LIST_SORT_FIELDS = [
  { value: 'priority', label: 'Priority' },
  { value: 'type', label: 'Type' },
  { value: 'status', label: 'Status' },
  { value: 'created', label: 'Created' },
  { value: 'modified', label: 'Modified' },
  { value: 'name', label: 'Name' },
  { value: 'manual', label: 'Manual' },
] as const
type ItemListSortField = (typeof ITEM_LIST_SORT_FIELDS)[number]['value']
export type ItemListSortPref = { field: ItemListSortField; dir: 'asc' | 'desc' }
export const itemListSortPref = jsonPref<ItemListSortPref>(
  'twice.itemListSort.v2',
  ({ field, dir }) => ({
    field: ITEM_LIST_SORT_FIELDS.find((f) => f.value === field)?.value ?? 'status',
    dir: dir === 'desc' ? 'desc' : 'asc',
  }),
)
