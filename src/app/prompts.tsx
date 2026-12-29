/** Questions the app asks on its own. Each one decides when to show. */
import { useEffect, useState } from 'react'
import { CloseBehaviorDialog } from '../components/dialogs/CloseBehaviorDialog'
import { ConfirmDialog } from '../components/dialogs/ConfirmDialog'
import { OfficeArrivalDialog } from '../components/calendar/OfficeArrivalDialog'
import { getTodayOfficeDay, upsertOfficeArrival } from '../db/officeDays'
import { usePref } from '../hooks/usePref'
import type { useUpdateAvailable } from '../hooks/useUpdateAvailable'
import { closeBehaviorPref, officeArrivalPref } from '../lib/appPrefs'
import {
  clearDesktopCloseAsk,
  CLOSE_REQUESTED_EVENT,
  hideMainToTray,
  quitDesktopApp,
} from '../lib/closeToTray'
import { formatMinutes } from '../lib/duration'
import { tr } from '../lib/i18n/tr'
import { defaultOfficeArrival, isWeekdayLocal } from '../lib/officeArrival'
import {
  isHelpFarewellDue,
  markHelpFarewellShown,
  PAGE_HELP_CLOSED_EVENT,
  pageHelpPref,
} from '../lib/pageHelp'
import { useApp } from './AppContext'

/** The first time the window is closed: stay next to the clock, or quit? */
export function CloseWindowPrompt() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const show = () => setOpen(true)
    window.addEventListener(CLOSE_REQUESTED_EVENT, show)
    return () => window.removeEventListener(CLOSE_REQUESTED_EVENT, show)
  }, [])
  if (!open) return null

  return (
    <CloseBehaviorDialog
      onCancel={() => {
        setOpen(false)
        void clearDesktopCloseAsk()
      }}
      onBackground={() => {
        closeBehaviorPref.save('background')
        setOpen(false)
        void hideMainToTray()
      }}
      onQuit={() => {
        closeBehaviorPref.save('quit')
        setOpen(false)
        void quitDesktopApp()
      }}
    />
  )
}

/** On a working day without an arrival time: when did you get to the office? */
export function OfficeArrivalPrompt() {
  const { refresh, flash } = useApp()
  const [wanted] = usePref(officeArrivalPref)
  const [answered, setAnswered] = useState(() => !isWeekdayLocal() || getTodayOfficeDay() !== null)
  if (!wanted || answered) return null

  return (
    <OfficeArrivalDialog
      initialArrivedAt={defaultOfficeArrival()}
      onCancel={() => setAnswered(true)}
      onConfirm={(arrivedAt, leaveMinutes) => {
        upsertOfficeArrival(arrivedAt, leaveMinutes)
        setAnswered(true)
        refresh()
        flash(tr('Office arrival saved · leave marker +{0} on Calendar', formatMinutes(leaveMinutes)))
      }}
    />
  )
}

/** The last “?” was just closed: turn them all off? */
export function HelpFarewellPrompt() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    let timer = 0
    const onClosed = () => {
      // Let the click that closed the help finish before the notice covers it.
      timer = window.setTimeout(() => setOpen(isHelpFarewellDue()), 250)
    }
    window.addEventListener(PAGE_HELP_CLOSED_EVENT, onClosed)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener(PAGE_HELP_CLOSED_EVENT, onClosed)
    }
  }, [])
  if (!open) return null

  const answer = (turnOff: boolean) => {
    markHelpFarewellShown()
    if (turnOff) pageHelpPref.save(false)
    setOpen(false)
  }
  return (
    <ConfirmDialog
      title={tr('You have seen all the help')}
      message={tr('You have opened the “?” of every page, so the tutorials are now turned off: you can turn them back on in Settings. If you still have some doubts and prefer to keep seeing the helpers, we leave the setting on, and you can turn this feature off at any time in Settings.')}
      confirmLabel={tr('Got it')}
      cancelLabel={tr('Keep the tutorials on')}
      danger={false}
      onCancel={() => answer(false)}
      onConfirm={() => answer(true)}
    />
  )
}

/** “Install the new version?”, from the badge in the sidebar. */
export function UpdatePrompt({
  update: { available, installing, install },
  onClose,
}: {
  update: ReturnType<typeof useUpdateAvailable>
  onClose: () => void
}) {
  const { flash } = useApp()
  const [error, setError] = useState<string | null>(null)
  if (!available) return null

  return (
    <ConfirmDialog
      title={tr('Update available')}
      message={
        error
          ? tr('Install failed: {0}', error)
          : tr('Version {0} is ready (you have {1}). Download and install now? The app will relaunch when finished.', available.version, available.currentVersion)
      }
      confirmLabel={
        installing ? tr('Installing…') : error ? tr('Try again') : tr('Download & install')
      }
      cancelLabel={tr('Later')}
      danger={false}
      onCancel={() => {
        if (!installing) onClose()
      }}
      onConfirm={() => {
        if (installing) return
        setError(null)
        flash(tr('Downloading and installing…'))
        void install().then((result) => {
          if (!result.ok) setError(result.message)
        })
      }}
    />
  )
}
