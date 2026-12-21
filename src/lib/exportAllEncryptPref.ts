import { boolPref } from './boolPref'

export const exportAllEncryptPref = boolPref('twice.exportAllEncrypt.v1', false)
export const loadExportAllEncryptPref = exportAllEncryptPref.load
export const saveExportAllEncryptPref = exportAllEncryptPref.save
