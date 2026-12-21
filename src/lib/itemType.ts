import type { ItemType, TemaType } from '../db/types'

export function parseItemType(raw: unknown): ItemType | null {
  const v = String(raw ?? '').trim()
  if (!v || v === 'mixed') return null
  return v
}

export function parseTemaType(raw: unknown): TemaType | null {
  return parseItemType(raw)
}

/**
 * Default item type when **creating** under a Tema:
 * typed Tema → that type (builtin or custom); Mixed or unset → null.
 * Never used to rewrite existing items when the Tema type changes.
 */
export function defaultItemTypeForTema(
  temaType: TemaType | null | undefined,
): ItemType | null {
  if (!temaType || temaType === 'mixed') return null
  return temaType
}

export function defaultStageForTema(
  temaStage: string | null | undefined,
): string | null {
  const v = String(temaStage ?? '').trim()
  return v || null
}
