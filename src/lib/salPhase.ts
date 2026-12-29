import type { SalEntry } from '../db/types'
import { optionLabel, type LabeledOption } from './workspaceEntityConfig'

/** Mutually exclusive SAL lifecycle phase (Think / DEV / UAT / PROD). */
export type SalPhase = 'think' | 'developments' | 'uat' | 'in_production'

/** Vault stage id that backs each SAL radio. */
const SAL_PHASE_STAGE_ID: Record<SalPhase, string> = {
  think: 'think',
  developments: 'sviluppo',
  uat: 'collaudo',
  in_production: 'produzione',
}

const SAL_PHASE_FALLBACK: Record<SalPhase, string> = {
  think: 'Think',
  developments: 'DEV',
  uat: 'UAT',
  in_production: 'PROD',
}

/** SAL radio label from vault stage labels (edits apply here). */
export function salPhaseLabel(
  phase: SalPhase,
  stages: LabeledOption[],
): string {
  const id = SAL_PHASE_STAGE_ID[phase]
  const opt = stages.find((s) => s.id === id)
  const label = opt ? optionLabel(opt, id).trim() : ''
  return label || SAL_PHASE_FALLBACK[phase]
}

/** Think has no built-in stage: offer it only if the vault defines a `think` stage (or the entry already uses it). */
export function salPhaseAvailable(
  phase: SalPhase,
  stages: LabeledOption[],
  active: boolean,
): boolean {
  return (
    active ||
    phase !== 'think' ||
    stages.some((s) => s.id === SAL_PHASE_STAGE_ID.think)
  )
}

export type SalPhaseFlags = Pick<
  SalEntry,
  'think' | 'developments' | 'uat' | 'in_production'
>

/** Prefer the most advanced phase when legacy data has more than one set. */
export function resolveSalPhase(flags: SalPhaseFlags): SalPhase | null {
  if (flags.in_production) return 'in_production'
  if (flags.uat) return 'uat'
  if (flags.developments) return 'developments'
  if (flags.think) return 'think'
  return null
}

export function salPhaseFlags(phase: SalPhase | null): SalPhaseFlags {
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
export function mergeSalPhasePatch(
  current: SalPhaseFlags,
  patch: Partial<SalPhaseFlags>,
): SalPhaseFlags {
  if (patch.think === true) return salPhaseFlags('think')
  if (patch.developments === true) return salPhaseFlags('developments')
  if (patch.uat === true) return salPhaseFlags('uat')
  if (patch.in_production === true) return salPhaseFlags('in_production')

  const clearedActive =
    (patch.think === false && current.think) ||
    (patch.developments === false && current.developments) ||
    (patch.uat === false && current.uat) ||
    (patch.in_production === false && current.in_production)

  if (clearedActive) {
    // If another phase was also set true in the same patch, prefer that.
    return salPhaseFlags(null)
  }

  // No phase change in patch — still normalize exclusivity on current.
  return salPhaseFlags(resolveSalPhase({ ...current, ...patch }))
}
