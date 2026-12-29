import { useApp } from '../../app/AppContext'
import { getAccount } from '../../db/accounts'
import { knowledgePagesCiting } from '../../db/knowledge'
import { deleteTopic } from '../../db/deletions'
import { trackedMs } from '../../db/time'
import { updateTopic, type TopicPatch } from '../../db/topics'
import { getTreeProject } from '../../db/tree'
import type { Topic } from '../../db/types'
import { getProjectConfig, getVaultEntityConfig } from '../../db/vaultConfig'
import { plural } from '../../lib/i18n/plural'
import { tr } from '../../lib/i18n/tr'
import {
  topicHasPriority,
  topicStatus,
  topicStatusIconClass,
  topicStatusRowClass,
} from '../../lib/itemStatus'
import { optionLabel } from '../../lib/vaultEntityConfig'
import { BookLinks } from '../fields/BookLinks'
import { CustomOptionRadios } from '../fields/CustomOptionRadios'
import { DeleteButton } from '../common/DeleteButton'
import { IconKnowledge, IconTopic } from '../common/KindIcons'
import { NotesField } from '../fields/NotesField'
import { PriorityButton } from '../fields/PriorityButton'
import { PropRow } from '../fields/PropRow'
import { RecordFoot } from '../fields/RecordFoot'
import { DashboardToggle, TeamRows } from '../fields/TeamRows'
import { TopicItems } from './TopicItems'
import { DueRow, StartEndDates } from '../fields/WorkDates'
import { TypeButton, TypeRow } from '../fields/TypeField'
import { TimeTracker } from '../time/TimeTracker'
import { TrackedTile } from '../time/TrackedTile'
import { RecordHeader } from '../common/PageHeader'

/** The page of a Topic. */
export function TopicView({ topic }: { topic: Topic }) {
  const { open, askForKnowledge, askDelete, refresh } = useApp()
  const onChange = (patch: TopicPatch) => {
    updateTopic(topic.id, patch)
    refresh()
  }

  const project = getTreeProject(topic.project_id)!
  const account = project.account_id ? getAccount(project.account_id) : null
  const items = project.topics.find((t) => t.id === topic.id)?.items ?? []
  const config = getProjectConfig(project)
  const vaultConfig = getVaultEntityConfig()
  const citedIn = knowledgePagesCiting(topic.id)
  /** It follows from the Items: here it is only read. */
  const status = topicStatus(items)
  const statusLabel =
    status === 'done_pending'
      ? tr('To release')
      : status
        ? optionLabel(config.statuses.find((s) => s.id === status), status)
        : tr('No Items')

  const type = {
    id: topic.id,
    value: topic.topic_type,
    options: config.item_types,
    allowCustom: vaultConfig.topic_custom_type,
    onChange: (topic_type: string | null) => onChange({ topic_type }),
  }

  return (
    <div className="pane topic-pane">
      <RecordHeader
        title={topic.title}
        titleLabel={tr('Topic title')}
        beforeTitle={
          vaultConfig.topic_priority && topicHasPriority(items) ? (
            <PriorityButton
              options={config.priorities}
              value={topic.priority}
              onChange={(priority) => onChange({ priority })}
            />
          ) : null
        }
        onRename={(title) => onChange({ title })}
        kind={tr('Topic')}
        help="topic"
        kindIcon={<IconTopic className={topicStatusIconClass(items)} />}
        fallback={{ kind: 'project', id: project.id }}
        crumbs={[
          account && { label: account.name, page: { kind: 'account', id: account.id } },
          { label: project.name, page: { kind: 'project', id: project.id } },
        ]}
        actions={
          <>
            <DashboardToggle
              hidden={Boolean(topic.dashboard_hidden)}
              onHide={(dashboard_hidden) => onChange({ dashboard_hidden })}
            />
            <DeleteButton
              onClick={() =>
                askDelete({
                  title: tr('Delete topic “{0}”?', topic.title),
                  message: tr('This permanently removes the topic and {0} inside it.', plural(items.length, 'Item', 'Items')),
                  run: () => deleteTopic(topic.id),
                  done: tr('Topic deleted'),
                  after: { kind: 'project', id: project.id },
                })
              }
            />
          </>
        }
      />

      <div className="tracked-row">
        <TrackedTile ms={trackedMs({ kind: 'topic', id: topic.id })} />
        {vaultConfig.topic_due_dates ? (
          <StartEndDates start={topic.start_date} end={topic.end_date} />
        ) : null}
        <BookLinks about={{ kind: 'topic', id: topic.id }} />
        <div className="topic-knowledge">
          {citedIn.length > 0 ? (
            <>
              <span>{tr('Described in Knowledge:')}</span>
              {citedIn.map((page) => (
                <button
                  key={page.id}
                  type="button"
                  className="knowledge-open"
                  onClick={() => open({ kind: 'knowledge', id: project.id, pageId: page.id })}
                >
                  <IconKnowledge className="kind-icon" />{page.title}
                </button>
              ))}
            </>
          ) : (
            <button
              type="button"
              className="knowledge-open add-knowledge"
              onClick={() => askForKnowledge(topic.id)}
            >
              <IconKnowledge className="kind-icon" />{tr('Add to Knowledge')}</button>
          )}
        </div>
      </div>

      <div className="state-row">
        <TypeButton {...type} />
        <section className="state-strip" aria-label={tr('Status and stage')}>
          <PropRow name={tr('status')} label={tr('Status')}>
            <strong className={`topic-status ${topicStatusRowClass(items)}`}>{statusLabel}</strong>
          </PropRow>
          <PropRow name={tr('stage')} label={tr('Stage')}>
            <CustomOptionRadios
              name={`topic-stage-${topic.id}`}
              value={topic.stage}
              options={config.stages}
              allowCustom={vaultConfig.topic_custom_stage}
              onChange={(stage) => onChange({ stage })}
            />
          </PropRow>
        </section>
      </div>

      <div className="props-split">
        <section className="props" aria-label={tr('Properties')}>
          <div className="props-head">
            <span>{tr('Properties')}</span>
          </div>
          <TypeRow {...type} />
          <TeamRows kind="topic" owner={topic} />
          {vaultConfig.topic_due_dates ? (
            <DueRow due={topic.due_at} onChange={(due_at) => onChange({ due_at })} />
          ) : null}
        </section>
        <TimeTracker subject={{ kind: 'topic', id: topic.id }} />
      </div>

      <TopicItems topic={topic} items={items} statuses={config.statuses} />
      <NotesField
        value={topic.notes}
        label={tr('Topic notes')}
        onChange={(notes) => onChange({ notes })}
      />
      <RecordFoot kind="topic" record={topic} />
    </div>
  )
}
