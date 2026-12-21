import { boolPref } from './boolPref'

export const openOnCreatePref = boolPref('twice.openOnCreate.v1', true)
export const loadOpenOnCreatePref = openOnCreatePref.load
