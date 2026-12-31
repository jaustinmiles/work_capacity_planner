import { useMemo } from 'react'
import { Card, Typography, Tag, Space, Tooltip } from '@arco-design/web-react'
import { SequencedTask } from '@shared/sequencing-types'
import { useTaskStore } from '../../store/useTaskStore'
import { useSortedUserTaskTypes } from '../../store/useUserTaskTypeStore'
import { calculateStepLevels } from '../endeavors/graph/graph-layout-utils'
import { ThemeColor, withAlpha } from '../../theme/theme-tokens'

const { Title, Text } = Typography

interface WorkflowGraphProps {
  task: SequencedTask
}

interface GraphNode {
  id: string
  label: string
  duration: number
  asyncWaitTime: number
  type: string
  x: number
  y: number
  dependencies: string[]
}

export function WorkflowGraph({ task }: WorkflowGraphProps) {
  const { sequencedTasks } = useTaskStore()
  const userTaskTypes = useSortedUserTaskTypes()

  // Helper to get type display info
  const getTypeInfo = (typeId: string) => {
    const userType = userTaskTypes.find(t => t.id === typeId)
    return {
      name: userType?.name || 'Unknown',
      color: userType?.color || ThemeColor.TextTertiary,
      bgColor: userType ? withAlpha(userType.color, 8) : ThemeColor.FillSubtle,
      emoji: userType?.emoji || '',
    }
  }

  // Always use the latest task data from store
  const currentTask = sequencedTasks.find(t => t.id === task.id) || task
  const { nodes, maxX, maxY } = useMemo(() => {
    const nodeMap = new Map<string, GraphNode>()

    // Calculate levels using shared utility
    const levels = calculateStepLevels(currentTask.steps)

    // First pass: create nodes
    currentTask.steps.forEach((step, index) => {
      const nodeId = step.id || `step-${index}`
      const node: GraphNode = {
        id: nodeId,
        label: step.name,
        duration: step.duration,
        asyncWaitTime: step.asyncWaitTime,
        type: step.type,
        x: 0,
        y: 0,
        dependencies: step.dependsOn,
      }
      nodeMap.set(nodeId, node)
    })

    // Group nodes by level
    const levelGroups = new Map<number, GraphNode[]>()
    nodeMap.forEach((node, id) => {
      const level = levels.get(id) || 0
      const group = levelGroups.get(level) || []
      group.push(node)
      levelGroups.set(level, group)
    })

    // Position nodes with better spacing
    const nodeWidth = 200
    const nodeHeight = 80
    const horizontalGap = 120  // Increased from 80 for better horizontal spacing
    const verticalGap = 150    // Increased from 120 for better vertical spacing

    let maxX = 0
    let maxY = 0

    levelGroups.forEach((nodes, level) => {
      nodes.forEach((node, index) => {
        node.x = level * (nodeWidth + horizontalGap) + 20
        node.y = index * (nodeHeight + verticalGap) + 20
        maxX = Math.max(maxX, node.x + nodeWidth)
        maxY = Math.max(maxY, node.y + nodeHeight)
      })
    })

    return { nodes: Array.from(nodeMap.values()), maxX: maxX + 20, maxY: maxY + 20 }
  }, [currentTask])

  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60)
    const mins = minutes % 60
    if (hours > 0) {
      return `${hours}h ${mins > 0 ? `${mins}m` : ''}`
    }
    return `${mins}m`
  }

  const drawConnection = (fromNode: GraphNode, toNode: GraphNode) => {
    const fromX = fromNode.x + 200
    const fromY = fromNode.y + 40
    const toX = toNode.x
    const toY = toNode.y + 40

    // Simple bezier curve
    const controlX1 = fromX + (toX - fromX) / 2
    const controlY1 = fromY
    const controlX2 = fromX + (toX - fromX) / 2
    const controlY2 = toY

    return `M ${fromX} ${fromY} C ${controlX1} ${controlY1}, ${controlX2} ${controlY2}, ${toX} ${toY}`
  }

  return (
    <Card title={<Title heading={5}>Workflow Graph</Title>}>
      <div style={{ width: '100%', overflowX: 'auto', overflowY: 'auto', maxHeight: 600 }}>
        <svg width={maxX} height={maxY} style={{ minWidth: '100%' }}>
          {/* Draw connections */}
          {nodes.flatMap((node: any) =>
            node.dependencies.map((depId: any) => {
              const fromNode = nodes.find((n: any) => n.id === depId)
              if (fromNode) {
                return (
                  <g key={`${depId}-${node.id}`}>
                    <path
                      d={drawConnection(fromNode, node)}
                      fill="none"
                      stroke={ThemeColor.BorderEmphasis}
                      strokeWidth="2"
                      strokeDasharray="5,5"
                    />
                    {/* Arrowhead */}
                    <polygon
                      points={`${node.x - 5},${node.y + 35} ${node.x - 5},${node.y + 45} ${node.x},${node.y + 40}`}
                      fill={ThemeColor.BorderEmphasis}
                    />
                  </g>
                )
              }
              return null
            }).filter(Boolean),
          )}

          {/* Draw nodes */}
          {nodes.map((node: any, index: number) => {
            const truncatedLabel = node.label.length > 18 ? node.label.substring(0, 18) + '...' : node.label
            const durationText = `${formatDuration(node.duration)}${node.asyncWaitTime > 0 ? ` + ${formatDuration(node.asyncWaitTime)} wait` : ''}`

            return (
              <Tooltip
                key={node.id}
                content={
                  <div>
                    <div style={{ fontWeight: 'bold', marginBottom: 4 }}>{node.label}</div>
                    <div>Duration: {formatDuration(node.duration)}</div>
                    {node.asyncWaitTime > 0 && <div>Wait time: {formatDuration(node.asyncWaitTime)}</div>}
                      <div>Type: {getTypeInfo(node.type).emoji} {getTypeInfo(node.type).name}</div>
                  </div>
                }
              >
                <g>
                  {/* Node background */}
                  <rect
                    x={node.x}
                    y={node.y}
                    width="200"
                    height="80"
                    rx="8"
                    fill={getTypeInfo(node.type).bgColor}
                    stroke={getTypeInfo(node.type).color}
                    strokeWidth="2"
                    style={{ cursor: 'pointer' }}
                  />

                  {/* Step number */}
                  <circle
                    cx={node.x + 20}
                    cy={node.y + 20}
                    r="15"
                    fill={getTypeInfo(node.type).color}
                  />
                  <text
                    x={node.x + 20}
                    y={node.y + 25}
                    textAnchor="middle"
                    fill={ThemeColor.TextOnAccent}
                    fontSize="12"
                    fontWeight="bold"
                  >
                    {index + 1}
                  </text>

                  {/* Node label - truncated to fit */}
                  <text
                    x={node.x + 100}
                    y={node.y + 25}
                    textAnchor="middle"
                    fontSize="13"
                    fontWeight="500"
                  >
                    {truncatedLabel}
                  </text>

                  {/* Duration */}
                  <text
                    x={node.x + 100}
                    y={node.y + 50}
                    textAnchor="middle"
                    fontSize="11"
                    fill={ThemeColor.TextTertiary}
                  >
                    {durationText.length > 24 ? durationText.substring(0, 24) + '...' : durationText}
                  </text>
                </g>
              </Tooltip>
            )
          })}

          {/* Type tags - rendered after nodes to appear on top */}
          {nodes.map((node: any) => (
            <g key={`type-${node.id}`}>
              {/* Type tag */}
              <rect
                x={node.x + 150}
                y={node.y + 55}
                width="40"
                height="20"
                rx="10"
                fill={getTypeInfo(node.type).color}
              />
              <text
                x={node.x + 170}
                y={node.y + 68}
                textAnchor="middle"
                fill={ThemeColor.TextOnAccent}
                fontSize="10"
              >
                {getTypeInfo(node.type).name.substring(0, 6)}
              </text>
            </g>
          ))}
        </svg>
      </div>

      <div style={{ marginTop: 16 }}>
        <Space>
          {userTaskTypes.map(taskType => (
            <Tag key={taskType.id} color={taskType.color}>
              {taskType.emoji} {taskType.name}
            </Tag>
          ))}
          <Text type="secondary">Dashed lines show dependencies</Text>
        </Space>
      </div>
    </Card>
  )
}
