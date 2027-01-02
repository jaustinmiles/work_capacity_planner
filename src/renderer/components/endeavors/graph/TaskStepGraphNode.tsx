/**
 * TaskStepGraphNode - Custom ReactFlow node for workflow steps and simple tasks
 *
 * Displays title, duration, type with emoji/color.
 * Based on the WorkflowNode pattern from InteractiveWorkflowGraph.tsx.
 */

import React from 'react'
import { Tag, Space, Typography } from '@arco-design/web-react'
import { Handle, Position } from 'reactflow'
import type { NodeProps } from 'reactflow'
import type { UserTaskType } from '@shared/user-task-types'
import { getTypeColor } from '@shared/user-task-types'
import { formatMinutes } from '@shared/time-utils'
import { ThemeColor, withAlpha } from '../../../theme/theme-tokens'

const { Text } = Typography

interface TaskStepData {
  label: string
  duration: number
  type: string
  status: string
  stepIndex: number
  taskId: string
  taskName: string
  endeavorId: string
  isSimpleTask?: boolean
  userTypes: UserTaskType[]
  isEditable?: boolean
  isOnCriticalPath?: boolean
  isActiveWork?: boolean
}

export const TaskStepGraphNode = React.memo(({ data }: NodeProps<TaskStepData>) => {
  const userTypes = data.userTypes ?? []
  const userType = userTypes.find(t => t.id === data.type)
  const typeColor = userType?.color || getTypeColor(userTypes, data.type) || ThemeColor.Primary
  const typeName = userType?.name || data.type || 'Task'
  const typeEmoji = userType?.emoji || ''

  const isCompleted = data.status === 'completed' || data.status === 'skipped'
  const isCritical = data.isOnCriticalPath && !isCompleted
  const isActive = data.isActiveWork
  const bgColor = isCompleted ? ThemeColor.FillSubtle : withAlpha(typeColor, 10)
  const borderColor = isCompleted ? ThemeColor.BorderStrong : isActive ? ThemeColor.Success : isCritical ? ThemeColor.Warning : typeColor

  const boxShadow = isActive
    ? `0 0 0 3px ${withAlpha(ThemeColor.Success, 30)}, 0 0 16px ${withAlpha(ThemeColor.Success, 25)}`
    : isCritical
      ? `0 0 10px ${withAlpha(ThemeColor.Warning, 50)}`
      : 'none'

  return (
    <div
      style={{
        background: bgColor,
        border: `2px solid ${borderColor}`,
        opacity: isCompleted ? 0.7 : 1,
        borderRadius: 8,
        padding: '10px 14px',
        minWidth: 180,
        maxWidth: 220,
        boxShadow,
        transition: 'box-shadow 0.3s, border-color 0.3s',
        animation: isActive ? 'pulse-glow 2s ease-in-out infinite' : 'none',
      }}
    >
      <Handle
        type="target"
        position={Position.Left}
        style={{
          background: ThemeColor.BorderEmphasis,
          width: 8,
          height: 8,
          visibility: data.isEditable ? 'visible' : 'hidden',
          pointerEvents: data.isEditable ? 'auto' : 'none',
        }}
      />

      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 4 }}>
        {data.stepIndex >= 0 && (
          <div
            style={{
              background: isCompleted ? ThemeColor.TextTertiary : typeColor,
              color: ThemeColor.TextOnAccent,
              borderRadius: '50%',
              width: 22,
              height: 22,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 'bold',
              fontSize: 11,
              marginRight: 8,
              flexShrink: 0,
            }}
          >
            {data.stepIndex + 1}
          </div>
        )}
        <Text
          ellipsis
          style={{ fontWeight: 600, fontSize: 12, flex: 1, lineHeight: '16px' }}
        >
          {data.label}
        </Text>
      </div>

      <Space size={4} style={{ flexWrap: 'wrap' }}>
        <Text type="secondary" style={{ fontSize: 11 }}>
          {formatMinutes(data.duration)}
        </Text>
        <Tag size="small" color={isCompleted ? 'gray' : typeColor} style={{ fontSize: 10 }}>
          {typeEmoji && `${typeEmoji} `}{typeName}
        </Tag>
      </Space>

      <Handle
        type="source"
        position={Position.Right}
        style={{
          background: ThemeColor.BorderEmphasis,
          width: 8,
          height: 8,
          visibility: data.isEditable ? 'visible' : 'hidden',
          pointerEvents: data.isEditable ? 'auto' : 'none',
        }}
      />
    </div>
  )
})

TaskStepGraphNode.displayName = 'TaskStepGraphNode'
