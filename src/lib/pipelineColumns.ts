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
