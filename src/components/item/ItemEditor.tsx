import { useApp } from '../../app/AppContext'
import { useItemActions } from '../../app/useItemActions'
import { getAccount } from '../../db/accounts'
import { copyItemToBooks } from '../../db/books'
import { deleteItem } from '../../db/deletions'
import { getItem, type ItemPatch } from '../../db/items'
import { getProject } from '../../db/projects'
import { trackedMs } from '../../db/timeAndActivity'
import { listTopicsForProject } from '../../db/topics'
import type { Item, ItemStatus, NavSelection } from '../../db/types'
import {
  getProjectConfig,
  getVaultEntityConfig,
  listArtifactTags,
  rememberArtifactTag,
} from '../../db/vaultConfig'
import { parseCrmArtifact } from '../../lib/crmArtifact'
import { tr } from '../../lib/i18n/tr'
import { isActivePriorityStatus, itemVisualStatus } from '../../lib/itemStatus'
import { optionLabel } from '../../lib/vaultEntityConfig'
import { ArtifactTagInput } from '../fields/ArtifactTagInput'
import { CalendarDateFields } from '../fields/CalendarDateFields'
import { CustomOptionRadios } from '../fields/CustomOptionRadios'
import { DeleteButton } from '../common/DeleteButton'
import { ItemRelationsSection } from './ItemRelationsSection'
import { ItemRelease } from './ItemRelease'
import { ItemTypeIcon } from '../common/ItemTypeTag'
import { IconBook, IconItem } from '../common/KindIcons'
import { NotesField } from '../fields/NotesField'
import { PaneBackNav } from '../common/PaneBackNav'
import { PriorityRow } from '../fields/PriorityRow'
import { PropRow } from '../fields/PropRow'
import { RecordFoot } from '../fields/RecordFoot'
import { DashboardToggle, TeamRows } from '../fields/TeamRows'
import { TimeTracker } from '../time/TimeTracker'
import { TitleInput } from '../common/TitleInput'
import { TrackedTile } from '../time/TrackedTile'

/** The order the status is picked in: the work ahead first. */
const STATUS_ORDER: ItemStatus[] = ['todo', 'in_progress', 'done', 'suspended']

/** The page of an Item. */
export function ItemEditor({ item }: { item: Item }) {
  const { open, openCreated, create, askDelete, refresh, flash, tick } = useApp()
  const { change } = useItemActions()
  const onChange = (patch: ItemPatch) => change(item, patch)

  const project = getProject(item.project_id)!
  const account = project.account_id ? getAccount(project.account_id) : null
  const topics = listTopicsForProject(item.project_id)
  const topic = topics.find((t) => t.id === item.topic_id)
  const source = item.source_item_id ? getItem(item.source_item_id) : null
  const config = getProjectConfig(project)
  const custom = getVaultEntityConfig()

  const parent: NavSelection = topic
    ? { kind: 'topic', id: topic.id }
    : { kind: 'project', id: project.id }

  const learntSomething = () => {
    const bookPage = copyItemToBooks(item)
    refresh()
    flash(tr('Page created'))
    openCreated({ kind: 'book-page', id: bookPage.id })
  }

  return (
    <div className="pane item-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('Item')}
            help="item"
            kindIcon={
              <IconItem
                className={`kind-icon item-icon ${itemVisualStatus(item)}`}
                status={itemVisualStatus(item)}
                priority={item.priority}
              />
            }
            fallback={parent}
            crumbs={[
              ...(account
                ? [{ label: account.name, page: { kind: 'account' as const, id: account.id } }]
                : []),
              { label: project.name, page: { kind: 'project', id: project.id } },
              ...(topic ? [{ label: topic.title, page: parent }] : []),
            ]}
          />
          <div className="title-row">
            <TitleInput
              value={item.title}
              onChange={(title) => onChange({ title })}
              aria-label={tr('Item title')}
            />
          </div>
        </div>
        <div className="pane-actions">
          <DashboardToggle
            hidden={Boolean(item.dashboard_hidden)}
            onHide={(dashboard_hidden) => onChange({ dashboard_hidden })}
          />
          <button
            type="button"
            className="ghost icon-action"
            title={tr('Learnt something — copy this Item to Books as a page')}
            aria-label={tr('Learnt something')}
            onClick={learntSomething}
          >
            <IconBook className="kind-icon" />
          </button>
          <DeleteButton
            onClick={() =>
              askDelete({
                title: tr('Delete Item “{0}”?', item.title),
                message: tr('This permanently removes the Item and its tracked time.'),
                run: () => deleteItem(item.id),
                done: tr('Item deleted'),
                after: parent,
              })
            }
          />
        </div>
      </header>

      {item.source_item_id ? (
        <p className="book-page-source">
          {source ? (
            <button
              type="button"
              className="linkish"
              onClick={() => open({ kind: 'item', id: source.id })}
            >{tr('Source item: ')}{source.title}
            </button>
          ) : (
            <span className="muted small">{tr('Source Item linked')}</span>
          )}
        </p>
      ) : null}

      <div className="tracked-row">
        <TrackedTile ms={trackedMs({ kind: 'item', id: item.id })} />
        <div className="topic-dates">
          <CalendarDateFields
            show="dates"
            startDate={item.start_date}
            endDate={item.end_date}
            dueAt={item.due_at}
            onDueChange={(due_at) => onChange({ due_at })}
          />
        </div>
        <ItemRelease item={item} onChange={onChange} />
      </div>

      <div className="props-split">
        <section className="props" aria-label={tr('Properties')}>
          <div className="props-head">
            <span>{tr('Properties')}</span>
          </div>

          <PropRow name={tr('topic')} label={tr('Topic')} className="item-topic-row">
            <select
              value={item.topic_id ?? ''}
              onChange={(e) => onChange({ topic_id: e.target.value || null })}
            >
              <option value="">{tr('— Quick Item —')}</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </PropRow>

          <PropRow name={tr('status')} label={tr('Status')}>
            {STATUS_ORDER.map((status) => (
              <label key={status} className="check item-type-option">
                <input
                  type="radio"
                  name={`item-status-${item.id}`}
                  checked={item.status === status}
                  onChange={() => onChange({ status })}
                />
                {optionLabel(config.statuses.find((s) => s.id === status), status)}
              </label>
            ))}
          </PropRow>

          <PropRow name={tr('type')} label={tr('Type')}>
            <CustomOptionRadios
              name={`item-type-${item.id}`}
              value={item.item_type}
              options={config.item_types.filter((t) => t.id !== 'mixed')}
              allowCustom={custom.item_custom_type}
              onChange={(item_type) => onChange({ item_type })}
              iconFor={(id) => <ItemTypeIcon type={id} />}
            />
          </PropRow>

          <PropRow name={tr('stage')} label={tr('Stage')} className="item-stage-row">
            <CustomOptionRadios
              name={`item-stage-${item.id}`}
              value={item.stage}
              options={config.stages}
              allowCustom={custom.item_custom_stage}
              onChange={(stage) => onChange({ stage })}
            />
          </PropRow>

          <TeamRows kind="item" owner={item} />

          {isActivePriorityStatus(item.status) ? (
            <PriorityRow
              id={item.id}
              options={config.priorities}
              value={item.priority}
              onChange={(priority) => onChange({ priority })}
            />
          ) : null}

          <CalendarDateFields
            show="due"
            startDate={item.start_date}
            endDate={item.end_date}
            dueAt={item.due_at}
            dueMax={topic?.due_at}
            onDueChange={(due_at) => onChange({ due_at })}
          />
        </section>
        <div className="props-side">
          <section className="props props-mini" aria-label={tr('Artifact')}>
            <div className="prop-row item-crm-artifact-row">
              <label className="prop-key" htmlFor={`item-crm-artifact-${item.id}`}>
                {tr('artifact')}
              </label>
              <div className="prop-val">
                <ArtifactTagInput
                  // Remount when the value is set from outside (release prompt),
                  // otherwise the field keeps showing its empty edit state.
                  key={item.crm_artifact}
                  id={`item-crm-artifact-${item.id}`}
                  value={item.crm_artifact}
                  tags={listArtifactTags()}
                  onChange={(next) => onChange({ crm_artifact: parseCrmArtifact(next ?? '') })}
                  onRemember={rememberArtifactTag}
                />
              </div>
            </div>
          </section>
          <TimeTracker subject={{ kind: 'item', id: item.id }} />
        </div>
      </div>

      <ItemRelationsSection
        item={item}
        tick={tick}
        onChanged={refresh}
        onFlash={flash}
        onOpenItem={(id) => open({ kind: 'item', id })}
        onCreateRelated={() =>
          create({
            type: 'item',
            projectId: item.project_id,
            topicId: item.topic_id,
            relateToItemId: item.id,
          })
        }
      />

      <NotesField
        value={item.body}
        label={tr('Item notes')}
        onChange={(body) => onChange({ body })}
      />
      <RecordFoot kind="item" record={item} />
    </div>
  )
}
