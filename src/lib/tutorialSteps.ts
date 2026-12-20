import type { NavSelection } from '../db/types'
import type { MessageKey } from './i18n'

export type TutorialStep = {
  id: string
  /** Page to show behind the card (replaces the current view, no history). */
  nav?: NavSelection
  /** Value of `data-tour` on the element to spotlight; absent → centered card. */
  target?: string
  titleKey: MessageKey
  bodyKey: MessageKey
  /** Extra control rendered inside the card. */
  action?: 'officeArrival'
}

/**
 * The author's daily flow. Pure data: add / reorder steps here.
 * Targets are `data-tour="…"` attributes (Sidebar, views).
 */
export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  {
    id: 'welcome',
    nav: { kind: 'home' },
    titleKey: 'tutorial.welcome.title',
    bodyKey: 'tutorial.welcome.body',
  },
  {
    id: 'arrival',
    nav: { kind: 'home' },
    titleKey: 'tutorial.arrival.title',
    bodyKey: 'tutorial.arrival.body',
    action: 'officeArrival',
  },
  {
    id: 'pickup',
    nav: { kind: 'schematic' },
    target: 'nav-pickup',
    titleKey: 'tutorial.pickup.title',
    bodyKey: 'tutorial.pickup.body',
  },
  {
    id: 'containers',
    nav: { kind: 'projects' },
    target: 'nav-projects',
    titleKey: 'tutorial.containers.title',
    bodyKey: 'tutorial.containers.body',
  },
  {
    id: 'temi',
    nav: { kind: 'projects' },
    target: 'new-tema',
    titleKey: 'tutorial.temi.title',
    bodyKey: 'tutorial.temi.body',
  },
  {
    id: 'pipeline',
    nav: { kind: 'pipeline' },
    target: 'nav-pipeline',
    titleKey: 'tutorial.pipeline.title',
    bodyKey: 'tutorial.pipeline.body',
  },
  {
    id: 'sal',
    nav: { kind: 'sals' },
    target: 'nav-sal',
    titleKey: 'tutorial.sal.title',
    bodyKey: 'tutorial.sal.body',
  },
  {
    id: 'salMemo',
    nav: { kind: 'sals' },
    target: 'nav-sal',
    titleKey: 'tutorial.salMemo.title',
    bodyKey: 'tutorial.salMemo.body',
  },
  {
    id: 'time',
    nav: { kind: 'timeline' },
    target: 'nav-time',
    titleKey: 'tutorial.time.title',
    bodyKey: 'tutorial.time.body',
  },
  {
    id: 'calendar',
    nav: { kind: 'calendar' },
    target: 'nav-calendar',
    titleKey: 'tutorial.calendar.title',
    bodyKey: 'tutorial.calendar.body',
  },
  {
    id: 'notes',
    nav: { kind: 'notes' },
    target: 'nav-notes',
    titleKey: 'tutorial.notes.title',
    bodyKey: 'tutorial.notes.body',
  },
  {
    id: 'learn',
    nav: { kind: 'lessons' },
    target: 'nav-learn',
    titleKey: 'tutorial.learn.title',
    bodyKey: 'tutorial.learn.body',
  },
  {
    id: 'finish',
    nav: { kind: 'home' },
    target: 'nav-settings',
    titleKey: 'tutorial.finish.title',
    bodyKey: 'tutorial.finish.body',
  },
]
