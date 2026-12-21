import { boolPref } from './boolPref'

export const temaNotesOpenPref = boolPref('mtco.temaNotesOpen.v1', true)
export const loadTemaNotesOpenPref = temaNotesOpenPref.load
export const saveTemaNotesOpenPref = temaNotesOpenPref.save
