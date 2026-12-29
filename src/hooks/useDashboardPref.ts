import { useSyncExternalStore } from 'react'
import { getDashboardVersion, subscribeDashboard } from '../db/dashboard'
import { dashboardPref, type Dashboard } from '../lib/dashboardPref'

/** Settings and outcome of the active vault's dashboard, kept up to date. */
export function useDashboardPref(): Dashboard {
  useSyncExternalStore(subscribeDashboard, getDashboardVersion)
  return dashboardPref.load()
}
