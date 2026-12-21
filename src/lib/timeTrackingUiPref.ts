import { boolPref } from './boolPref'

export const timeTrackingUiPref = boolPref('mtco.timeTrackingUi.v1', true)
export const loadTimeTrackingUiPref = timeTrackingUiPref.load
