import type { CrmArtifact } from '../db/types'

export type CrmArtifactGroupId = 'backend' | 'frontend'

export type CrmArtifactOption = { value: CrmArtifact; label: string }

export type CrmArtifactGroup = {
  id: CrmArtifactGroupId
  /**
   * Optgroup label in the Artifact picklist.
   * Uppercase + monospace so Backend/Frontend stay readable in native OS menus.
   */
  label: string
  artifacts: CrmArtifactOption[]
}

/**
 * Dynamics CRM artifact kinds for the Item Artifact picklist (English UI labels),
 * grouped BACKEND | FRONTEND.
 */
export const CRM_ARTIFACT_GROUPS: CrmArtifactGroup[] = [
  {
    id: 'backend',
    label: 'BACKEND',
    artifacts: [
      { value: 'plugin', label: 'Plugin' },
      { value: 'custom_api_action', label: 'Custom API / Action' },
      { value: 'workflow', label: 'Workflow' },
      { value: 'business_rule', label: 'Business rule' },
      { value: 'security_role', label: 'Security role' },
      { value: 'role', label: 'Role' },
      { value: 'record_global_config', label: 'Global Configuration Record' },
      { value: 'solution_component_generic', label: 'Solution component (generic)' },
      { value: 'app_visual_studio', label: 'App (Visual Studio)' },
    ],
  },
  {
    id: 'frontend',
    label: 'FRONTEND',
    artifacts: [
      { value: 'web_resource', label: 'Web resource' },
      { value: 'form', label: 'Form' },
      { value: 'view', label: 'View' },
      { value: 'ribbon_solution', label: 'Ribbon solution' },
    ],
  },
]

/** Flat list derived from groups (lookup / parse). */
export const CRM_ARTIFACTS: CrmArtifactOption[] = CRM_ARTIFACT_GROUPS.flatMap(
  (g) => g.artifacts,
)

const VALUES = new Set(CRM_ARTIFACTS.map((a) => a.value))

export function parseCrmArtifact(raw: unknown): CrmArtifact | null {
  const v = String(raw ?? '').trim()
  if (!v) return null
  // Known Dynamics set or any template-defined artifact id.
  if (VALUES.has(v as CrmArtifact)) return v as CrmArtifact
  return v
}
