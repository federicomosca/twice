import { useApp } from '../../app/AppContext'
import { useItemActions } from '../../app/useItemActions'
import { getAccount } from '../../db/accounts'
import { deleteItem } from '../../db/deletions'
import { getItem, type ItemPatch } from '../../db/items'
import { getProject } from '../../db/projects'
import { trackedMs } from '../../db/time'
import { getTopic } from '../../db/topics'
import type { Item, ItemStatus, NavSelection } from '../../db/types'
import { getProjectConfig, optionsFor } from '../../db/vaultConfig'
import { tr } from '../../lib/i18n/tr'
import { isOpenItemStatus, itemVisualStatus } from '../../lib/itemStatus'
import { optionLabel } from '../../lib/vaultEntityConfig'
import { DeleteButton } from '../common/DeleteButton'
import { ItemRelations } from './ItemRelations'
import { ItemRelease } from './ItemRelease'
import { MoveItemButton } from './MoveItemButton'
import { ItemIcon } from '../common/StatusMark'
import { BookLinks } from '../fields/BookLinks'
import { KeepButton } from '../fields/KeepButton'
import { KnowledgeLinks } from '../fields/KnowledgeLinks'
import { NotesField } from '../fields/NotesField'
import { OptionRadios } from '../fields/OptionRadios'
import { PriorityButton } from '../fields/PriorityButton'
import { RecordFoot } from '../fields/RecordFoot'
import { StateStrip } from '../fields/StateStrip'
import { DashboardNotesToggle, DashboardToggle } from '../fields/DashboardButtons'
import { DueStrip, StartEndDates } from '../fields/WorkDates'
import { TypeButton } from '../fields/TypeButton'
import { TimeTracker } from '../time/TimeTracker'
import { TrackedTile } from '../time/TrackedTile'
import { RecordHeader } from '../common/PageHeader'

/** The order the status is picked in: the work ahead first. */
const STATUS_ORDER: ItemStatus[] = ['todo', 'in_progress', 'done', 'suspended']

/** The page of an Item. */
export function ItemEditor({ item }: { item: Item }) {
  const { open, askDelete } = useApp()
  const { change } = useItemActions()
  const onChange = (patch: ItemPatch) => change(item, patch)

  const project = getProject(item.project_id)!
  const account = project.account_id ? getAccount(project.account_id) : null
  const topic = item.topic_id ? getTopic(item.topic_id) : null
  const source = item.source_item_id ? getItem(item.source_item_id) : null
  const config = getProjectConfig(project)

  const owner = { kind: 'item', id: item.id } as const
  const parent: NavSelection = topic
    ? { kind: 'topic', id: topic.id }
    : { kind: 'project', id: project.id }

  return (
    <div className="pane item-pane">
      <RecordHeader
        title={item.title}
        titleLabel={tr('Item title')}
        beforeTitle={
          isOpenItemStatus(item.status) ? (
            <PriorityButton
              options={config.priorities}
              value={item.priority}
              onChange={(priority) => onChange({ priority })}
            />
          ) : null
        }
        onRename={(title) => onChange({ title })}
        kind={tr('Item')}
        help="item"
        kindIcon={<ItemIcon item={item} />}
        fallback={parent}
        crumbs={[
          account && { label: account.name, page: { kind: 'account', id: account.id } },
          { label: project.name, page: { kind: 'project', id: project.id } },
          topic && { label: topic.title, page: parent },
        ]}
        actions={
          <>
            <DashboardToggle
              shown={!item.dashboard_hidden}
              onShow={(shown) => onChange({ dashboard_hidden: !shown })}
            />
            <DashboardNotesToggle
              shown={item.dashboard_notes}
              onShow={(dashboard_notes) => onChange({ dashboard_notes })}
            />
            <KeepButton source={owner} title={item.title} notes={item.body} projectId={project.id} />
            <MoveItemButton item={item} />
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
          </>
        }
      />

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
        <StartEndDates start={item.start_date} end={item.end_date} />
        <BookLinks about={owner} />
        <KnowledgeLinks about={owner} />
        <ItemRelease item={item} onChange={onChange} />
      </div>

      <div className="state-row">
        <TypeButton
          value={item.item_type}
          options={optionsFor('type', item.item_type)}
          onChange={(item_type) => onChange({ item_type })}
        />
        <StateStrip name={tr('status')} label={tr('Status')}>
          {STATUS_ORDER.map((status) => (
            <label
              key={status}
              className={`check item-type-option topic-status-${itemVisualStatus({ ...item, status })}`}
            >
              <input
                type="radio"
                name={`item-status-${item.id}`}
                checked={item.status === status}
                onChange={() => onChange({ status })}
              />
              {optionLabel(config.statuses.find((s) => s.id === status), status)}
            </label>
          ))}
        </StateStrip>
        <StateStrip name={tr('stage')} label={tr('Stage')}>
          <OptionRadios
            name={`item-stage-${item.id}`}
            value={item.stage}
            options={optionsFor('stage', item.stage)}
            onChange={(stage) => onChange({ stage })}
          />
        </StateStrip>
      </div>

      <div className="state-row">
        <DueStrip due={item.due_at} max={topic?.due_at} onChange={(due_at) => onChange({ due_at })} />
        <TimeTracker subject={{ kind: 'item', id: item.id }} />
      </div>

      <ItemRelations item={item} />

      <NotesField
        value={item.body}
        label={tr('Item notes')}
        onChange={(body) => onChange({ body })}
      />
      <RecordFoot kind="item" record={item} />
    </div>
  )
}
