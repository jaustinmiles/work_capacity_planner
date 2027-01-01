import { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import { Card, Typography, Space, Tag, Button, Badge, Tooltip } from '@arco-design/web-react'
import { IconScan } from '@arco-design/web-react/icon'
// import { TaskType } from '@shared/enums' // Not used in this component
import { Task } from '@shared/types'
// import { getRendererLogger } from '../../../logging/index.renderer'
import { useContainerQuery } from '../../hooks/useContainerQuery'
import { useResponsive } from '../../providers/ResponsiveProvider'
import { ThemeColor, withAlpha } from '../../theme/theme-tokens'

const { Text } = Typography

interface EisenhowerScatterProps {
  tasks: Task[]
  allItemsForScatter: Array<Task & { isStep?: boolean; parentWorkflow?: string; stepName?: string; stepIndex?: number }>
  onSelectTask: (task: Task) => void
  containerSize: { width: number; height: number }
  setContainerSize: (size: { width: number; height: number }) => void
}

// const logger = getRendererLogger().child({ category: 'eisenhower' })

export function EisenhowerScatter({
  tasks: _tasks,
  allItemsForScatter,
  onSelectTask,
  containerSize,
  setContainerSize,
}: EisenhowerScatterProps) {
  const { ref: scatterContainerRef, width: containerWidth, height: containerHeight } = useContainerQuery<HTMLDivElement>()
  const { isCompact, isMobile } = useResponsive()
  const [debugMode, setDebugMode] = useState(false)

  // Diagonal scan state
  const [isScanning, setIsScanning] = useState(false)
  const [scanProgress, setScanProgress] = useState(0)
  const [highlightedTaskId, setHighlightedTaskId] = useState<string | null>(null)
  const [scannedTasks, setScannedTasks] = useState<Task[]>([])
  const scanAnimationRef = useRef<number | undefined>(undefined)
  const scannedTaskIdsRef = useRef<Set<string>>(new Set())

  // Calculate responsive padding
  const PADDING_MOBILE = 20
  const PADDING_COMPACT = 40
  const PADDING_DESKTOP = 50
  const padding = isMobile ? PADDING_MOBILE : isCompact ? PADDING_COMPACT : PADDING_DESKTOP

  // Update container size based on container query results
  useEffect(() => {
    if (containerWidth && containerHeight) {
      const newSize = {
        width: containerWidth,
        height: containerHeight,
      }

      // Only update if significantly different to avoid render loops
      const widthDiff = Math.abs(newSize.width - containerSize.width)
      const heightDiff = Math.abs(newSize.height - containerSize.height)

      if (widthDiff > 10 || heightDiff > 10) {
        setContainerSize(newSize)
      }
    }
  }, [containerWidth, containerHeight, containerSize, padding, setContainerSize])


  // Check if a point has been swept by the diagonal scan
  const hasBeenSweptByScan = useCallback((xPercent: number, yPercent: number, progress?: number) => {
    // Use provided progress or fall back to state
    const actualProgress = progress !== undefined ? progress : scanProgress
    // Clamp scan progress to 0-1 range
    const clampedProgress = Math.min(Math.max(actualProgress, 0), 1)

    if (clampedProgress === 0) {
      return false // Nothing swept yet
    }

    // The scan sweeps from top-right corner to bottom-left
    // At any progress, the swept area is the triangle formed by:
    // - Top-right corner (100, 0)
    // - Current scan line start (100 - progress*100, 0)
    // - Current scan line end (100, progress*100)

    // Convert to normalized coordinates (0-1)
    const x = xPercent / 100
    const y = yPercent / 100

    // For a point to be swept, it must be:
    // 1. To the right of the vertical line at x = 1 - progress
    // 2. Above the diagonal line from (1-progress, 0) to (1, progress)

    // Check if point is to the right of the sweep's left boundary
    if (x < (1 - clampedProgress)) {
      return false // Point is to the left of swept area
    }

    // Check if point is above the diagonal
    // The diagonal line goes from (1-progress, 0) to (1, progress)
    // Parametric form: for a given x, y_line = progress * (x - (1-progress)) / progress
    // Simplified: y_line = x - (1 - progress)
    const yOnDiagonal = x - (1 - clampedProgress)

    // Point is swept if it's above the diagonal (smaller y value since y=0 is top)
    const isSwept = y <= yOnDiagonal

    return isSwept
  }, [scanProgress])

  // Start/stop diagonal scan animation
  const toggleDiagonalScan = useCallback(() => {
    if (scanAnimationRef.current !== undefined) {
      // Already scanning - stop it but KEEP the results visible
      setIsScanning(false)
      setScanProgress(0)
      setHighlightedTaskId(null)
      // Don't clear scannedTasks here - keep them visible!

      window.cancelAnimationFrame(scanAnimationRef.current)
      scanAnimationRef.current = undefined
      return
    }

    // Start scanning
    setIsScanning(true)
    setScanProgress(0)
    setScannedTasks([])

    // Clear the ref's Set for a fresh scan
    scannedTaskIdsRef.current.clear()

    const scanStartTime = Date.now()

    const animate = () => {
      const elapsed = Date.now() - scanStartTime
      const duration = 4000 // 4 seconds total
      const progress = Math.min(elapsed / duration, 2.0) // Allow progress to go beyond 1.0 to 2.0

      setScanProgress(progress)

      // Find tasks within threshold of scan line
      const currentHighlighted: string[] = []

      type ScatterItem = Task & { isStep?: boolean; parentWorkflow?: string; stepName?: string; stepIndex?: number }

      allItemsForScatter.forEach((task: ScatterItem) => {
        const xPercent = task.urgency * 10 // Convert 0-10 to 0-100%
        const yPercent = 100 - (task.importance * 10) // Convert 0-10 to 0-100%, inverted

        const isSwept = hasBeenSweptByScan(xPercent, yPercent, progress)

        if (isSwept && !scannedTaskIdsRef.current.has(task.id)) {
          currentHighlighted.push(task.id)
          scannedTaskIdsRef.current.add(task.id)

          // Update React state immediately when task is detected
          setScannedTasks(prev => {
            // Check if task already exists in the state
            if (prev.some(t => t.id === task.id)) {
              return prev
            }

            // Convert to Task type if needed
            const taskToAdd: Task = {
                id: task.id,
                name: task.name,
                importance: task.importance,
                urgency: task.urgency,
                duration: task.duration,
                completed: task.completed,
                createdAt: task.createdAt,
                updatedAt: task.updatedAt,
                deadline: task.deadline,
                deadlineType: task.deadlineType,
                type: task.type,
                asyncWaitTime: task.asyncWaitTime,
                dependencies: task.dependencies,
                completedAt: task.completedAt,
                cognitiveComplexity: task.cognitiveComplexity,
                isLocked: task.isLocked,
                lockedStartTime: task.lockedStartTime,
                sessionId: task.sessionId,
                actualDuration: task.actualDuration,
                notes: task.notes,
                projectId: task.projectId,
                hasSteps: task.hasSteps,
                currentStepId: task.currentStepId,
                overallStatus: task.overallStatus,
                criticalPathDuration: task.criticalPathDuration,
                worstCaseDuration: task.worstCaseDuration,
                steps: task.steps,
                isAsyncTrigger: task.isAsyncTrigger,
                archived: task.archived,
                inActiveSprint: task.inActiveSprint,
            }

            return [...prev, taskToAdd]
          })

          onSelectTask(task)
        }
      })

      setHighlightedTaskId(currentHighlighted.length > 0 ? (currentHighlighted[0] ?? null) : null)

      if (progress >= 2.0) {
        // Animation complete
        setIsScanning(false)
        setScanProgress(0)
        setHighlightedTaskId(null)
        scanAnimationRef.current = undefined
      } else {
        scanAnimationRef.current = window.requestAnimationFrame(animate)
      }
    }

    scanAnimationRef.current = window.requestAnimationFrame(animate)
  }, [isScanning, allItemsForScatter, onSelectTask, hasBeenSweptByScan, containerSize])

  // Cleanup animation on unmount
  useEffect(() => {
    return () => {
      if (scanAnimationRef.current !== undefined) {
        window.cancelAnimationFrame(scanAnimationRef.current)
      }
    }
  }, [])

  // Task clustering for overlapping positions - use more precision to reduce clustering
  const taskClusters = useMemo(() => {
    const clusters = new Map<string, typeof allItemsForScatter>()

    allItemsForScatter.forEach(task => {
      const xPercent = task.urgency * 10
      const yPercent = 100 - (task.importance * 10)
      // Round to 0.5 increments for less aggressive clustering
      // This allows values like 5.1 and 5.4 to be at different positions
      const roundedX = Math.round(xPercent * 2) / 2
      const roundedY = Math.round(yPercent * 2) / 2
      const posKey = `${roundedX}-${roundedY}`

      if (!clusters.has(posKey)) {
        clusters.set(posKey, [])
      }
      clusters.get(posKey)!.push(task)
    })

    return clusters
  }, [allItemsForScatter])

  return (
    <div>
      {/* Scatter Plot Controls */}
      <Card style={{ marginBottom: 16 }}>
        <Space>
          <Button
            type={isScanning ? 'primary' : 'default'}
            icon={<IconScan />}
            onClick={toggleDiagonalScan}
            loading={isScanning}
            size="small"
          >
            {isScanning ? 'Scan...' : 'Scan'}
          </Button>
        </Space>
      </Card>

      {/* Scatter Plot View */}
      <Card style={{ position: 'relative', overflow: 'hidden', padding: 0 }}>
        <div ref={scatterContainerRef} className="eisenhower-scatter-container" style={{
          width: '100%',
          height: isMobile ? 450 : 650,
          minHeight: isMobile ? 450 : 650,
          maxHeight: 800,
          position: 'relative',
          overflow: 'hidden',
          background: ThemeColor.FillSubtle,
        }}>
          {/* Axis Labels */}
          <Text
            type="secondary"
            style={{
              position: 'absolute',
              bottom: 10,
              left: '50%',
              transform: 'translateX(-50%)',
              fontWeight: 500,
            }}
          >
            Urgency →
          </Text>
          <Text
            type="secondary"
            style={{
              position: 'absolute',
              left: 10,
              top: '50%',
              transform: 'translateY(-50%) rotate(-90deg)',
              fontWeight: 500,
            }}
          >
            Importance →
          </Text>

          {/* Main scatter plot content area */}
          <div style={{
            position: 'absolute',
            top: padding,
            left: padding,
            right: padding,
            bottom: padding,
            border: `2px solid ${ThemeColor.Border}`,
            background: ThemeColor.BgSurface,
          }}>
            {/* Axes and grid lines */}
            <svg
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                width: '100%',
                height: '100%',
                pointerEvents: 'none',
              }}
            >
              {/* Quadrant divider lines (at 50% = value 5 on 0-10 scale) */}
              <line
                x1="50%"
                y1="0%"
                x2="50%"
                y2="100%"
                stroke={ThemeColor.BorderStrong}
                strokeWidth="2"
                strokeDasharray="8,4"
              />
              <line
                x1="0%"
                y1="50%"
                x2="100%"
                y2="50%"
                stroke={ThemeColor.BorderStrong}
                strokeWidth="2"
                strokeDasharray="8,4"
              />

              {/* Center cross at (5,5) - intersection point */}
              <circle
                cx="50%"
                cy="50%"
                r="4"
                fill={ThemeColor.Primary}
                stroke={ThemeColor.BgSurface}
                strokeWidth="2"
              />

              {/* Axis scale markers */}
              {[0, 2.5, 5, 7.5, 10].map((value) => (
                <g key={`x-${value}`}>
                  {/* X-axis labels */}
                  <text
                    x={`${value * 10}%`}
                    y="100%"
                    dy="-5"
                    textAnchor="middle"
                    fontSize="10"
                    fill={ThemeColor.TextSecondary}
                  >
                    {value}
                  </text>
                </g>
              ))}
              {[10, 7.5, 5, 2.5, 0].map((value, index) => (
                <g key={`y-${value}`}>
                  {/* Y-axis labels (inverted because higher importance = higher on screen) */}
                  <text
                    x="0%"
                    y={`${index * 25}%`}
                    dx="5"
                    dy="4"
                    fontSize="10"
                    fill={ThemeColor.TextSecondary}
                  >
                    {value}
                  </text>
                </g>
              ))}
            </svg>
            {/* Task clusters and plotting logic would go here */}
            {/* This would need the full complex rendering logic from the original component */}
            {Array.from(taskClusters.entries()).map(([posKey, clusterTasks]) => {
              const posParts = posKey.split('-').map(Number)
              const x = posParts[0] ?? 0
              const y = posParts[1] ?? 0
              const firstTask = clusterTasks[0]
              if (!firstTask) return null // Satisfy noUncheckedIndexedAccess
              const task = firstTask // Create a narrowed const for use in callbacks
              const isHighlighted = highlightedTaskId === task.id

              return (
                <div
                  key={posKey}
                  style={{
                    position: 'absolute',
                    left: `${x}%`,
                    top: `${y}%`,
                    transform: 'translate(-50%, -50%)',
                    cursor: 'pointer',
                  }}
                  onClick={() => onSelectTask(task as Task)}
                >
                  {clusterTasks.length > 1 ? (
                    <Tooltip
                      content={
                        <div>
                          <div style={{ fontWeight: 'bold', marginBottom: 4 }}>
                            {clusterTasks.length} items at this position:
                          </div>
                          {clusterTasks.map((t, i) => (
                            <div key={t.id} style={{ fontSize: 12 }}>
                              {i + 1}. {t.name} {t.isStep ? '(step)' : ''}
                            </div>
                          ))}
                        </div>
                      }
                    >
                      <Badge count={clusterTasks.length}>
                        <div style={{
                          width: 40,
                          height: 40,
                          borderRadius: '50%',
                          backgroundColor: isHighlighted ? ThemeColor.Danger :
                            clusterTasks.some(t => t.isStep) ? ThemeColor.AccentPurple : ThemeColor.Primary,
                          border: clusterTasks.some(t => t.isStep) ? `2px dashed ${withAlpha(ThemeColor.TextOnAccent, 50)}` : 'none',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: ThemeColor.TextOnAccent,
                          fontSize: 12,
                          fontWeight: 'bold',
                        }}>
                          {task.name.substring(0, 2)}
                        </div>
                      </Badge>
                    </Tooltip>
                  ) : (
                    <Tooltip content={`${task.name}${task.isStep ? ' (workflow step)' : ''}`}>
                      <div style={{
                        width: 30,
                        height: 30,
                        borderRadius: '50%',
                        backgroundColor: isHighlighted ? ThemeColor.Danger :
                          task.isStep ? ThemeColor.AccentPurple : ThemeColor.Primary,
                        border: task.isStep ? `2px dashed ${withAlpha(ThemeColor.TextOnAccent, 50)}` : 'none',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: ThemeColor.TextOnAccent,
                        fontSize: 10,
                        fontWeight: 'bold',
                      }}>
                        {task.name.substring(0, 2)}
                      </div>
                    </Tooltip>
                  )}
                </div>
              )
            })}

            {/* Diagonal Scan Line Animation */}
            {isScanning && (
              <div
                data-testid="diagonal-scan-line"
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  pointerEvents: 'none',
                  zIndex: 1000,
                }}
              >
                <svg
                  style={{
                    width: '100%',
                    height: '100%',
                    position: 'absolute',
                    top: 0,
                    left: 0,
                  }}
                  preserveAspectRatio="none"
                >
                  <defs>
                    <linearGradient id="scan-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" style={{ stopColor: ThemeColor.Danger, stopOpacity: 1 }} />
                      <stop offset="50%" style={{ stopColor: ThemeColor.AccentCyan, stopOpacity: 1 }} />
                      <stop offset="100%" style={{ stopColor: ThemeColor.Primary, stopOpacity: 0.8 }} />
                    </linearGradient>
                  </defs>
                  <line
                    x1={`${100 * (1 - scanProgress)}%`}
                    y1="0%"
                    x2="100%"
                    y2={`${100 * scanProgress}%`}
                    stroke="url(#scan-gradient)"
                    strokeWidth="3"
                    strokeLinecap="round"
                    style={{
                      filter: `drop-shadow(0 0 4px ${withAlpha(ThemeColor.Danger, 60)})`,
                    }}
                  />
                </svg>
              </div>
            )}

            {/* Debug Mode Elements */}
            {debugMode && (
              <div style={{
                position: 'absolute',
                left: '50%',
                top: '50%',
                width: 8,
                height: 8,
                background: 'lime',
                border: '2px solid green',
                borderRadius: '50%',
                transform: 'translate(-50%, -50%)',
              }} />
            )}

            {/* Debug Mode Toggle Button */}
            <Button
              size="small"
              type="text"
              onClick={() => setDebugMode(!debugMode)}
              style={{
                position: 'absolute',
                bottom: 10,
                right: 10,
                zIndex: 1001,
                background: debugMode ? ThemeColor.AccentMagenta : ThemeColor.BgSurface,
                color: debugMode ? ThemeColor.TextOnAccent : ThemeColor.TextPrimary,
              }}
            >
              {debugMode ? '🔍 Debug ON' : '🔍 Debug OFF'}
            </Button>
          </div>
        </div>
      </Card>

      {/* Scanned Tasks List */}
      {scannedTasks.length > 0 && (
        <Card
          title={
            <Space>
              <IconScan style={{ fontSize: 18 }} />
              <Text style={{ fontWeight: 500 }}>
                Scanned Tasks ({scannedTasks.length})
              </Text>
            </Space>
          }
          style={{ marginTop: 16 }}
        >
          <div style={{ maxHeight: 300, overflowY: 'auto' }}>
            <Space direction="vertical" style={{ width: '100%' }}>
              {scannedTasks.map((task, index) => (
                <div key={task.id} style={{
                  padding: '8px 12px',
                  background: ThemeColor.FillSubtle,
                  borderRadius: 4,
                  cursor: 'pointer',
                }}
                onClick={() => onSelectTask(task)}>
                  <Space>
                    <Tag size="small" color="blue">#{index + 1}</Tag>
                    <Text style={{ fontWeight: 500 }}>{task.name}</Text>
                    <Tag size="small" color="purple">I:{task.importance}</Tag>
                    <Tag size="small" color="orange">U:{task.urgency}</Tag>
                    <Tag size="small">
                      {task.importance >= 7 && task.urgency >= 7 ? 'Do First' :
                       task.importance >= 7 ? 'Schedule' :
                       task.urgency >= 7 ? 'Delegate' : 'Eliminate'}
                    </Tag>
                  </Space>
                </div>
              ))}
            </Space>
          </div>
        </Card>
      )}
    </div>
  )
}
