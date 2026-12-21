import { boolPref } from './boolPref'

export const openOnCreatePref = boolPref('mtco.openOnCreate.v1', true)
export const loadOpenOnCreatePref = openOnCreatePref.load
