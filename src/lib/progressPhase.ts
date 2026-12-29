import type { ProgressEntry } from '../db/types'
import { optionLabel, type LabeledOption } from './vaultEntityConfig'

/** Mutually exclusive Progress lifecycle phase (Think / DEV / UAT / PROD). */
export type ProgressPhase = 'think' | 'developments' | 'uat' | 'in_production'

/** Vault stage id that backs each Progress radio. */
const PROGRESS_PHASE_STAGE_ID: Record<ProgressPhase, string> = {
  think: 'think',
  developments: 'development',
  uat: 'testing',
  in_production: 'production',
}

const PROGRESS_PHASE_FALLBACK: Record<ProgressPhase, string> = {
  think: 'Think',
  developments: 'DEV',
  uat: 'UAT',
  in_production: 'PROD',
}

/** Progress radio label from vault stage labels (edits apply here). */
export function progressPhaseLabel(
  phase: ProgressPhase,
  stages: LabeledOption[],
): string {
  const id = PROGRESS_PHASE_STAGE_ID[phase]
  const opt = stages.find((s) => s.id === id)
  const label = opt ? optionLabel(opt, id).trim() : ''
  return label || PROGRESS_PHASE_FALLBACK[phase]
}

/** Think has no built-in stage: offer it only if the vault defines a `think` stage (or the entry already uses it). */
export function progressPhaseAvailable(
  phase: ProgressPhase,
  stages: LabeledOption[],
  active: boolean,
): boolean {
  return (
    active ||
    phase !== 'think' ||
    stages.some((s) => s.id === PROGRESS_PHASE_STAGE_ID.think)
  )
}

export type ProgressPhaseFlags = Pick<
  ProgressEntry,
  'think' | 'developments' | 'uat' | 'in_production'
>

/** Prefer the most advanced phase when legacy data has more than one set. */
export function resolveProgressPhase(flags: ProgressPhaseFlags): ProgressPhase | null {
  if (flags.in_production) return 'in_production'
  if (flags.uat) return 'uat'
  if (flags.developments) return 'developments'
  if (flags.think) return 'think'
  return null
}

export function progressPhaseFlags(phase: ProgressPhase | null): ProgressPhaseFlags {
  return {
    think: phase === 'think',
    developments: phase === 'developments',
    uat: phase === 'uat',
    in_production: phase === 'in_production',
  }
}

/**
 * Apply a phase patch: turning one phase on clears the others; turning the
 * active phase off clears all.
 */
export function mergeProgressPhasePatch(
  current: ProgressPhaseFlags,
  patch: Partial<ProgressPhaseFlags>,
): ProgressPhaseFlags {
  if (patch.think === true) return progressPhaseFlags('think')
  if (patch.developments === true) return progressPhaseFlags('developments')
  if (patch.uat === true) return progressPhaseFlags('uat')
  if (patch.in_production === true) return progressPhaseFlags('in_production')

  const clearedActive =
    (patch.think === false && current.think) ||
    (patch.developments === false && current.developments) ||
    (patch.uat === false && current.uat) ||
    (patch.in_production === false && current.in_production)

  if (clearedActive) {
    // If another phase was also set true in the same patch, prefer that.
    return progressPhaseFlags(null)
  }

  // No phase change in patch — still normalize exclusivity on current.
  return progressPhaseFlags(resolveProgressPhase({ ...current, ...patch }))
}
