import { boolPref } from './boolPref'

export const openAtLoginPref = boolPref('mtco.openAtLogin.v1', false)
export const loadOpenAtLoginPref = openAtLoginPref.load
