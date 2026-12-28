import { tr } from './i18n/tr'
/** Keyboard shortcuts: defaults plus the user's own bindings (machine-local). */

export const SHORTCUT_ACTIONS = [
  { id: 'newTopic', label: 'New topic', keys: 'Alt+T', group: 'app' },
  { id: 'newItem', label: 'New Item', keys: 'Alt+I', group: 'app' },
  { id: 'newAccount', label: 'New account', keys: '', group: 'app' },
  { id: 'home', label: 'Home', keys: 'Alt+W', group: 'app' },
  { id: 'documents', label: 'Documents', keys: 'Alt+A', group: 'app' },
  { id: 'portfolio', label: 'Portfolio', keys: 'Alt+F', group: 'app' },
  { id: 'knowledge', label: 'Knowledge', keys: 'Alt+K', group: 'app' },
  { id: 'pickup', label: 'Pickup', keys: 'Alt+U', group: 'app' },
  { id: 'pipeline', label: 'Pipeline', keys: 'Alt+P', group: 'app' },
  { id: 'sal', label: 'Today’s Progress', keys: 'Alt+S', group: 'app' },
  { id: 'learn', label: 'Books', keys: 'Alt+L', group: 'app' },
  { id: 'notes', label: 'Notes', keys: 'Alt+N', group: 'app' },
  { id: 'calendar', label: 'Calendar', keys: 'Alt+D', group: 'app' },
  { id: 'time', label: 'Time', keys: 'Alt+H', group: 'app' },
  { id: 'goToTimer', label: 'Go to timer', keys: 'Alt+B', group: 'app' },
  { id: 'rename', label: 'Rename page', keys: 'Alt+R', group: 'app' },
  { id: 'quickSwitcher', label: 'Quick switcher', keys: 'Alt+E', group: 'app' },
  { id: 'back', label: 'Back', keys: 'Alt+ArrowLeft', group: 'app' },
  { id: 'forward', label: 'Forward', keys: 'Alt+ArrowRight', group: 'app' },
  { id: 'checkbox', label: 'Checkbox', keys: 'Alt+C', group: 'editor' },
  { id: 'bulletList', label: 'Bullet list', keys: 'Alt+.', group: 'editor' },
  { id: 'numberedList', label: 'Numbered list', keys: 'Alt+O', group: 'editor' },
  { id: 'moveUp', label: 'Move line up', keys: 'Alt+ArrowUp', group: 'editor' },
  { id: 'moveDown', label: 'Move line down', keys: 'Alt+ArrowDown', group: 'editor' },
  { id: 'deleteLine', label: 'Delete line', keys: 'Ctrl+D', group: 'editor' },
  { id: 'clearFormat', label: 'Clear formatting', keys: 'Ctrl+Shift+D', group: 'editor' },
  { id: 'heading1', label: 'Heading H1', keys: 'Alt+1', group: 'editor' },
  { id: 'heading2', label: 'Heading H2', keys: 'Alt+2', group: 'editor' },
  { id: 'heading3', label: 'Heading H3', keys: 'Alt+3', group: 'editor' },
] as const

export type ShortcutId = (typeof SHORTCUT_ACTIONS)[number]['id']

const STORAGE_KEY = 'twice.shortcuts.v1'

type KeyLike = {
  key: string
  code: string
  altKey: boolean
  ctrlKey: boolean
  shiftKey: boolean
  metaKey: boolean
}

/** "Alt+K" for a key press, or null if it cannot be a shortcut. */
export function comboFromEvent(e: KeyLike): string | null {
  if (e.metaKey || (!e.altKey && !e.ctrlKey)) return null
  if (['Alt', 'AltGraph', 'Control', 'Shift', 'Meta', 'Dead'].includes(e.key)) {
    return null
  }
  // Digits by physical key: the layout may remap what Alt+digit types.
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code)?.[1]
  const key = digit ?? (e.key.length === 1 ? e.key.toUpperCase() : e.key)
  return [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', key]
    .filter(Boolean)
    .join('+')
}

/** Why a combination cannot be assigned, or null if it can. */
export function reservedReason(combo: string): string | null {
  if (combo.startsWith('Ctrl+Alt+')) {
    return tr('Ctrl+Alt is AltGr on many keyboards: it types symbols.')
  }
  if (/^Ctrl\+[ACVXYZ]$/.test(combo)) return tr('Used for copy, paste and undo.')
  if (combo === 'Alt+F4') return tr('Closes the window.')
  return null
}

function loadOverrides(): Partial<Record<ShortcutId, string>> {
  try {
    const o = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    return o && typeof o === 'object' ? o : {}
  } catch {
    return {}
  }
}

export function loadShortcuts(): Record<ShortcutId, string> {
  const overrides = loadOverrides()
  const chosen = new Set(Object.values(overrides))
  // A combination the user gave to an action wins over another's default.
  return Object.fromEntries(
    SHORTCUT_ACTIONS.map((a) => [
      a.id,
      overrides[a.id] ?? (chosen.has(a.keys) ? '' : a.keys),
    ]),
  ) as Record<ShortcutId, string>
}

export function defaultShortcuts(): Record<ShortcutId, string> {
  return Object.fromEntries(
    SHORTCUT_ACTIONS.map((a) => [a.id, a.keys]),
  ) as Record<ShortcutId, string>
}

/** Stores only what differs from the defaults. */
export function saveShortcuts(bound: Record<ShortcutId, string>): void {
  const changed = SHORTCUT_ACTIONS.filter((a) => bound[a.id] !== a.keys)
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(Object.fromEntries(changed.map((a) => [a.id, bound[a.id]]))),
    )
  } catch {
    /* ignore */
  }
}

/** The action bound to this key press, if any. */
export function shortcutFor(e: KeyLike): ShortcutId | null {
  const combo = comboFromEvent(e)
  if (!combo) return null
  const bound = loadShortcuts()
  return SHORTCUT_ACTIONS.find((a) => bound[a.id] === combo)?.id ?? null
}

/** Readable form: arrows as arrows. */
export function formatCombo(combo: string): string {
  return combo
    .replace('ArrowLeft', '←')
    .replace('ArrowRight', '→')
    .replace('ArrowUp', '↑')
    .replace('ArrowDown', '↓')
}

export function shortcutLabel(id: ShortcutId): string {
  return formatCombo(loadShortcuts()[id])
}
