import type { ReactNode } from 'react'
import type { ItemPriority } from '../db/types'

/**
 * Entity + nav + action icons. One style: 24×24 grid, 2 outline stroke,
 * round caps and joins, live area 3–21. Item status dots and priority
 * diamonds keep their own geometry.
 */

type IconProps = { className?: string; title?: string; size?: number }

function Svg({
  className,
  title,
  size = 16,
  children,
  viewBox = '0 0 16 16',
}: IconProps & { children: ReactNode; viewBox?: string }) {
  return (
    <svg
      className={className ?? 'kind-icon'}
      viewBox={viewBox}
      width={size}
      height={size}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
    >
      {title ? <title>{title}</title> : null}
      {children}
    </svg>
  )
}

/** Outline icon on the shared 24×24 grid. */
function Line({ children, ...props }: IconProps & { children: ReactNode }) {
  return (
    <Svg {...props} viewBox="0 0 24 24">
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {children}
      </g>
    </Svg>
  )
}

/** Account — two people. */
export function IconAccount(props: IconProps) {
  return (
    <Line {...props}>
      <circle cx="9" cy="8.5" r="3.5" />
      <path d="M2.5 20c.4-3.6 3-5.7 6.5-5.7s6.1 2.1 6.5 5.7M15.5 5.2a3.5 3.5 0 0 1 0 6.6M17.5 14.7c2.4.7 3.8 2.6 4 5.3" />
    </Line>
  )
}

/** Project — box. */
export function IconProject(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M12 3 20 7.5v9L12 21l-8-4.5v-9Z" />
      <path d="M4 7.5 12 12l8-4.5M12 12v9" />
    </Line>
  )
}

/** Projects list nav — same box as a Project. */
export function IconProjects(props: IconProps) {
  return <IconProject {...props} />
}

/** Tema — speech bubble: a subject under discussion. */
export function IconTema({ className = 'kind-icon', ...props }: IconProps) {
  return (
    <Line {...props} className={`${className} tema-icon`}>
      <path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />
      <path d="M7.5 8.8h9M7.5 12.4h5.5" />
    </Line>
  )
}

/**
 * Item status icon — always a circle (no priority rings).
 * todo: red ring; in_progress: blue ring; done: grey filled; suspended: amber ring.
 * Priority uses IconPriority1/2/3 carets instead.
 */
export function IconItem({
  status = 'todo',
  /** @deprecated Priority is a separate caret; ignored for rendering. */
  priority: _priority,
  ...props
}: IconProps & { status?: string; priority?: ItemPriority }) {
  void _priority
  const filled = status === 'done'
  const pending = status === 'done_pending'
  return (
    <Svg {...props}>
      <circle
        cx="8"
        cy="8"
        r="4.55"
        fill={pending ? '#ffffff' : filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.35"
      />
    </Svg>
  )
}

function PriorityCaret({
  color,
  d,
  ...props
}: IconProps & { color: string; d: string }) {
  return (
    <Svg {...props} viewBox="0 0 48 48" size={props.size ?? 16}>
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  )
}

/** Priority 1 (top) — red double caret */
export function IconPriority1(props: IconProps) {
  return <PriorityCaret {...props} color="#F44336" d="M12 25 24 13 36 25M12 37 24 25 36 37" />
}

/** Priority 2 (default) — yellow dash */
export function IconPriority2(props: IconProps) {
  return <PriorityCaret {...props} color="#FFC107" d="M13 24h22" />
}

/** Priority 3 (lowest) — green caret, pointing down */
export function IconPriority3(props: IconProps) {
  return <PriorityCaret {...props} color="#4CAF50" d="M12 19 24 31 36 19" />
}

/** Pickup nav — resume: carry on from where you stopped. */
export function IconPickup(props: IconProps) {
  return (
    <Line {...props}>
      <path strokeWidth={3} d="M5 5v14" />
      <path d="M10 5.5 20 12l-10 6.5Z" />
    </Line>
  )
}

/** Progress nav — three tracks, each filled as far as it has got. */
export function IconSal(props: IconProps) {
  return (
    <Line {...props}>
      <path strokeWidth={3} opacity={0.3} d="M4.5 6h15M4.5 12h15M4.5 18h15" />
      <path strokeWidth={3} d="M4.5 6h12M4.5 12h8M4.5 18h4" />
    </Line>
  )
}

/** Pipeline nav — pipe elbow with its two flanges. */
export function IconPipeline(props: IconProps) {
  return (
    <Line {...props}>
      <rect x="2.5" y="3" width="3.6" height="10" rx="1.2" />
      <rect x="11" y="17.9" width="10" height="3.6" rx="1.2" />
      <path d="M6.1 4.5H11a8.5 8.5 0 0 1 8.5 8.5v4.9M6.1 11.5H11a1.5 1.5 0 0 1 1.5 1.5v4.9" />
    </Line>
  )
}

/** Time — stopwatch: time that was measured. */
export function IconTimeline(props: IconProps) {
  return (
    <Line {...props}>
      <circle cx="12" cy="13.5" r="7.5" />
      <path d="M12 13.5V9.5M9.5 2.8h5M12 2.8V6M18 6.5l1.5-1.5" />
    </Line>
  )
}

/** Timer pause — circle + two bars */
export function IconPause(props: IconProps) {
  return (
    <Line {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M10 9v6M14 9v6" />
    </Line>
  )
}

/** Team dashboard — panels of different sizes. */
export function IconDashboard(props: IconProps) {
  return (
    <Line {...props}>
      <rect x="3.5" y="3.5" width="7" height="9" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="5" rx="1.5" />
      <rect x="13.5" y="11.5" width="7" height="9" rx="1.5" />
      <rect x="3.5" y="15.5" width="7" height="5" rx="1.5" />
    </Line>
  )
}

export function IconClose(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M7 7l10 10M17 7 7 17" />
    </Line>
  )
}

/** Timer play — circle + triangle */
export function IconTracking(props: IconProps) {
  return (
    <Line {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M10.4 8.9v6.2l5-3.1Z" />
    </Line>
  )
}

/** Calendar — a sheet with one day marked. */
export function IconCalendar(props: IconProps) {
  return (
    <Line {...props}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
      <path d="M3.5 10.2h17M8 3v4M16 3v4" />
      <rect x="13" y="13" width="4.5" height="4.5" rx="1" fill="currentColor" />
    </Line>
  )
}

/** Daily note — page with a plus */
export function IconDailyNote(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M7 3.5h7l4.5 4.5v11.5A1.5 1.5 0 0 1 17 21H7a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 7 3.5Z" />
      <path d="M14 3.5V8h4.5M12 11v6M9 14h6" />
    </Line>
  )
}

/** Vault switcher — stacked panels */
export function IconWorkspace(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M6 4.5h12M8.5 8h7" />
      <rect x="3.5" y="11.5" width="17" height="9" rx="2.5" />
    </Line>
  )
}

/** Light theme */
export function IconSun(props: IconProps) {
  return (
    <Line {...props}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4" />
    </Line>
  )
}

/** Dark theme */
export function IconMoon(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.7 6.7 0 0 0 10.5 10.5Z" />
    </Line>
  )
}

/** Update available — arrow down in a circle */
export function IconUpdateAvailable(props: IconProps) {
  return (
    <Line {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v8M8.5 12.5l3.5 3.5 3.5-3.5" />
    </Line>
  )
}

/** Settings — gear */
export function IconSettings(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M12.00 4.60 L13.87 2.58 L15.67 3.13 L16.11 5.85 L17.23 6.77 L19.98 6.67 L20.87 8.33 L19.26 10.56 L19.40 12.00 L21.42 13.87 L20.87 15.67 L18.15 16.11 L17.23 17.23 L17.33 19.98 L15.67 20.87 L13.44 19.26 L12.00 19.40 L10.13 21.42 L8.33 20.87 L7.89 18.15 L6.77 17.23 L4.02 17.33 L3.13 15.67 L4.74 13.44 L4.60 12.00 L2.58 10.13 L3.13 8.33 L5.85 7.89 L6.77 6.77 L6.67 4.02 L8.33 3.13 L10.56 4.74Z" />
      <circle cx="12" cy="12" r="2.8" />
    </Line>
  )
}

/** Vault settings — vault door */
export function IconWorkspaceSettings(props: IconProps) {
  return (
    <Line {...props}>
      <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 12l1.6-1.6M7 19.5v1.5M17 19.5v1.5" />
    </Line>
  )
}

/** Learn — graduation cap. */
export function IconBook(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M12 4.5 22 9l-10 4.5L2 9Z" />
      <path d="M6.5 11.2v5c3 2.8 8 2.8 11 0v-5M21.5 9.5v6" />
    </Line>
  )
}

/** Notes — page */
export function IconPage(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M7 3.5h7l4.5 4.5v11.5A1.5 1.5 0 0 1 17 21H7a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 7 3.5Z" />
      <path d="M14 3.5V8h4.5M9 13h6M9 16.5h4" />
    </Line>
  )
}

/** Knowledge — bulb */
export function IconKnowledge(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M12 3.5a6 6 0 0 0-3.6 10.8c.6.5 1.1 1.3 1.1 2.2v1h5v-1c0-.9.5-1.7 1.1-2.2A6 6 0 0 0 12 3.5Z" />
      <path d="M10 20.5h4" />
    </Line>
  )
}

/** Help — question mark */
export function IconQuestion(props: IconProps) {
  return (
    <Line {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.4 9.5c.2-1.5 1.3-2.4 2.7-2.4 1.5 0 2.6 1 2.6 2.4 0 1.1-.6 1.7-1.5 2.3-.7.4-1.1.9-1.1 1.7" />
      <path d="M12.1 16.9h.01" />
    </Line>
  )
}

/** Properties editor — sliders */
export function IconPropertiesEditor(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </Line>
  )
}

/** Notes — sticky note with a folded corner. */
export function IconPenLine(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M5.5 3.5h13a2 2 0 0 1 2 2V14L14 20.5H5.5a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Z" />
      <path d="M20.5 14H16a2 2 0 0 0-2 2v4.5" />
    </Line>
  )
}

/** Expand all — double chevron down */
export function IconExpand(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M7 7l5 5 5-5M7 13l5 5 5-5" />
    </Line>
  )
}

/** Collapse all — double chevron up */
export function IconCollapse(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M7 11l5-5 5 5M7 17l5-5 5 5" />
    </Line>
  )
}

/** List-tree twisty collapsed (points right) */
export function IconTreeCollapsed(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M9.5 6l6 6-6 6" />
    </Line>
  )
}

/** List-tree twisty expanded (points down) */
export function IconTreeExpanded(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M6 9.5l6 6 6-6" />
    </Line>
  )
}

/** Quick Items — bolt */
export function IconQuickItems(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M13.2 3 5.5 13.5H11L10.2 21l8.3-11H13Z" />
    </Line>
  )
}

/** Plus / add */
export function IconPlus(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M12 5v14M5 12h14" />
    </Line>
  )
}

/** Rename — pencil */
export function IconRename(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M15.5 4.5l4 4L9 19l-5 1 1-5Z" />
      <path d="M13 7l4 4" />
    </Line>
  )
}

/** Trash / delete */
export function IconTrash(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M6.5 7.5l.9 11.2a2 2 0 0 0 2 1.8h5.2a2 2 0 0 0 2-1.8l.9-11.2Z" />
      <path d="M4.5 7.5h15M9.5 7.5V5.5A1.5 1.5 0 0 1 11 4h2a1.5 1.5 0 0 1 1.5 1.5v2M10.5 11.5v5M13.5 11.5v5" />
    </Line>
  )
}

/** Bug fix */
export function IconBugFix(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M12 8a4 4 0 0 1 4 4v3a4 4 0 0 1-8 0v-3a4 4 0 0 1 4-4Z" />
      <path d="M12 9.5V19M8 12.5H4M20 12.5h-4M6 7l3 2.5M18 7l-3 2.5M6 18.5l3-2.5M18 18.5l-3-2.5M9.5 5.5 12 8l2.5-2.5" />
    </Line>
  )
}

/** Evo — growth arrow */
export function IconEvo(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M4 17l5.5-5.5 3.5 3.5L20 8M14.5 8H20v5.5" />
    </Line>
  )
}

/** Change request — two arrows */
export function IconCr(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M5 9.5A7 7 0 0 1 17.5 7L19 8.5M19 4v4.5h-4.5M19 14.5A7 7 0 0 1 6.5 17L5 15.5M5 20v-4.5h4.5" />
    </Line>
  )
}

/** Export — arrow out of a tray */
export function IconExport(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M4.5 14.5V18a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3.5" />
    </Line>
  )
}

/** Import — arrow into a tray */
export function IconImport(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M4.5 14.5V18a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3.5" />
    </Line>
  )
}

/** Clock */
export function IconClock(props: IconProps) {
  return (
    <Line {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </Line>
  )
}

/** Lock */
export function IconLock(props: IconProps) {
  return (
    <Line {...props}>
      <rect x="5" y="10.5" width="14" height="9.5" rx="2.5" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </Line>
  )
}

/** Sidebar toggle */
export function IconSidebarToggle(props: IconProps) {
  return (
    <Line {...props}>
      <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
      <path d="M9.5 4.5v15" />
    </Line>
  )
}

