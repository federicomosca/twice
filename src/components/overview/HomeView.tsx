import { useMemo, useState, type ReactNode } from 'react'
import { useApp } from '../../app/AppContext'
import { listAppointments } from '../../db/appointments'
import { getItem } from '../../db/items'
import { lastWorkedItemId, trackedMs, type TimeSubject } from '../../db/time'
import { getVaultEntityConfig } from '../../db/vaultConfig'
import { useTimerChanges } from '../../hooks/useTimer'
import { listOccurrences, type Occurrence } from '../../lib/appointments'
import { formatMinutes } from '../../lib/duration'
import { formatLocalDay } from '../../lib/formatDate'
import { tr } from '../../lib/i18n/tr'
import { isOpenItemStatus } from '../../lib/itemStatus'
import { PAGE_HELP, type PageHelpId } from '../../lib/pageHelp'
import { listPickup } from '../../lib/pickup'
import { APP_VERSION } from '../../lib/releases'
import { groupRows } from '../../lib/timeReport'
import { trackedRows } from '../../lib/timeRows'
import { currentTimer, pauseTimer, resumeTimer, sameSubject, startOn, withoutFreeTimer } from '../../lib/timer'
import { daysAfter, listDue, longDay, nearDay } from '../../lib/today'
import { treeProjects } from '../../lib/tree'
import { AppointmentDialog } from '../calendar/AppointmentDialog'
import { OpenUrlButton } from '../calendar/OpenUrlButton'
import { AddButton } from '../common/AddButton'
import { IconPause, IconTopic, IconTracking } from '../common/KindIcons'
import { ItemIcon } from '../common/StatusMark'
import { PageHelp } from '../common/PageHelp'

/** The days ahead, the rows and the Items of each project that Home shows. */
const DAYS = 7
const DUE_ROWS = 8
const HOT_ITEMS = 2

const hours = (ms: number) => formatMinutes(Math.round(ms / 60_000))

/** What to do now. The logo opens it. */
export function HomeView() {
  const { tree, open } = useApp()
  const empty = treeProjects(tree).length === 0
  return (
    <div className="pane">
      <header className="home-head">
        <div className="page-title">
          <h1>{tr('Today')}</h1>
          <PageHelp page="home" />
        </div>
        <p className="muted">{longDay(formatLocalDay())}</p>
      </header>

      {empty ? (
        <AddButton onClick={() => open({ kind: 'new-project' })}>
          {tr('Create my first project')}
        </AddButton>
      ) : (
        <div className="home-cards">
          <LastItem />
          <HoursToday />
          <DueSoon />
          <Appointments />
          <HotProjects />
        </div>
      )}

      <details className="home-how" open={empty}>
        <summary>{tr('How Twice works')}</summary>
        <Pages />
      </details>
      <button type="button" className="linkish" onClick={() => open({ kind: 'updates' })}>
        {tr('What’s new in {0}', APP_VERSION)}
      </button>
    </div>
  )
}

type CardProps = { title: string; className?: string; beside?: ReactNode; children: ReactNode }

function Card({ title, className = '', beside, children }: CardProps) {
  return (
    <section className={`home-card ${className}`} aria-label={title}>
      <header>
        <h2>{title}</h2>
        {beside}
      </header>
      {children}
    </section>
  )
}

const AccountDot = ({ color }: { color: string | undefined }) => (
  <span className="cal-account-dot" style={{ background: color ?? 'var(--muted)' }} aria-hidden />
)

/** The Item in progress worked on last, with its timer. */
function LastItem() {
  const { tree, open, refresh } = useApp()
  useTimerChanges()
  const id = lastWorkedItemId()
  const item = id ? getItem(id) : null
  // An archived project is not in the tree.
  const place = treeProjects(tree).find(({ project }) => project.id === item?.project_id)
  if (!item || !place) {
    return (
      <Card title={tr('Go on from here')}>
        <p className="empty-hint">{tr('No Item in progress. Start the timer on one and you will find it here.')}</p>
      </Card>
    )
  }

  const subject: TimeSubject = { kind: 'item', id: item.id }
  const topic = place.project.topics.find(({ id }) => id === item.topic_id)
  const timer = currentTimer()
  const mine = timer?.kind === 'linked' && sameSubject(timer.subject, subject)
  const running = mine && timer.running
  const toggle = () => {
    if (running) pauseTimer()
    else if (mine) resumeTimer()
    else startOn(subject)
    refresh()
  }
  const Icon = running ? IconPause : IconTracking
  return (
    <Card title={tr('Go on from here')}>
      <button type="button" className="home-last" onClick={() => open(subject)}>
        {item.title}
      </button>
      <p className="home-place muted small">
        <AccountDot color={place.account?.color} />
        {place.project.name} › {topic?.title ?? tr('Quick Items')} · {hours(trackedMs(subject))}
      </p>
      <button
        type="button"
        className={`home-timer${running ? '' : ' record'}`}
        onClick={mine ? toggle : () => withoutFreeTimer(toggle)}
      >
        <Icon className="kind-icon" />
        {running ? tr('Pause') : tr('Resume')}
      </button>
    </Card>
  )
}

/** The time tracked today, project by project. */
function HoursToday() {
  const { tree, open } = useApp()
  const timerChanges = useTimerChanges()
  const today = formatLocalDay()
  const projects = useMemo(() => {
    void timerChanges
    const day = (n: number) => new Date(`${daysAfter(today, n)}T00:00:00`)
    const colors = new Map(treeProjects(tree).map(({ project, account }) => [project.id, account?.color]))
    return groupRows(trackedRows(tree, { start: day(0), end: day(1) }), 'project').map(
      ({ id, name, ms }) => ({ id, name, ms, color: colors.get(id) }),
    )
  }, [tree, today, timerChanges])
  const total = projects.reduce((n, { ms }) => n + ms, 0)

  return (
    <Card
      title={tr('Tracked time')}
      beside={
        <button type="button" className="home-total" onClick={() => open({ kind: 'timeline' })}>
          {hours(total)}
        </button>
      }
    >
      {total === 0 ? <p className="empty-hint">{tr('No time tracked yet today.')}</p> : null}
      <div className="home-bar" aria-hidden>
        {projects.map(({ id, ms, color }) => (
          <span key={id} style={{ flexGrow: ms, background: color ?? 'var(--muted)' }} />
        ))}
      </div>
      <ul className="home-rows">
        {projects.map(({ id, name, ms, color }) => (
          <li key={id}>
            <button type="button" onClick={() => open({ kind: 'project', id })}>
              <AccountDot color={color} />
              <span className="one-line">{name}</span>
              <span className="home-end muted">{hours(ms)}</span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  )
}

/** What is late, and what is due in the next days. */
function DueSoon() {
  const { tree, tick, open } = useApp()
  const today = formatLocalDay()
  const due = useMemo(() => {
    void tick
    return listDue(tree, daysAfter(today, DAYS), getVaultEntityConfig().topic_due_dates)
  }, [tree, today, tick])
  return (
    <Card title={tr('Due soon')}>
      {due.length === 0 ? <p className="empty-hint">{tr('Nothing due in the next seven days.')}</p> : null}
      <ul className="home-rows lined">
        {due.slice(0, DUE_ROWS).map(({ id, title, item, day, place, accountColor }) => (
          <li key={id}>
            <button type="button" title={place} onClick={() => open({ kind: item ? 'item' : 'topic', id })}>
              <span className={`home-day${day < today ? ' late' : day === today ? ' today' : ''}`}>
                {nearDay(day, today)}
              </span>
              <AccountDot color={accountColor} />
              {item ? <ItemIcon item={item} /> : <IconTopic className="kind-icon" />}
              <span className="one-line">{title}</span>
            </button>
          </li>
        ))}
      </ul>
      {due.length > DUE_ROWS ? (
        <button type="button" className="linkish home-more" onClick={() => open({ kind: 'calendar' })}>
          {tr('And {0} more: open the Calendar', due.length - DUE_ROWS)}
        </button>
      ) : null}
    </Card>
  )
}

/** The appointments of the next days; no card when there are none. */
function Appointments() {
  const { tick, open } = useApp()
  const [opened, setOpened] = useState<Occurrence | null>(null)
  const today = formatLocalDay()
  const soon = useMemo(() => {
    void tick
    return listOccurrences(listAppointments(), today, daysAfter(today, DAYS))
  }, [today, tick])
  if (soon.length === 0) return null
  return (
    <Card title={tr('Appointments')}>
      <ul className="home-rows lined">
        {soon.slice(0, DUE_ROWS).map((occurrence) => {
          const { day, appointment } = occurrence
          return (
            <li key={`${appointment.id} ${day}`} className="appointment-row">
              <button type="button" title={appointment.projectName ?? undefined} onClick={() => setOpened(occurrence)}>
                <span className={`home-day${day === today ? ' today' : ''}`}>{nearDay(day, today)}</span>
                <AccountDot color={appointment.accountColor ?? undefined} />
                <span className="one-line">{appointment.title}</span>
                <span className="home-end muted">{appointment.start_time}</span>
              </button>
              <OpenUrlButton url={appointment.url} />
            </li>
          )
        })}
      </ul>
      {soon.length > DUE_ROWS ? (
        <button type="button" className="linkish home-more" onClick={() => open({ kind: 'calendar' })}>
          {tr('And {0} more appointments: open the Calendar', soon.length - DUE_ROWS)}
        </button>
      ) : null}
      {opened ? <AppointmentDialog occurrence={opened} onClose={() => setOpened(null)} /> : null}
    </Card>
  )
}

/** The HOT projects, each with its first open Items. */
function HotProjects() {
  const { tree, open } = useApp()
  const hot = useMemo(
    () =>
      listPickup(tree)
        .active.filter(({ project }) => project.hot)
        .map(({ project, sections }) => ({
          project,
          items: sections.flatMap(({ items }) => items).filter(({ status }) => isOpenItemStatus(status)),
          color: treeProjects(tree).find((t) => t.project.id === project.id)?.account?.color,
        })),
    [tree],
  )
  return (
    <Card title={tr('HOT projects')} className="hot">
      {hot.length === 0 ? <p className="empty-hint">{tr('No HOT project with open Items. You mark them in Pickup.')}</p> : null}
      <ul className="home-rows">
        {hot.map(({ project, items, color }) => (
          <li key={project.id}>
            <button type="button" onClick={() => open({ kind: 'project', id: project.id })}>
              <AccountDot color={color} />
              <strong className="one-line">{project.name}</strong>
              <span className="home-end muted small">
                {items.length === 1 ? tr('1 open') : tr('{0} open', items.length)}
              </span>
            </button>
            {items.slice(0, HOT_ITEMS).map(({ id, title }) => (
              <button key={id} type="button" className="home-next" onClick={() => open({ kind: 'item', id })}>
                <span className="one-line">{title}</span>
              </button>
            ))}
          </li>
        ))}
      </ul>
    </Card>
  )
}

/** What each page is for: the same words as its “?”. */
function Pages() {
  const pages: [PageHelpId, string][] = [
    ['pickup', tr('Pickup')],
    ['projects', tr('Projects')],
    ['pipeline', tr('Pipeline')],
    ['progress', tr('Progress')],
    ['time', tr('Time')],
    ['calendar', tr('Calendar')],
    ['notes', tr('Notes')],
    ['knowledge', tr('Knowledge')],
    ['books', tr('Books')],
  ]
  return (
    <ul className="home-pages">
      {pages.map(([page, name]) => (
        <li key={page}>
          <strong>
            {name} · {tr(PAGE_HELP[page].question)}
          </strong>
          <span>{tr(PAGE_HELP[page].about)}</span>
        </li>
      ))}
    </ul>
  )
}
