import { useApp } from '../../app/AppContext'
import { getAccount } from '../../db/accounts'
import { manualPagesCiting } from '../../db/manual'
import { getTreeProject } from '../../db/projects'
import { sumTrackedMsForTema } from '../../db/timeAndActivity'
import { deleteTema, updateTema } from '../../db/topics'
import type { Tema } from '../../db/types'
import { getProjectConfig, getWorkspaceEntityConfig } from '../../db/vaultConfig'
import { plural } from '../../lib/i18n/plural'
import { tr } from '../../lib/i18n/tr'
import { isTemaListPriorityActive, temaStatusIconClass } from '../../lib/itemStatus'
import { CalendarDateFields } from '../fields/CalendarDateFields'
import { CustomOptionRadios } from '../fields/CustomOptionRadios'
import { DeleteButton } from '../common/DeleteButton'
import { TemaTypeIcon } from '../common/ItemTypeTag'
import { IconManual, IconTema } from '../common/KindIcons'
import { NotesField } from '../fields/NotesField'
import { PaneBackNav } from '../common/PaneBackNav'
import { PriorityRow } from '../fields/PriorityRow'
import { PropRow } from '../fields/PropRow'
import { RecordFoot } from '../fields/RecordFoot'
import { DashboardToggle, TeamRows } from '../fields/TeamRows'
import { TemaItems } from './TemaItems'
import { TimeTracker } from '../time/TimeTracker'
import { TitleInput } from '../common/TitleInput'
import { TrackedTile } from '../time/TrackedTile'

/** The page of a Topic. */
export function TemaView({ tema }: { tema: Tema }) {
  const { open, askForManual, askDelete, refresh } = useApp()
  const onChange = (patch: Parameters<typeof updateTema>[1]) => {
    updateTema(tema.id, patch)
    refresh()
  }

  const project = getTreeProject(tema.project_id)!
  const account = project.account_id ? getAccount(project.account_id) : null
  const items = project.temi.find((t) => t.id === tema.id)?.items ?? []
  const config = getProjectConfig(project)
  const vaultConfig = getWorkspaceEntityConfig()
  const citedIn = manualPagesCiting(tema.id)

  return (
    <div className="pane tema-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('Topic')}
            help="topic"
            kindIcon={<IconTema className={temaStatusIconClass(items)} />}
            fallback={{ kind: 'project', id: project.id }}
            crumbs={[
              ...(account
                ? [{ label: account.name, page: { kind: 'account' as const, id: account.id } }]
                : []),
              { label: project.name, page: { kind: 'project', id: project.id } },
            ]}
          />
          <TitleInput
            value={tema.title}
            aria-label={tr('Topic title')}
            onChange={(title) => onChange({ title })}
          />
        </div>
        <div className="pane-actions">
          <DashboardToggle
            hidden={Boolean(tema.dashboard_hidden)}
            onHide={(dashboard_hidden) => onChange({ dashboard_hidden })}
          />
          <DeleteButton
            onClick={() =>
              askDelete({
                title: tr('Delete topic “{0}”?', tema.title),
                message: tr('This permanently removes the topic and {0} inside it.', plural(items.length, 'Item', 'Items')),
                run: () => deleteTema(tema.id),
                done: tr('Topic deleted'),
                after: { kind: 'project', id: project.id },
              })
            }
          />
        </div>
      </header>

      <div className="tracked-row">
        <TrackedTile ms={sumTrackedMsForTema(tema.id)} />
        {vaultConfig.tema_due_dates ? (
          <div className="tema-dates">
            <CalendarDateFields
              show="dates"
              startDate={tema.start_date}
              endDate={tema.end_date}
              dueAt={tema.due_at}
              onDueChange={(due_at) => onChange({ due_at })}
            />
          </div>
        ) : null}
        <div className="tema-manual">
          {citedIn.length > 0 ? (
            <>
              <span>{tr('Described in Knowledge:')}</span>
              {citedIn.map((page) => (
                <button
                  key={page.id}
                  type="button"
                  className="manual-open"
                  onClick={() => open({ kind: 'manual', id: project.id, pageId: page.id })}
                >
                  <IconManual className="kind-icon" />{page.title}
                </button>
              ))}
            </>
          ) : (
            <button
              type="button"
              className="manual-open add-knowledge"
              onClick={() => askForManual(tema.id)}
            >
              <IconManual className="kind-icon" />{tr('Add to Knowledge')}</button>
          )}
        </div>
      </div>

      <div className="props-split">
        <section className="props" aria-label={tr('Properties')}>
          <div className="props-head">
            <span>{tr('Properties')}</span>
          </div>
          <PropRow name={tr('type')} label={tr('Type')} className="tema-type-row">
            <CustomOptionRadios
              name={`tema-type-${tema.id}`}
              value={tema.tema_type === 'mixed' ? null : tema.tema_type}
              options={config.item_types.filter((t) => t.id !== 'mixed')}
              allowCustom={vaultConfig.tema_custom_type}
              onChange={(tema_type) => onChange({ tema_type })}
              iconFor={(id) => <TemaTypeIcon type={id} />}
            />
          </PropRow>
          <PropRow name={tr('stage')} label={tr('Stage')} className="tema-stage-row">
            <CustomOptionRadios
              name={`tema-stage-${tema.id}`}
              value={tema.stage}
              options={config.stages}
              allowCustom={vaultConfig.tema_custom_stage}
              onChange={(stage) => onChange({ stage })}
            />
          </PropRow>
          <TeamRows kind="tema" owner={tema} />
          {vaultConfig.tema_priority && isTemaListPriorityActive(items) ? (
            <PriorityRow
              id={tema.id}
              className="tema-priority-row"
              options={config.priorities}
              value={tema.priority}
              onChange={(priority) => onChange({ priority })}
            />
          ) : null}
          {vaultConfig.tema_due_dates ? (
            <CalendarDateFields
              show="due"
              startDate={tema.start_date}
              endDate={tema.end_date}
              dueAt={tema.due_at}
              onDueChange={(due_at) => onChange({ due_at })}
            />
          ) : null}
        </section>
        <TimeTracker subject={{ kind: 'tema', id: tema.id }} />
      </div>

      <TemaItems tema={tema} items={items} statuses={config.statuses} />
      <NotesField
        value={tema.notes}
        label={tr('Topic notes')}
        onChange={(notes) => onChange({ notes })}
      />
      <RecordFoot kind="tema" record={tema} />
    </div>
  )
}
