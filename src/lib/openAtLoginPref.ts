import { boolPref } from './boolPref'

export const openAtLoginPref = boolPref('twice.openAtLogin.v1', false)
export const loadOpenAtLoginPref = openAtLoginPref.load
