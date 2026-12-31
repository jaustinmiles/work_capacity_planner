import { useState, useEffect } from 'react'
import {
  List,
  Button,
  Tag,
  Space,
  Typography,
  Card,
  Radio,
  Checkbox,
  Empty,
  Spin,
  Modal,
  Input,
  Select,
} from '@arco-design/web-react'
import { Notification } from '../common/Notification'
import {
  IconCheck,
  IconRefresh,
  IconBug,
  IconBulb,
  IconPlus,
  IconQuestionCircleFill,
  IconEdit,
} from '@arco-design/web-react/icon'
import {
  loadFeedback as loadFeedbackFromService,
  updateFeedbackItem as updateFeedbackViaService,
  type FeedbackItem,
} from '../../services/feedback-service'
import { ThemeColor } from '../../theme/theme-tokens'

const { Text, Paragraph } = Typography
const { TextArea } = Input

interface FeedbackViewerProps {
  onClose?: () => void
}

export function FeedbackViewer({ onClose: _onClose }: FeedbackViewerProps) {
  const [feedback, setFeedback] = useState<FeedbackItem[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<'all' | 'pending' | 'resolved'>('pending')
  const [typeFilter, setTypeFilter] = useState<string[]>([])
  const [priorityFilter, setPriorityFilter] = useState<string[]>([])
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [editingItem, setEditingItem] = useState<FeedbackItem | null>(null)
  const [editForm, setEditForm] = useState<Partial<FeedbackItem>>({})

  useEffect(() => {
    handleLoadFeedback()
  }, [])

  const handleLoadFeedback = async (): Promise<void> => {
    setLoading(true)
    try {
      const data = await loadFeedbackFromService()
      setFeedback(data)
    } catch (error) {
      Notification.error(`Failed to load feedback: ${String(error)}`)
    } finally {
      setLoading(false)
    }
  }

  const setResolvedState = async (itemIds: string[], resolved: boolean): Promise<FeedbackItem[]> => {
    const targets = feedback.filter(item => itemIds.includes(`${item.timestamp}-${item.sessionId}`))
    const updatedById = new Map<string, FeedbackItem>()
    for (const target of targets) {
      const updated = await updateFeedbackViaService(target.id, { resolved })
      updatedById.set(updated.id, updated)
    }
    return feedback.map(item => updatedById.get(item.id) ?? item)
  }

  const markAsResolved = async (itemIds: string[]): Promise<void> => {
    try {
      setFeedback(await setResolvedState(itemIds, true))
      setSelectedIds(new Set())
      Notification.success(`${itemIds.length} item(s) marked as resolved`)
    } catch (error) {
      Notification.error(`Failed to update feedback: ${String(error)}`)
    }
  }

  const markAsUnresolved = async (itemIds: string[]): Promise<void> => {
    try {
      setFeedback(await setResolvedState(itemIds, false))
      setSelectedIds(new Set())
      Notification.success(`${itemIds.length} item(s) marked as pending`)
    } catch (error) {
      Notification.error(`Failed to update feedback: ${String(error)}`)
    }
  }

  const getIcon = (type: string) => {
    switch (type) {
      case 'bug':
        return <IconBug />
      case 'feature':
        return <IconPlus />
      case 'improvement':
        return <IconBulb />
      default:
        return <IconQuestionCircleFill />
    }
  }

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'critical':
        return 'red'
      case 'high':
        return 'orange'
      case 'medium':
        return 'gold'
      case 'low':
        return 'green'
      default:
        return 'default'
    }
  }

  const filteredFeedback = feedback.filter(item => {
    if (filter === 'pending' && item.resolved) return false
    if (filter === 'resolved' && !item.resolved) return false
    if (typeFilter.length > 0 && !typeFilter.includes(item.type)) return false
    if (priorityFilter.length > 0 && !priorityFilter.includes(item.priority)) return false
    return true
  })

  const handleSelectAll = () => {
    if (selectedIds.size === filteredFeedback.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(filteredFeedback.map(item => `${item.timestamp}-${item.sessionId}`)))
    }
  }

  const handleToggleSelect = (id: string) => {
    const newSelected = new Set(selectedIds)
    if (newSelected.has(id)) {
      newSelected.delete(id)
    } else {
      newSelected.add(id)
    }
    setSelectedIds(newSelected)
  }

  const handleEditItem = (item: FeedbackItem) => {
    setEditingItem(item)
    setEditForm({ ...item })
  }

  const handleSaveEdit = async (): Promise<void> => {
    if (!editingItem) return

    try {
      const updated = await updateFeedbackViaService(editingItem.id, {
        type: editForm.type,
        priority: editForm.priority,
        title: editForm.title,
        description: editForm.description,
        components: editForm.components ?? undefined,
        steps: editForm.steps ?? undefined,
        expected: editForm.expected ?? undefined,
        actual: editForm.actual ?? undefined,
      })

      setFeedback(feedback.map(item => (item.id === updated.id ? updated : item)))
      setEditingItem(null)
      setEditForm({})
      Notification.success('Feedback item updated successfully')
    } catch (error) {
      Notification.error(`Failed to update feedback: ${String(error)}`)
    }
  }

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 60 }}>
        <Spin size={40} />
      </div>
    )
  }

  return (
    <div style={{ padding: 16 }}>
      <Space direction="vertical" style={{ width: '100%' }} size="large">
        <Card>
          <Space style={{ width: '100%', justifyContent: 'space-between', marginBottom: 16 }}>
            <Space>
              <Radio.Group value={filter} onChange={setFilter}>
                <Radio value="all">All ({feedback.length})</Radio>
                <Radio value="pending">Pending ({feedback.filter(f => !f.resolved).length})</Radio>
                <Radio value="resolved">Resolved ({feedback.filter(f => f.resolved).length})</Radio>
              </Radio.Group>
            </Space>
            <Space>
              <Button icon={<IconRefresh />} onClick={handleLoadFeedback}>
                Refresh
              </Button>
              {selectedIds.size > 0 && (
                <>
                  <Button
                    type="primary"
                    icon={<IconCheck />}
                    onClick={() => markAsResolved(Array.from(selectedIds))}
                  >
                    Mark as Resolved ({selectedIds.size})
                  </Button>
                  <Button
                    onClick={() => markAsUnresolved(Array.from(selectedIds))}
                  >
                    Mark as Pending ({selectedIds.size})
                  </Button>
                </>
              )}
            </Space>
          </Space>

          <Space style={{ marginBottom: 16 }} wrap>
            <Text>Type Filter:</Text>
            <Checkbox.Group value={typeFilter} onChange={setTypeFilter}>
              <Checkbox value="bug">Bug</Checkbox>
              <Checkbox value="feature">Feature</Checkbox>
              <Checkbox value="improvement">Improvement</Checkbox>
              <Checkbox value="technical_debt">Tech Debt</Checkbox>
              <Checkbox value="enhancement">Enhancement</Checkbox>
              <Checkbox value="refactoring">Refactoring</Checkbox>
              <Checkbox value="other">Other</Checkbox>
            </Checkbox.Group>
          </Space>

          <Space style={{ marginBottom: 16 }}>
            <Text>Priority Filter:</Text>
            <Checkbox.Group value={priorityFilter} onChange={setPriorityFilter}>
              <Checkbox value="critical">Critical</Checkbox>
              <Checkbox value="high">High</Checkbox>
              <Checkbox value="medium">Medium</Checkbox>
              <Checkbox value="low">Low</Checkbox>
            </Checkbox.Group>
          </Space>

          {filteredFeedback.length > 0 && (
            <div style={{ marginBottom: 8 }}>
              <Checkbox
                checked={selectedIds.size === filteredFeedback.length && filteredFeedback.length > 0}
                indeterminate={selectedIds.size > 0 && selectedIds.size < filteredFeedback.length}
                onChange={handleSelectAll}
              >
                Select All
              </Checkbox>
            </div>
          )}
        </Card>

        {filteredFeedback.length === 0 ? (
          <Empty description="No feedback items found" />
        ) : (
          <List
            dataSource={filteredFeedback}
            render={(item, _index) => {
              const itemId = `${item.timestamp}-${item.sessionId}`
              const isSelected = selectedIds.has(itemId)

              return (
                <List.Item
                  key={itemId}
                  style={{
                    background: isSelected ? ThemeColor.FillMuted : undefined,
                    padding: 12,
                    marginBottom: 8,
                    borderRadius: 4,
                    border: `1px solid ${ThemeColor.Border}`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', width: '100%' }}>
                    <Checkbox
                      checked={isSelected}
                      onChange={() => handleToggleSelect(itemId)}
                      style={{ marginRight: 12, marginTop: 4 }}
                    />
                    <div style={{ flex: 1 }}>
                      <Space style={{ marginBottom: 8 }}>
                        {getIcon(item.type)}
                        <Text style={{ fontWeight: 600 }}>{item.title}</Text>
                        <Tag color={getPriorityColor(item.priority)} size="small">
                          {item.priority}
                        </Tag>
                        <Tag color={item.type === 'bug' ? 'red' : item.type === 'feature' ? 'blue' : 'green'} size="small">
                          {item.type}
                        </Tag>
                        {item.resolved && (
                          <Tag color="green" size="small">
                            <IconCheck /> Resolved
                          </Tag>
                        )}
                        <Button
                          type="text"
                          size="small"
                          icon={<IconEdit />}
                          onClick={() => handleEditItem(item)}
                        >
                          Edit
                        </Button>
                      </Space>

                      <Paragraph style={{ marginBottom: 8 }}>{item.description}</Paragraph>

                      {item.components && item.components.length > 0 && (
                        <div style={{ marginBottom: 8 }}>
                          <Text type="secondary">Components: </Text>
                          {item.components.map(comp => (
                            <Tag key={comp} size="small" style={{ marginRight: 4 }}>
                              {comp}
                            </Tag>
                          ))}
                        </div>
                      )}

                      {item.steps && (
                        <div style={{ marginBottom: 8 }}>
                          <Text type="secondary">Steps to reproduce: </Text>
                          <Text>{item.steps}</Text>
                        </div>
                      )}

                      {item.expected && (
                        <div style={{ marginBottom: 8 }}>
                          <Text type="secondary">Expected: </Text>
                          <Text>{item.expected}</Text>
                        </div>
                      )}

                      {item.actual && (
                        <div style={{ marginBottom: 8 }}>
                          <Text type="secondary">Actual: </Text>
                          <Text>{item.actual}</Text>
                        </div>
                      )}

                      <Text type="secondary" style={{ fontSize: 12 }}>
                        {new Date(item.timestamp).toLocaleString()} • {item.sessionId}
                      </Text>
                    </div>
                  </div>
                </List.Item>
              )
            }}
          />
        )}
      </Space>

      {/* Edit Modal */}
      <Modal
        title="Edit Feedback"
        visible={!!editingItem}
        onOk={handleSaveEdit}
        onCancel={() => {
          setEditingItem(null)
          setEditForm({})
        }}
        style={{ width: 600 }}
      >
        {editingItem && (
          <Space direction="vertical" style={{ width: '100%' }} size="large">
            <div>
              <Text style={{ marginBottom: 8, display: 'block' }}>Title</Text>
              <Input
                value={editForm.title}
                onChange={(value) => setEditForm({ ...editForm, title: value })}
              />
            </div>

            <div>
              <Text style={{ marginBottom: 8, display: 'block' }}>Description</Text>
              <TextArea
                value={editForm.description}
                onChange={(value) => setEditForm({ ...editForm, description: value })}
                rows={4}
              />
            </div>

            <div>
              <Text style={{ marginBottom: 8, display: 'block' }}>Type</Text>
              <Select
                value={editForm.type}
                onChange={(value) => setEditForm({ ...editForm, type: value })}
                style={{ width: '100%' }}
              >
                <Select.Option value="bug">Bug</Select.Option>
                <Select.Option value="feature">Feature</Select.Option>
                <Select.Option value="improvement">Improvement</Select.Option>
                <Select.Option value="technical_debt">Technical Debt</Select.Option>
                <Select.Option value="enhancement">Enhancement</Select.Option>
                <Select.Option value="refactoring">Refactoring</Select.Option>
                <Select.Option value="other">Other</Select.Option>
              </Select>
            </div>

            <div>
              <Text style={{ marginBottom: 8, display: 'block' }}>Priority</Text>
              <Select
                value={editForm.priority}
                onChange={(value) => setEditForm({ ...editForm, priority: value })}
                style={{ width: '100%' }}
              >
                <Select.Option value="critical">Critical</Select.Option>
                <Select.Option value="high">High</Select.Option>
                <Select.Option value="medium">Medium</Select.Option>
                <Select.Option value="low">Low</Select.Option>
              </Select>
            </div>

            {editForm.steps && (
              <div>
                <Text style={{ marginBottom: 8, display: 'block' }}>Steps to Reproduce</Text>
                <TextArea
                  value={editForm.steps}
                  onChange={(value) => setEditForm({ ...editForm, steps: value })}
                  rows={3}
                />
              </div>
            )}

            {editForm.expected && (
              <div>
                <Text style={{ marginBottom: 8, display: 'block' }}>Expected Behavior</Text>
                <TextArea
                  value={editForm.expected}
                  onChange={(value) => setEditForm({ ...editForm, expected: value })}
                  rows={2}
                />
              </div>
            )}

            {editForm.actual && (
              <div>
                <Text style={{ marginBottom: 8, display: 'block' }}>Actual Behavior</Text>
                <TextArea
                  value={editForm.actual}
                  onChange={(value) => setEditForm({ ...editForm, actual: value })}
                  rows={2}
                />
              </div>
            )}

            <div>
              <Checkbox
                checked={editForm.resolved}
                onChange={(checked) => setEditForm({ ...editForm, resolved: checked })}
              >
                Mark as Resolved
              </Checkbox>
            </div>
          </Space>
        )}
      </Modal>
    </div>
  )
}
