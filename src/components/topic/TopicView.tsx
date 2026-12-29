import { useApp } from '../../app/AppContext'
import { getAccount } from '../../db/accounts'
import { knowledgePagesCiting } from '../../db/knowledge'
import { deleteTopic } from '../../db/deletions'
import { trackedMs } from '../../db/timeAndActivity'
import { updateTopic, type TopicPatch } from '../../db/topics'
import { getTreeProject } from '../../db/tree'
import type { Topic } from '../../db/types'
import { getProjectConfig, getVaultEntityConfig } from '../../db/vaultConfig'
import { plural } from '../../lib/i18n/plural'
import { tr } from '../../lib/i18n/tr'
import { isTopicListPriorityActive, topicStatusIconClass } from '../../lib/itemStatus'
import { BookLinks } from '../fields/BookLinks'
import { CalendarDateFields } from '../fields/CalendarDateFields'
import { CustomOptionRadios } from '../fields/CustomOptionRadios'
import { DeleteButton } from '../common/DeleteButton'
import { TopicTypeIcon } from '../common/ItemTypeTag'
import { IconKnowledge, IconTopic } from '../common/KindIcons'
import { NotesField } from '../fields/NotesField'
import { PaneBackNav } from '../common/PaneBackNav'
import { PriorityRow } from '../fields/PriorityRow'
import { PropRow } from '../fields/PropRow'
import { RecordFoot } from '../fields/RecordFoot'
import { DashboardToggle, TeamRows } from '../fields/TeamRows'
import { TopicItems } from './TopicItems'
import { TimeTracker } from '../time/TimeTracker'
import { TitleInput } from '../common/TitleInput'
import { TrackedTile } from '../time/TrackedTile'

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

  return (
    <div className="pane topic-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('Topic')}
            help="topic"
            kindIcon={<IconTopic className={topicStatusIconClass(items)} />}
            fallback={{ kind: 'project', id: project.id }}
            crumbs={[
              ...(account
                ? [{ label: account.name, page: { kind: 'account' as const, id: account.id } }]
                : []),
              { label: project.name, page: { kind: 'project', id: project.id } },
            ]}
          />
          <TitleInput
            value={topic.title}
            aria-label={tr('Topic title')}
            onChange={(title) => onChange({ title })}
          />
        </div>
        <div className="pane-actions">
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
        </div>
      </header>

      <div className="tracked-row">
        <TrackedTile ms={trackedMs({ kind: 'topic', id: topic.id })} />
        {vaultConfig.topic_due_dates ? (
          <div className="topic-dates">
            <CalendarDateFields
              show="dates"
              startDate={topic.start_date}
              endDate={topic.end_date}
              dueAt={topic.due_at}
              onDueChange={(due_at) => onChange({ due_at })}
            />
          </div>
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

      <div className="props-split">
        <section className="props" aria-label={tr('Properties')}>
          <div className="props-head">
            <span>{tr('Properties')}</span>
          </div>
          <PropRow name={tr('type')} label={tr('Type')} className="topic-type-row">
            <CustomOptionRadios
              name={`topic-type-${topic.id}`}
              value={topic.topic_type === 'mixed' ? null : topic.topic_type}
              options={config.item_types.filter((t) => t.id !== 'mixed')}
              allowCustom={vaultConfig.topic_custom_type}
              onChange={(topic_type) => onChange({ topic_type })}
              iconFor={(id) => <TopicTypeIcon type={id} />}
            />
          </PropRow>
          <PropRow name={tr('stage')} label={tr('Stage')} className="topic-stage-row">
            <CustomOptionRadios
              name={`topic-stage-${topic.id}`}
              value={topic.stage}
              options={config.stages}
              allowCustom={vaultConfig.topic_custom_stage}
              onChange={(stage) => onChange({ stage })}
            />
          </PropRow>
          <TeamRows kind="topic" owner={topic} />
          {vaultConfig.topic_priority && isTopicListPriorityActive(items) ? (
            <PriorityRow
              id={topic.id}
              className="topic-priority-row"
              options={config.priorities}
              value={topic.priority}
              onChange={(priority) => onChange({ priority })}
            />
          ) : null}
          {vaultConfig.topic_due_dates ? (
            <CalendarDateFields
              show="due"
              startDate={topic.start_date}
              endDate={topic.end_date}
              dueAt={topic.due_at}
              onDueChange={(due_at) => onChange({ due_at })}
            />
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
