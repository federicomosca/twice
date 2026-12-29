export type PipelineColumn = 'development' | 'testing' | 'production' | 'custom'

/**
 * Columns to show on the Pipeline. With the item custom stage switched off,
 * Custom stays only while items are still in it, so none drop out of sight.
 */
export function visiblePipelineColumns(
  customStageAllowed: boolean,
  customCount: number,
): PipelineColumn[] {
  return customStageAllowed || customCount > 0
    ? ['development', 'testing', 'production', 'custom']
    : ['development', 'testing', 'production']
}

/**
 * Items still keeping a Topic open: not done, or to release and not yet in
 * production. At zero the Topic is closed and leaves Production.
 */
export function topicItemsToGo(
  items: { status: string; to_release: boolean; stage: string | null }[],
): number {
  return items.filter(
    (i) => i.status !== 'done' || (i.to_release && i.stage !== 'production'),
  ).length
}
