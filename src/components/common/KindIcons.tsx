import type { ReactNode } from 'react'
import type { ItemPriority } from '../../db/types'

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

/** Team — three people, one in front. */
export function IconTeam(props: IconProps) {
  return (
    <Line {...props}>
      <circle cx="12" cy="8.5" r="3.2" />
      <path d="M6.5 19.5c.3-3.4 2.4-5.4 5.5-5.4s5.2 2 5.5 5.4M5.6 6.2a2.4 2.4 0 0 0 0 4.5M18.4 6.2a2.4 2.4 0 0 1 0 4.5M4.4 13.6c-1.4.6-2.2 1.9-2.4 3.7M19.6 13.6c1.4.6 2.2 1.9 2.4 3.7" />
    </Line>
  )
}

/** Archive — box with a lid. */
export function IconArchive(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M3.5 4.5h17v4h-17ZM5 8.5v11h14v-11M9.5 12.5h5" />
    </Line>
  )
}

/** Documents — paper clip. */
export function IconDocument(props: IconProps) {
  return (
    <Line {...props}>
      <path d="m21 11-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.9-8.9a3.7 3.7 0 0 1 5.2 5.2l-8.9 8.9a1.8 1.8 0 0 1-2.6-2.6l8.2-8.2" />
    </Line>
  )
}

/** Knowledge — open book. */
export function IconKnowledge(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M12 6.5C10 5 7 4.5 3 5v13.5c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5ZM12 6.5V20" />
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

/** Portfolio — briefcase: the page with the Projects and Accounts views. */
export function IconPortfolio(props: IconProps) {
  return (
    <Line {...props}>
      <rect x="3" y="7.5" width="18" height="12.5" rx="2.5" />
      <path d="M8.5 7.5V6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v1.5M3 12.5h18M12 11v3" />
    </Line>
  )
}

/** Projects list nav — same box as a Project. */
export function IconProjects(props: IconProps) {
  return <IconProject {...props} />
}

/** Topic — speech bubble: a subject under discussion. */
export function IconTopic({ className = 'kind-icon', ...props }: IconProps) {
  return (
    <Line {...props} className={`${className} topic-icon`}>
      <path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />
      <path d="M7.5 8.8h9M7.5 12.4h5.5" />
    </Line>
  )
}

/** An Item: a ring. The colour of its status is in `status.css`. */
export function IconItem(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="8" cy="8" r="4.55" fill="none" stroke="currentColor" strokeWidth="1.35" />
    </Svg>
  )
}

const PRIORITY_COLORS = { 1: '#F44336', 2: '#FFC107', 3: '#4CAF50' }

/** A priority — three lines, lit from the bottom: all of them at 1, the highest. */
export function IconPriority({ level, ...props }: IconProps & { level: ItemPriority }) {
  return (
    <Svg {...props} viewBox="0 0 18 18">
      {[1, 2, 3].map((line) => {
        const lit = line <= 4 - level
        return (
          <rect
            key={line}
            x="2"
            y={18 - line * 5.2}
            width="14"
            height="3.4"
            rx="1.5"
            fill={lit ? PRIORITY_COLORS[level] : 'currentColor'}
            opacity={lit ? 1 : 0.22}
          />
        )
      })}
    </Svg>
  )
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
export function IconProgress(props: IconProps) {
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

/** Timer pause — two solid bars. */
export function IconPause(props: IconProps) {
  return (
    <Line {...props}>
      <path strokeWidth={4} d="M8.5 6v12M15.5 6v12" />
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

/** Start the timer — a red record dot, so that it is not read as Pickup. */
export function IconTracking(props: IconProps) {
  return (
    <Line {...props}>
      <circle cx="12" cy="12" r="7" fill="var(--priority)" stroke="var(--priority)" />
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

/** Vault switcher — two opposite arrows: swap. */
export function IconVault(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M4 8h14M14.5 4.5 18 8l-3.5 3.5M20 16H6M9.5 12.5 6 16l3.5 3.5" />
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

/** Settings — gear with eight plain teeth. */
export function IconSettings(props: IconProps) {
  return (
    <Line {...props}>
      <circle cx="12" cy="12" r="6.5" />
      <circle cx="12" cy="12" r="2.3" />
      <path
        strokeWidth={3}
        d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"
      />
    </Line>
  )
}

/** Vault settings — safe with its dial. */
export function IconVaultSettings(props: IconProps) {
  return (
    <Line {...props}>
      <rect x="3" y="3.5" width="18" height="15.5" rx="3" />
      <circle cx="12" cy="11.2" r="4" />
      <path d="M12 7.2v2M12 13.2v2M8 11.2h2M14 11.2h2M7 19v2M17 19v2" />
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

/** Properties editor — upright sliders, as on a mixer. */
export function IconPropertiesEditor(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M5 3.5v17M12 3.5v17M19 3.5v17" />
      <circle cx="5" cy="15" r="2.4" fill="currentColor" />
      <circle cx="12" cy="8" r="2.4" fill="currentColor" />
      <circle cx="19" cy="13" r="2.4" fill="currentColor" />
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

/** Expand all — chevrons opening apart. */
export function IconExpand(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M7 8.5l5-5 5 5M7 15.5l5 5 5-5" />
    </Line>
  )
}

/** Collapse all — chevrons closing in. */
export function IconCollapse(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M7 4l5 5 5-5M7 20l5-5 5 5" />
    </Line>
  )
}

/** List-tree twisty collapsed (solid, points right) */
export function IconTreeCollapsed(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M8.5 6l8 6-8 6Z" fill="currentColor" />
    </Line>
  )
}

/** List-tree twisty expanded (solid, points down) */
export function IconTreeExpanded(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M6 8.5l6 8 6-8Z" fill="currentColor" />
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

/** Relation "related to" — two chain links. */
export function IconRelated(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M10 13.5a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7L11.8 6.7M14 10.5a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5" />
    </Line>
  )
}

/** Relation "depends on" — hourglass: waits for the other one. */
export function IconDependsOn(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M6.5 3.5h11M6.5 20.5h11M8 3.5v3.5l4 5 4-5V3.5M8 20.5V17l4-5 4 5v3.5" />
    </Line>
  )
}

/** Relation "blocks" — barred circle. */
export function IconBlocks(props: IconProps) {
  return (
    <Line {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M6 6l12 12" />
    </Line>
  )
}

/** Small arrow beside a control that opens a menu. */
export function IconChevronRight(props: IconProps) {
  return (
    <Line {...props}>
      <path d="m9.5 6 6 6-6 6" />
    </Line>
  )
}

export function IconChevronDown(props: IconProps) {
  return (
    <Line {...props}>
      <path d="m6 9.5 6 6 6-6" />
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
function IconBugFix(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M12 8a4 4 0 0 1 4 4v3a4 4 0 0 1-8 0v-3a4 4 0 0 1 4-4Z" />
      <path d="M12 9.5V19M8 12.5H4M20 12.5h-4M6 7l3 2.5M18 7l-3 2.5M6 18.5l3-2.5M18 18.5l-3-2.5M9.5 5.5 12 8l2.5-2.5" />
    </Line>
  )
}

/** Evo — growth arrow */
function IconEvo(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M4 17l5.5-5.5 3.5 3.5L20 8M14.5 8H20v5.5" />
    </Line>
  )
}

/** Change request — two arrows */
function IconCr(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M5 9.5A7 7 0 0 1 17.5 7L19 8.5M19 4v4.5h-4.5M19 14.5A7 7 0 0 1 6.5 17L5 15.5M5 20v-4.5h4.5" />
    </Line>
  )
}

/** A type given by the user — label */
function IconOwnType(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M4.5 5.5a1 1 0 0 1 1-1h6l8 8a1.5 1.5 0 0 1 0 2.1l-4.9 4.9a1.5 1.5 0 0 1-2.1 0l-8-8Z" />
      <circle cx="8.5" cy="8.5" r="1" />
    </Line>
  )
}

export function ItemTypeIcon({ type }: { type: string }) {
  const Icon = { bug_fix: IconBugFix, evo: IconEvo, cr: IconCr }[type] ?? IconOwnType
  return <Icon className="kind-icon" />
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

/** Sidebar toggle — the arrow points where the sidebar is about to go. */
export function IconSidebarToggle({ expand, ...props }: IconProps & { expand?: boolean }) {
  return (
    <Line {...props}>
      <rect x="3" y="4.5" width="18" height="15" rx="3" />
      <path d={expand ? 'M9 4.5v15M13.5 9.5 16 12l-2.5 2.5' : 'M9 4.5v15M16 9.5 13.5 12l2.5 2.5'} />
    </Line>
  )
}
