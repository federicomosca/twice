import { boolPref } from './boolPref'

export const timeTrackingUiPref = boolPref('twice.timeTrackingUi.v1', true)
export const loadTimeTrackingUiPref = timeTrackingUiPref.load
