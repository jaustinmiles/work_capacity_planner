import { useState, useEffect } from 'react'
import { Space, Typography, Tag, Checkbox, Button, Input, Popconfirm, Tooltip, Modal } from '@arco-design/web-react'
import { IconEdit, IconDelete, IconClockCircle, IconCalendar, IconExclamationCircle, IconCheckCircleFill, IconMindMapping, IconPlayArrow, IconUndo, IconLoop } from '@arco-design/web-react/icon'
import { Task } from '@shared/types'
import { useTaskStore } from '../../store/useTaskStore'
import { UnifiedTaskEdit } from './UnifiedTaskEdit'
import { TaskTimeLoggingModal } from './TaskTimeLoggingModal'
import { WorkSessionsModal } from './WorkSessionsModal'
import { WorkflowProgressTracker } from '../progress/WorkflowProgressTracker'
import { getDatabase } from '../../services/database'
import { Message } from '../common/Message'
import { SequencedTask } from '@shared/sequencing-types'
import { useSortedUserTaskTypes } from '../../store/useUserTaskTypeStore'
import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'
import { logger } from '@/logger'
import { ThemeColor, ThemeShadow } from '../../theme/theme-tokens'
import { WaxSeal } from '../common/WaxSeal'
import { useSkinFeature, useSkinSound } from '../../hooks/useSkinTheme'
import { useBecameTrue } from '../../hooks/useBecameTrue'
import { SkinFeature } from '../../theme/skins'
import { SkinSound } from '../../theme/skin-sounds'


dayjs.extend(relativeTime)

const { Text } = Typography

interface TaskItemProps {
  task: Task
  showUnarchive?: boolean
  /** Step IDs that matched a search query - used for highlighting */
  matchedStepIds?: string[] | undefined
}

export function TaskItem({ task, showUnarchive = false, matchedStepIds }: TaskItemProps) {
  const { toggleTaskComplete, deleteTask, selectTask, updateTask, loadTasks, promoteTaskToWorkflow } = useTaskStore()
  const userTypes = useSortedUserTaskTypes()
  const showWaxSeal = useSkinFeature(SkinFeature.WaxSealCompletion) && task.completed
  const justCompleted = useBecameTrue(task.completed)
  const playSound = useSkinSound()
  useEffect(() => {
    if (justCompleted) playSound(SkinSound.WaxStamp)
  }, [justCompleted, playSound])
  const [isEditing, setIsEditing] = useState(false)
  const [editedName, setEditedName] = useState(task.name)
  const [showEditModal, setShowEditModal] = useState(false)
  const [showTimeModal, setShowTimeModal] = useState(false)
  const [showProgressModal, setShowProgressModal] = useState(false)
  const [showSessionsModal, setShowSessionsModal] = useState(false)
  const [loggedTime, setLoggedTime] = useState<number>(0)

  useEffect(() => {
    // Fetch logged time for this task
    getDatabase().getTaskTotalLoggedTime(task.id).then(time => {
      setLoggedTime(time)
    }).catch(err => {
      logger.ui.error('Failed to fetch logged time', {
        error: err instanceof Error ? err.message : String(err),
        taskId: task.id,
      })
    })
  }, [task.id, task.actualDuration]) // Re-fetch when actualDuration changes

  // Priority thresholds (importance × urgency scale is 1-100)
  const HIGH_PRIORITY_THRESHOLD = 64   // 8×8 or higher
  const MEDIUM_PRIORITY_THRESHOLD = 36 // 6×6 or higher

  const priorityScore = task.importance * task.urgency
  const priorityColor = priorityScore >= HIGH_PRIORITY_THRESHOLD ? 'red' :
    priorityScore >= MEDIUM_PRIORITY_THRESHOLD ? 'orange' :
      'green'

  const priorityStatus = priorityScore >= HIGH_PRIORITY_THRESHOLD ? 'High Priority' :
    priorityScore >= MEDIUM_PRIORITY_THRESHOLD ? 'Medium Priority' :
      'Low Priority'

  const handleSave = async () => {
    if (editedName.trim()) {
      try {
        logger.ui.info('Task name updated', {
          taskId: task.id,
          oldName: task.name,
          newName: editedName.trim(),
        })
        await updateTask(task.id, { name: editedName.trim() })
        setIsEditing(false)
      } catch (__error) {
        // Error already handled by store
      }
    }
  }

  const handleCancel = () => {
    setEditedName(task.name)
    setIsEditing(false)
  }

  const handleUnarchive = async () => {
    try {
      await getDatabase().unarchiveTask(task.id)
      Message.success(`Unarchived: ${task.name}`)
      logger.ui.info('Task unarchived', { taskId: task.id, taskName: task.name })
      // Reload tasks with archived included to update the UI
      await loadTasks(true)
    } catch (error) {
      Message.error('Failed to unarchive task')
      logger.ui.error('Failed to unarchive task', {
        error: error instanceof Error ? error.message : String(error),
        taskId: task.id,
      })
    }
  }

  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60)
    const mins = minutes % 60
    if (hours > 0) {
      return `${hours}h ${mins > 0 ? `${mins}m` : ''}`
    }
    return `${mins}m`
  }

  return (
    <div
      style={{
        padding: '16px',
        background: task.completed ? ThemeColor.FillSubtle : ThemeColor.BgSurface,
        borderRadius: '8px',
        border: `1px solid ${ThemeColor.Border}`,
        transition: 'all 0.2s',
        opacity: task.completed ? 0.7 : 1,
      }}
      onMouseEnter={(e) => {
        if (!task.completed) {
          e.currentTarget.style.boxShadow = ThemeShadow.Raised
          e.currentTarget.style.borderColor = ThemeColor.BorderStrong
        }
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = 'none'
        e.currentTarget.style.borderColor = ThemeColor.Border
      }}
    >
      <Space style={{ width: '100%', justifyContent: 'space-between' }} align="start">
        <Space align="start">
          <Checkbox
            checked={task.completed}
            onChange={() => {
              logger.ui.info('Task completion toggled', {
                taskId: task.id,
                taskName: task.name,
                completed: !task.completed,
              })
              toggleTaskComplete(task.id).catch(console.error)
            }}
            style={{ marginTop: 2 }}
          />

          <div style={{ flex: 1 }}>
            {isEditing ? (
              <Space>
                <Input
                  value={editedName}
                  onChange={setEditedName}
                  onPressEnter={handleSave}
                  style={{ width: 300 }}
                  autoFocus
                />
                <Button type="primary" size="small" onClick={handleSave}>
                  Save
                </Button>
                <Button size="small" onClick={handleCancel}>
                  Cancel
                </Button>
              </Space>
            ) : (
              <>
                <Text
                  style={{
                    fontSize: 16,
                    fontWeight: 500,
                    cursor: 'pointer',
                    textDecoration: task.completed ? 'line-through' : 'none',
                  }}
                  onClick={() => {
                    logger.ui.debug('Task selected', { taskId: task.id, taskName: task.name })
                    selectTask(task.id)
                  }}
                  className="hover:text-blue-600"
                >
                  {task.name}
                </Text>
                {showWaxSeal && <WaxSeal stamping={justCompleted} />}

                <div style={{ marginTop: 8 }}>
                  <Space size="medium" wrap>
                    <Tag
                      icon={<IconClockCircle />}
                      color="arcoblue"
                      size="small"
                    >
                      Est: {formatDuration(task.duration)}
                    </Tag>

                    {loggedTime > 0 && (
                      <Tag
                        icon={<IconCheckCircleFill />}
                        color={loggedTime > task.duration ? 'orange' : 'green'}
                        size="small"
                        style={{ cursor: 'pointer' }}
                        onClick={() => {
                          logger.ui.debug('Work sessions modal opened', { taskId: task.id })
                          setShowSessionsModal(true)
                        }}
                      >
                        Logged: {formatDuration(loggedTime)}
                      </Tag>
                    )}

                    <Tooltip content={`Importance: ${task.importance}, Urgency: ${task.urgency}`}>
                      <Tag
                        icon={<IconExclamationCircle />}
                        color={priorityColor}
                        size="small"
                      >
                        {priorityStatus} ({priorityScore})
                      </Tag>
                    </Tooltip>

                    <Tooltip content="Cognitive Complexity (1=Low, 5=High)">
                      <Tag
                        icon={<IconMindMapping />}
                        color={(task.cognitiveComplexity || 3) >= 4 ? 'red' :
                          (task.cognitiveComplexity || 3) >= 3 ? 'orange' :
                            'green'}
                        size="small"
                      >
                        Complexity: {task.cognitiveComplexity || 3}/5
                      </Tag>
                    </Tooltip>

                    {(() => {
                      const userType = userTypes.find(t => t.id === task.type)
                      if (userType) {
                        return (
                          <Tag size="small" color={userType.color || 'gray'}>
                            {userType.emoji && `${userType.emoji} `}{userType.name}
                          </Tag>
                        )
                      }
                      return task.type ? <Tag size="small" color="gray">{task.type}</Tag> : null
                    })()}

                    {task.asyncWaitTime > 0 && (
                      <Tag
                        icon={<IconCalendar />}
                        color="orange"
                        size="small"
                      >
                        Wait: {formatDuration(task.asyncWaitTime)}
                      </Tag>
                    )}

                    {task.deadline && (
                      <Tooltip content={`Due: ${dayjs(task.deadline).format('MMM D, YYYY h:mm A')}`}>
                        <Tag
                          icon={<IconCalendar />}
                          color={dayjs(task.deadline).isBefore(dayjs()) ? 'red' :
                            dayjs(task.deadline).isBefore(dayjs().add(1, 'day')) ? 'orange' : 'blue'}
                          size="small"
                        >
                          Due {dayjs(task.deadline).fromNow()}
                        </Tag>
                      </Tooltip>
                    )}
                  </Space>
                </div>

                {task.notes && (
                  <Text
                    type="secondary"
                    style={{
                      display: 'block',
                      marginTop: 8,
                      fontSize: 14,
                    }}
                  >
                    {task.notes}
                  </Text>
                )}
              </>
            )}
          </div>
        </Space>

        <Space>
          {!task.completed && (
            <>
              <Tooltip content="Start work on this task">
                <Button
                  type="text"
                  size="small"
                  icon={<IconPlayArrow />}
                  onClick={async () => {
                    logger.ui.info('Start work button clicked', {
                      component: 'TaskItem',
                      taskId: task.id,
                      taskName: task.name,
                    })

                    try {
                      await useTaskStore.getState().startWorkOnTask(task.id)
                      logger.ui.info('Started work on task from task list', {
                        taskId: task.id,
                        taskName: task.name,
                      })
                      // TODO(human): Add user-facing success message here
                    } catch {
                      // TODO(human): Add user-facing error message here
                    }
                  }}
                />
              </Tooltip>


              <Tooltip content="Log time">
                <Button
                  type="text"
                  size="small"
                  icon={<IconClockCircle />}
                  onClick={() => {
                    logger.ui.debug('Time logging button clicked', {})
                    logger.ui.info('Time logging modal opened', {})
                    if (task.hasSteps) {
                      setShowProgressModal(true)
                    } else {
                      setShowTimeModal(true)
                    }
                  }}
                />
              </Tooltip>

              <Tooltip content="Edit task">
                <Button
                  type="text"
                  size="small"
                  icon={<IconEdit />}
                  onClick={() => {
                    logger.ui.debug('Edit task button clicked', {})
                    logger.ui.info('Task edit modal opened', {})
                    // taskId: task.id,
                    // taskName: task.name,
                    // hasSteps: task.hasSteps,
                    // })
                    setShowEditModal(true)
                  }}
                />
              </Tooltip>

              {/* Promote to workflow - only show for standalone tasks */}
              {!task.hasSteps && (
                <Tooltip content="Convert to workflow">
                  <Button
                    type="text"
                    size="small"
                    icon={<IconLoop />}
                    onClick={async () => {
                      logger.ui.info('Promote to workflow clicked', {
                        taskId: task.id,
                        taskName: task.name,
                      })
                      try {
                        await promoteTaskToWorkflow(task.id)
                        Message.success('Task promoted to workflow. You can now add steps.')
                        setShowEditModal(true) // Open edit modal to add steps
                      } catch (error) {
                        Message.error(error instanceof Error ? error.message : 'Failed to promote task')
                      }
                    }}
                  />
                </Tooltip>
              )}
            </>
          )}

          {showUnarchive && task.archived && (
            <Tooltip content="Unarchive task">
              <Button
                type="primary"
                size="small"
                icon={<IconUndo />}
                onClick={() => {
                  logger.ui.debug('Unarchive button clicked', {})
                  handleUnarchive()
                }}
              >
                Unarchive
              </Button>
            </Tooltip>
          )}

          <Popconfirm
            title="Delete Task"
            content="Are you sure you want to delete this task?"
            onOk={() => {
              logger.ui.debug('Delete task confirmed', {})
              logger.ui.warn('Task deleted', { taskId: task.id, taskName: task.name })
              deleteTask(task.id).catch(console.error)
            }}
            okText="Delete"
            okButtonProps={{ status: 'danger' }}
          >
            <Tooltip content="Delete task">
              <Button
                type="text"
                size="small"
                status="danger"
                icon={<IconDelete />}
              />
            </Tooltip>
          </Popconfirm>
        </Space>
      </Space>

      {/* Edit Modal - Use appropriate editor based on task type */}
      <Modal
        title={task.hasSteps ? 'Edit Workflow' : 'Edit Task'}
        visible={showEditModal}
        onCancel={() => setShowEditModal(false)}
        footer={null}
        style={{ width: task.hasSteps ? 1000 : 800 }}
      >
        <UnifiedTaskEdit
          task={task.hasSteps ? {
            ...task,
            steps: task.steps || [],
            totalDuration: task.duration,
            overallStatus: task.overallStatus || 'not_started',
            criticalPathDuration: task.criticalPathDuration || task.duration,
            worstCaseDuration: task.worstCaseDuration || task.duration,
          } as SequencedTask : task}
          onClose={() => setShowEditModal(false)}
          startInEditMode={true}
        />
      </Modal>

      {/* Time Logging Modal */}
      <TaskTimeLoggingModal
        task={task}
        visible={showTimeModal}
        onClose={() => setShowTimeModal(false)}
      />

      <WorkSessionsModal
        taskId={task.id}
        taskName={task.name}
        visible={showSessionsModal}
        onClose={() => setShowSessionsModal(false)}
        onSessionsUpdated={() => {
          // Refresh logged time
          getDatabase().getTaskTotalLoggedTime(task.id).then(time => {
            setLoggedTime(time)
          })
        }}
      />

      {/* Workflow Progress Modal - for time logging on workflows */}
      {task.hasSteps && (
        <Modal
          title="Track Workflow Progress"
          visible={showProgressModal}
          onCancel={() => setShowProgressModal(false)}
          footer={null}
          style={{ width: 1000 }}
        >
          <WorkflowProgressTracker
            workflow={{
              ...task,
              steps: task.steps || [],
              totalDuration: task.duration,
              overallStatus: task.overallStatus || 'not_started',
              criticalPathDuration: task.criticalPathDuration || task.duration,
              worstCaseDuration: task.worstCaseDuration || task.duration,
            } as SequencedTask}
            highlightedStepIds={matchedStepIds}
          />
        </Modal>
      )}
    </div>
  )
}
