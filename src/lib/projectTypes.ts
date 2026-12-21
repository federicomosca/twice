/** Stable English ids for standard IT project types. Labels are customizable. */
export const PROJECT_TYPE_IDS = [
  'software_dev',
  'crm_delivery',
  'migration',
  'integration',
  'data_etl',
  'infra_devops',
  'support',
  'analysis_consulting',
  'compliance',
] as const

export type ProjectTypeId = (typeof PROJECT_TYPE_IDS)[number]

export type ProjectTypeDef = {
  id: ProjectTypeId | string
  label_en: string
  label_it: string
  sort_order: number
  builtin: boolean
}

/** Default bilingual labels for the standard IT-domain set. */
export const DEFAULT_PROJECT_TYPES: ProjectTypeDef[] = [
  {
    id: 'software_dev',
    label_en: 'Software development',
    label_it: 'Sviluppo software',
    sort_order: 0,
    builtin: true,
  },
  {
    id: 'crm_delivery',
    label_en: 'CRM / Dynamics delivery',
    label_it: 'Delivery CRM / Dynamics',
    sort_order: 1,
    builtin: true,
  },
  {
    id: 'migration',
    label_en: 'Migration',
    label_it: 'Migrazione',
    sort_order: 2,
    builtin: true,
  },
  {
    id: 'integration',
    label_en: 'Integration',
    label_it: 'Integrazione',
    sort_order: 3,
    builtin: true,
  },
  {
    id: 'data_etl',
    label_en: 'Data / ETL',
    label_it: 'Dati / ETL',
    sort_order: 4,
    builtin: true,
  },
  {
    id: 'infra_devops',
    label_en: 'Infrastructure / DevOps',
    label_it: 'Infrastruttura / DevOps',
    sort_order: 5,
    builtin: true,
  },
  {
    id: 'support',
    label_en: 'Support / Maintenance',
    label_it: 'Supporto / Manutenzione',
    sort_order: 6,
    builtin: true,
  },
  {
    id: 'analysis_consulting',
    label_en: 'Analysis / Consulting',
    label_it: 'Analisi / Consulenza',
    sort_order: 7,
    builtin: true,
  },
  {
    id: 'compliance',
    label_en: 'Compliance / Certification',
    label_it: 'Compliance / Certificazione',
    sort_order: 8,
    builtin: true,
  },
]

export function parseProjectTypeId(
  raw: unknown,
  fallback: ProjectTypeId = 'software_dev',
): ProjectTypeId | string {
  const v = String(raw ?? '').trim()
  if (!v) return fallback
  return v
}
