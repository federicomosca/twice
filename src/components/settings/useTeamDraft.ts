import { refreshDashboard, stopDashboard } from '../../db/dashboard'
import { listPeople, newPerson, savePeople } from '../../db/people'
import type { Person } from '../../db/types'
import { dashboardPref, type Dashboard } from '../../lib/dashboardPref'
import { useFolderDraft } from './useDraft'

type Team = Pick<Dashboard, 'enabled' | 'folder' | 'language'> & { people: Person[] }

function load(): Team {
  const people = listPeople()
  const { enabled, folder, language } = dashboardPref.load()
  return {
    // The owner's row is always there to fill in.
    people: people.some((p) => p.is_me) ? people : [newPerson(true), ...people],
    enabled,
    folder,
    language,
  }
}

function persist({ people, ...dashboard }: Team): void {
  const wasEnabled = dashboardPref.load().enabled
  savePeople(people)
  dashboardPref.save(dashboard)
  if (dashboard.enabled) void refreshDashboard()
  else if (wasEnabled) void stopDashboard()
}

/** Draft of the people and the dashboard; the page's Save / Cancel drives it. */
export const useTeamDraft = () => useFolderDraft(load, persist, (team) => team.enabled)
