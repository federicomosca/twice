import { boolPref } from './boolPref'

const exportAllEncryptPref = boolPref('twice.exportAllEncrypt.v1', false)
export const loadExportAllEncryptPref = exportAllEncryptPref.load
export const saveExportAllEncryptPref = exportAllEncryptPref.save
