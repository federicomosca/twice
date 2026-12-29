import type { ItemType, TopicType } from '../db/types'

export function parseItemType(raw: unknown): ItemType | null {
  const v = String(raw ?? '').trim()
  if (!v || v === 'mixed') return null
  return v
}

export function parseTopicType(raw: unknown): TopicType | null {
  return parseItemType(raw)
}

/**
 * Default item type when **creating** under a Topic:
 * typed Topic → that type (builtin or custom); Mixed or unset → null.
 * Never used to rewrite existing items when the Topic type changes.
 */
export function defaultItemTypeForTopic(
  topicType: TopicType | null | undefined,
): ItemType | null {
  if (!topicType || topicType === 'mixed') return null
  return topicType
}

export function defaultStageForTopic(
  topicStage: string | null | undefined,
): string | null {
  const v = String(topicStage ?? '').trim()
  return v || null
}
