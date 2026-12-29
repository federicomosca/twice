/** How far a project is, on its Progress tile. In the vault each phase is a column with 1 or 0. */
import { optionLabel, type LabeledOption } from './vaultEntityConfig'

export const PHASES = ['think', 'developments', 'uat', 'in_production'] as const
export type ProgressPhase = (typeof PHASES)[number]

/** The most advanced one, where an old vault has more than one. */
export const phaseOf = (row: Record<ProgressPhase, number>): ProgressPhase | null =>
  PHASES.findLast((phase) => row[phase] === 1) ?? null

export const phaseColumns = (chosen: ProgressPhase | null) =>
  Object.fromEntries(PHASES.map((phase) => [phase, phase === chosen]))

const STAGE_OF = { developments: 'development', uat: 'testing', in_production: 'production' }

/** A phase is called as the stage of Topics and Items; only “Think” has none. */
export function phaseLabel(phase: ProgressPhase, stages: LabeledOption[]): string {
  if (phase === 'think') return 'Think'
  return optionLabel(stages.find((stage) => stage.id === STAGE_OF[phase]))
}
