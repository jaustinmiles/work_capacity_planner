import { Card, List, Typography, Empty, Space, Tag, Button, Progress, Popconfirm, Select, Radio, Pagination, Switch, Input } from '@arco-design/web-react'
import { IconPlus, IconCheckCircle, IconClockCircle, IconDelete, IconCalendarClock, IconEdit, IconFilter, IconList, IconApps, IconEye, IconEyeInvisible, IconSearch, IconTrophy } from '@arco-design/web-react/icon'
import { useTaskStore } from '../../store/useTaskStore'
import { TaskItem } from './TaskItem'
import { TaskGridView } from './TaskGridView'
import { getDatabase } from '../../services/database'
import { Message } from '../common/Message'
import { useState, useMemo } from 'react'
import { ScheduleGenerator } from '../schedule/ScheduleGenerator'
import { TaskQuickEditModal } from './TaskQuickEditModal'
import { logger } from '@/logger'
import { searchTasks } from '@shared/search-utils'
import { useSortedUserTaskTypes } from '../../store/useUserTaskTypeStore'
import { ThemeColor } from '../../theme/theme-tokens'


const { Title, Text } = Typography

interface TaskListProps {
  onAddTask: () => void
  onOpenTournament?: () => void
}

export function TaskList({ onAddTask, onOpenTournament }: TaskListProps) {
  const { tasks, loadTasks, sequencedTasks } = useTaskStore()
  const userTypes = useSortedUserTaskTypes()
  const [scheduleGeneratorVisible, setScheduleGeneratorVisible] = useState(false)
  const [quickEditVisible, setQuickEditVisible] = useState(false)
  const [taskTypeFilter, setTaskTypeFilter] = useState<string>('all')
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(20) // Show 20 tasks per page
  const [searchQuery, setSearchQuery] = useState('')

  // Initialize showArchived from localStorage
  const [showArchived, setShowArchived] = useState(() => {
    const saved = window.localStorage.getItem('taskList_showArchived')
    return saved === 'true'
  })

  // Handle show archived toggle
  const handleShowArchivedToggle = async (checked: boolean) => {
    setShowArchived(checked)
    window.localStorage.setItem('taskList_showArchived', String(checked))
    await loadTasks(checked)
    setCurrentPage(1) // Reset to first page
  }

  // Apply task type filter (filter by user-defined type ID)
  const typeFilteredTasks = taskTypeFilter === 'all'
    ? tasks
    : tasks.filter(task => task.type === taskTypeFilter)

  // Apply search filter and compute matched step IDs
  const { filteredTasks, matchedStepIdsMap } = useMemo(() => {
    if (!searchQuery.trim()) {
      return { filteredTasks: typeFilteredTasks, matchedStepIdsMap: new Map<string, string[]>() }
    }

    const searchResults = searchTasks(typeFilteredTasks, searchQuery)
    const matchedTasks = searchResults.map(result => result.task)
    const stepIdsMap = new Map<string, string[]>()

    for (const result of searchResults) {
      if (result.matchedStepIds.length > 0) {
        stepIdsMap.set(result.task.id, result.matchedStepIds)
      }
    }

    return { filteredTasks: matchedTasks, matchedStepIdsMap: stepIdsMap }
  }, [typeFilteredTasks, searchQuery])

  // Separate tasks by status
  const incompleteTasks = filteredTasks.filter(task => !task.completed && !task.archived)
  const completedTasks = filteredTasks.filter(task => task.completed && !task.archived)
  const archivedTasks = filteredTasks.filter(task => task.archived)

  // Sort incomplete tasks by priority BEFORE pagination
  // Correct order: Filter → Sort → Paginate
  const sortedIncompleteTasks = useMemo(() => {
    return [...incompleteTasks].sort((a, b) => {
      const priorityA = a.importance * a.urgency
      const priorityB = b.importance * b.urgency
      return priorityB - priorityA
    })
  }, [incompleteTasks])

  // Apply pagination AFTER sorting
  const startIndex = (currentPage - 1) * pageSize
  const endIndex = startIndex + pageSize
  const paginatedIncompleteTasks = sortedIncompleteTasks.slice(startIndex, endIndex)
  const paginatedCompletedTasks = completedTasks.slice(0, 5) // Always show just 5 completed tasks

  const handleDeleteAllTasks = async () => {
    logger.ui.info('Delete all tasks confirmed', {
      taskCount: tasks.length,
    }, 'task-delete-all')
    try {
      await getDatabase().deleteAllTasks()
      await loadTasks() // Reload tasks to update UI
      Message.success('All tasks deleted successfully')
      logger.ui.info('All tasks deleted', {
        previousCount: tasks.length,
      }, 'task-delete-all-success')
    } catch (error) {
      logger.ui.error('Failed to delete all tasks', {
        error: error instanceof Error ? error.message : String(error),
      }, 'task-delete-all-error')
      Message.error('Failed to delete all tasks')
    }
  }

  const handleScheduleAccepted = async () => {
    // Reload tasks to reflect any changes
    await loadTasks()
  }

  // Calculate progress
  const totalTasks = tasks.length
  const completionRate = totalTasks > 0 ? (completedTasks.length / totalTasks) * 100 : 0

  return (
    <Space direction="vertical" style={{ width: '100%' }} size="large">
      {/* Summary Card */}
      <Card>
        <Space style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space>
            <Title
              heading={6}
              style={{
                margin: 0,
                whiteSpace: 'nowrap', // Prevent character-breaking
                minWidth: 120, // Ensure adequate space
              }}
            >
              Task Overview
            </Title>
            <Tag color="blue">
              <IconClockCircle /> {incompleteTasks.length} Active
            </Tag>
            <Tag color="green">
              <IconCheckCircle /> {completedTasks.length} Completed
            </Tag>
          </Space>
          <Progress
            percent={completionRate}
            style={{ width: 200 }}
            formatText={(percent) => `${Math.round(percent)}% Complete`}
          />
        </Space>
      </Card>

      {/* Filters and View Mode */}
      <Card>
        <Space style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space style={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <IconFilter style={{ fontSize: 16 }} />
            <Text style={{ whiteSpace: 'nowrap', minWidth: 100 }}>Filter by Type:</Text>
            <Select
              value={taskTypeFilter}
              onChange={(value) => {
                setTaskTypeFilter(value)
                setCurrentPage(1) // Reset to first page when changing filter
                logger.ui.info('Task type filter changed', {
                  filterType: value,
                }, 'task-filter-change')
              }}
              style={{ width: 200 }}
              placeholder="Select task type"
            >
              <Select.Option value="all">All Tasks</Select.Option>
              {userTypes.map(userType => (
                <Select.Option key={userType.id} value={userType.id}>
                  {userType.emoji && `${userType.emoji} `}{userType.name}
                </Select.Option>
              ))}
            </Select>
            <Input.Search
              placeholder="Search tasks..."
              value={searchQuery}
              onChange={(value) => {
                setSearchQuery(value)
                setCurrentPage(1) // Reset to first page when searching
                logger.ui.info('Task search query changed', {
                  query: value,
                  resultCount: filteredTasks.length,
                }, 'task-search')
              }}
              allowClear
              style={{ width: 220 }}
              prefix={<IconSearch />}
            />
            {(taskTypeFilter !== 'all' || searchQuery) && (
              <Text type="secondary">
                Showing {filteredTasks.length} of {tasks.length} tasks
              </Text>
            )}
            <Space style={{ alignItems: 'center', marginLeft: 16 }}>
              <Switch
                checked={showArchived}
                onChange={handleShowArchivedToggle}
                checkedIcon={<IconEye />}
                uncheckedIcon={<IconEyeInvisible />}
              />
              <Text>Show Archived</Text>
            </Space>
          </Space>
          <Radio.Group
            type="button"
            value={viewMode}
            onChange={(value) => {
              setViewMode(value)
              logger.ui.info('View mode changed', {
                viewMode: value,
              }, 'view-mode-change')
            }}
          >
            <Radio value="list">
              <IconList /> List
            </Radio>
            <Radio value="grid">
              <IconApps /> Grid
            </Radio>
          </Radio.Group>
        </Space>
      </Card>

      {/* Active Tasks */}
      <Card
        title={
          <Space style={{ width: '100%', justifyContent: 'space-between' }}>
            <Title heading={5} style={{ margin: 0 }}>
              Active Tasks {taskTypeFilter !== 'all' && `(${taskTypeFilter === 'work' ? 'Work Items' : taskTypeFilter})`}
            </Title>
            <Space>
              <Button
                size="small"
                icon={<IconTrophy />}
                onClick={onOpenTournament}
                disabled={!onOpenTournament || incompleteTasks.length < 2}
                title="Task Tournament - compare and rank tasks"
              >
                Tournament
              </Button>
              <Button
                size="small"
                icon={<IconEdit />}
                onClick={() => {
                  logger.ui.info('Quick edit opened', {
                    taskCount: incompleteTasks.length,
                  }, 'quick-edit-open')
                  setQuickEditVisible(true)
                }}
              >
                Quick Edit
              </Button>
              <Button
                type="primary"
                size="small"
                icon={<IconCalendarClock />}
                onClick={() => {
                  logger.ui.info('Generate schedule opened', {
                    incompleteTaskCount: incompleteTasks.length,
                  }, 'schedule-generate')
                  setScheduleGeneratorVisible(true)
                }}
                disabled={incompleteTasks.length === 0}
              >
                Generate Schedule
              </Button>
              <Button
                type="text"
                size="small"
                icon={<IconPlus />}
                onClick={() => {
                  logger.ui.info('Add task clicked', {
                    currentTaskCount: tasks.length,
                  }, 'task-add')
                  onAddTask()
                }}
              >
                Add Task
              </Button>
              {process.env.NODE_ENV === 'development' && tasks.length > 0 && (
                <Popconfirm
                  title="Delete All Tasks?"
                  content="This will permanently delete all tasks. This action cannot be undone."
                  onOk={handleDeleteAllTasks}
                  okText="Delete All"
                  cancelText="Cancel"
                  okButtonProps={{ status: 'danger' }}
                >
                  <Button
                    type="text"
                    size="small"
                    status="danger"
                    icon={<IconDelete />}
                  >
                    Delete All
                  </Button>
                </Popconfirm>
              )}
            </Space>
          </Space>
        }
      >
        {paginatedIncompleteTasks.length === 0 ? (
          <Empty
            description={
              <Space direction="vertical">
                <Text type="secondary">No active tasks</Text>
                <Button
                  type="primary"
                  icon={<IconPlus />}
                  onClick={() => {
                    logger.ui.info('Create first task clicked', {
                      isEmpty: true,
                    }, 'task-create-first')
                    onAddTask()
                  }}
                >
                  Create Your First Task
                </Button>
              </Space>
            }
          />
        ) : viewMode === 'list' ? (
          <List
            dataSource={paginatedIncompleteTasks}
            render={(task) => (
              <List.Item key={task.id}>
                <TaskItem task={task} matchedStepIds={matchedStepIdsMap.get(task.id)} />
              </List.Item>
            )}
          />
        ) : (
          <TaskGridView tasks={paginatedIncompleteTasks} />
        )}
      </Card>

      {/* Pagination - Always show when there are tasks, even if just one page */}
      {incompleteTasks.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: 16 }}>
          <Pagination
            current={currentPage}
            total={incompleteTasks.length}
            pageSize={pageSize}
            onChange={setCurrentPage}
            showTotal
            sizeOptions={[10, 20, 30, 50]}
            onPageSizeChange={(size) => {
              setPageSize(size)
              setCurrentPage(1) // Reset to first page when changing page size
            }}
            showJumper={incompleteTasks.length > pageSize}
            hideOnSinglePage={false}
          />
        </div>
      )}

      {/* Archived Tasks */}
      {showArchived && archivedTasks.length > 0 && (
        <Card
          title={
            <Space style={{ width: '100%', justifyContent: 'space-between' }}>
              <Title heading={5} style={{ margin: 0, color: ThemeColor.AccentGold }}>
                Archived Tasks ({archivedTasks.length})
              </Title>
              <Text type="secondary" style={{ fontSize: 12 }}>
                Click a task to view details or unarchive it
              </Text>
            </Space>
          }
          style={{ background: ThemeColor.WarningLight, borderColor: ThemeColor.AccentGold }}
        >
          <List
            dataSource={archivedTasks}
            render={(task) => (
              <List.Item key={task.id}>
                <TaskItem task={task} showUnarchive={true} matchedStepIds={matchedStepIdsMap.get(task.id)} />
              </List.Item>
            )}
          />
        </Card>
      )}

      {/* Completed Tasks */}
      {completedTasks.length > 0 && (
        <Card
          title={
            <Title heading={5} style={{ margin: 0, color: ThemeColor.TextTertiary }}>
              Completed Tasks
            </Title>
          }
          style={{ opacity: 0.8 }}
        >
          <List
            dataSource={paginatedCompletedTasks}
            render={(task) => (
              <List.Item key={task.id}>
                <TaskItem task={task} matchedStepIds={matchedStepIdsMap.get(task.id)} />
              </List.Item>
            )}
          />
        </Card>
      )}

      {/* Schedule Generator Modal */}
      <ScheduleGenerator
        visible={scheduleGeneratorVisible}
        onClose={() => setScheduleGeneratorVisible(false)}
        tasks={tasks}
        sequencedTasks={sequencedTasks || []}
        onScheduleAccepted={handleScheduleAccepted}
      />

      {/* Quick Edit Modal */}
      <TaskQuickEditModal
        visible={quickEditVisible}
        onClose={() => setQuickEditVisible(false)}
        filter="incomplete"
      />
    </Space>
  )
}
