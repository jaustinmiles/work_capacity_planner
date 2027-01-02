import { useState, useMemo, useEffect, useCallback, useRef } from 'react'
import { Card, Typography, Space, Tag, Empty, Tooltip, Button, Alert, Dropdown, Menu, Spin } from '@arco-design/web-react'
import { IconZoomIn, IconZoomOut, IconMoon, IconExpand, IconClockCircle, IconCamera, IconSync } from '@arco-design/web-react/icon'
import { Task } from '@shared/types'
import { SequencedTask } from '@shared/sequencing-types'
import { GanttItemType } from '@shared/enums'
import { DailyWorkPattern, BlockTypeConfig } from '@shared/work-blocks-types'
import { isSingleTypeBlock, isComboBlock, isSystemBlock } from '@shared/user-task-types'
import { ScheduleMetricsPanel } from './ScheduleMetricsPanel'
import { SchedulingDebugPanel as DebugInfoComponent } from './SchedulingDebugInfo'
import { SchedulingDebugInfo, BlockUtilizationInfo } from '@shared/unified-scheduler'
import { SchedulingMetrics } from '@shared/scheduler-metrics'
import { DeadlineViolationBadge } from './DeadlineViolationBadge'
import { useTaskStore } from '../../store/useTaskStore'
import { useSchedulerStore } from '../../store/useSchedulerStore'
import { useWorkPatternStore } from '../../store/useWorkPatternStore'
import { useSortedUserTaskTypes } from '../../store/useUserTaskTypeStore'
import { useScheduleSnapshotStore, useHasSnapshotToday } from '../../store/useScheduleSnapshotStore'
import dayjs from 'dayjs'
import { logger } from '@/logger'
import { getCurrentTime, isTimeOverridden } from '@shared/time-provider'
import { parseTimeOnDate, dateToYYYYMMDD, addDays } from '@shared/time-utils'
import { useResponsive } from '../../providers/ResponsiveProvider'
import { useLayoutStore } from '../../store/useLayoutStore'
import { ULTRA_WIDE_DEFAULTS, MOBILE_LAYOUT } from '@shared/constants'
import { ThemeColor, ThemeShadow, withAlpha } from '../../theme/theme-tokens'

const { Text } = Typography

interface GanttChartProps {
  tasks: Task[]
  sequencedTasks: SequencedTask[]
}


interface GanttItemWorkflowMetadata {
  workflowId?: string | undefined
  workflowName?: string | undefined
  stepIndex?: number | undefined
  isWorkflowStep?: boolean | undefined
}

interface GanttItem extends GanttItemWorkflowMetadata {
  id: string
  name: string
  type: GanttItemType
  priority: number
  duration: number
  startTime: Date
  endTime: Date
  color: string
  deadline?: Date | undefined
  originalItem: any // UnifiedScheduleItem | Task | SequencedTask | WorkMeeting | TaskStep
  blockId?: string | undefined
  isBlocked?: boolean | undefined
  isWaitTime?: boolean | undefined
  isFutureWait?: boolean | undefined
}

// Zoom presets (including ultra-wide options)
const ZOOM_PRESETS = [
  { label: 'Week View', value: 30, description: 'See entire week' },
  { label: 'Day View', value: 60, description: 'See full days' },
  { label: 'Half Day', value: 120, description: 'Standard view' },
  { label: 'Detailed', value: 180, description: 'See task details' },
  { label: 'Hourly', value: 240, description: 'Hour by hour' },
  { label: 'Ultra-Wide', value: 200, description: 'For 2560px+ screens' },
  { label: 'Max Detail', value: 280, description: 'For 3440px+ screens' },
]

// Row label width default
const DEFAULT_ROW_LABEL_WIDTH = 180

// Block type display colors
const COMBO_BLOCK_COLOR = ThemeColor.AccentPurple
const SLEEP_BLOCK_COLOR = ThemeColor.BorderEmphasis
const BLOCKED_BLOCK_COLOR = ThemeColor.Danger

/**
 * Extract display name and color from a BlockTypeConfig
 */
function getBlockTypeDisplay(
  typeConfig: BlockTypeConfig,
  userTypes: Array<{ id: string; name: string; color: string }>,
): { name: string; color: string } {
  if (isSingleTypeBlock(typeConfig)) {
    const userType = userTypes.find(t => t.id === typeConfig.typeId)
    return {
      name: userType?.name ?? 'Unknown Type',
      color: userType?.color ?? '#86909c',
    }
  }

  if (isComboBlock(typeConfig)) {
    const typeNames = typeConfig.allocations
      .map(a => userTypes.find(t => t.id === a.typeId)?.name ?? 'Unknown')
      .join(' / ')
    return {
      name: `Combo: ${typeNames}`,
      color: COMBO_BLOCK_COLOR,
    }
  }

  if (isSystemBlock(typeConfig)) {
    const isSleep = typeConfig.systemType === 'sleep'
    return {
      name: isSleep ? 'Sleep' : 'Blocked',
      color: isSleep ? SLEEP_BLOCK_COLOR : BLOCKED_BLOCK_COLOR,
    }
  }

  return { name: 'Unknown', color: ThemeColor.BorderEmphasis }
}

export function GanttChart({ tasks, sequencedTasks }: GanttChartProps) {
  const { updateTask, updateSequencedTask, workSettings, refreshSchedule } = useTaskStore()
  const { workPatterns = [], isLoading: workPatternsLoading } = useWorkPatternStore()
  const userTypes = useSortedUserTaskTypes()
  const { isMobile, isCompact, isUltraWide, isSuperUltraWide } = useResponsive()
  const { ganttRowLabelWidth } = useLayoutStore()

  // Calculate effective row label width based on user preference or breakpoint
  // Handles full range from mobile to super ultra-wide screens
  const effectiveRowLabelWidth = useMemo(() => {
    if (ganttRowLabelWidth !== 'auto') return ganttRowLabelWidth
    // Ultra-wide screens get wider labels
    if (isSuperUltraWide) return ULTRA_WIDE_DEFAULTS.GANTT_ROW_LABEL_WIDTH_SUW
    if (isUltraWide) return ULTRA_WIDE_DEFAULTS.GANTT_ROW_LABEL_WIDTH_UWQHD
    // Mobile and compact screens get narrower labels
    if (isMobile) return MOBILE_LAYOUT.GANTT_ROW_LABEL_WIDTH_MOBILE
    if (isCompact) return MOBILE_LAYOUT.GANTT_ROW_LABEL_WIDTH_TABLET
    return DEFAULT_ROW_LABEL_WIDTH
  }, [ganttRowLabelWidth, isMobile, isCompact, isUltraWide, isSuperUltraWide])

  // Calculate default zoom based on breakpoint
  const defaultZoom = useMemo(() => {
    if (isSuperUltraWide) return ULTRA_WIDE_DEFAULTS.GANTT_ZOOM_SUW
    if (isUltraWide) return ULTRA_WIDE_DEFAULTS.GANTT_ZOOM_UWQHD
    return 120 // Default
  }, [isUltraWide, isSuperUltraWide])
  // Use selectors for optimal re-rendering - only update when these specific values change
  const scheduledItemsFromStore = useSchedulerStore(state => state.scheduledItems)
  const scheduleResult = useSchedulerStore(state => state.scheduleResult)
  // Schedule snapshot store
  const createSnapshot = useScheduleSnapshotStore(state => state.createSnapshot)
  const deleteSnapshot = useScheduleSnapshotStore(state => state.deleteSnapshot)
  const todaySnapshot = useScheduleSnapshotStore(state => state.todaySnapshot)
  const hasSnapshotToday = useHasSnapshotToday()
  const [isCreatingSnapshot, setIsCreatingSnapshot] = useState(false)
  const [isRefreshingSchedule, setIsRefreshingSchedule] = useState(false)
  const [pixelsPerHour, setPixelsPerHour] = useState(120) // pixels per hour for scaling
  const [hoveredItem, setHoveredItem] = useState<string | null>(null)
  const [isPinching, setIsPinching] = useState(false)
  const [draggedItem, setDraggedItem] = useState<GanttItem | null>(null)
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 })
  const [dropTarget, setDropTarget] = useState<{ time: Date, row: number } | null>(null)
  const [currentTime, setCurrentTime] = useState(getCurrentTime())
  const [debugInfo, setDebugInfo] = useState<SchedulingDebugInfo | null>(null)
  const [schedulingMetrics, setSchedulingMetrics] = useState<SchedulingMetrics | null>(null)

  // Update current time every minute for countdown timers
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(getCurrentTime())
    }, 60000) // Update every minute
    return () => clearInterval(interval)
  }, [])

  // Initialize zoom based on ultra-wide breakpoint (only on mount)
  useEffect(() => {
    if (isUltraWide && pixelsPerHour === 120) {
      setPixelsPerHour(defaultZoom)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []) // Only run on mount

  // Time changes are now handled reactively through stores

  // Zoom controls
  const handleZoomIn = useCallback(() => {
    setPixelsPerHour(prev => Math.min(prev + 30, 300))
  }, [])

  const handleZoomOut = useCallback(() => {
    setPixelsPerHour(prev => Math.max(prev - 30, 15))
  }, [])

  const handleZoomReset = useCallback(() => {
    setPixelsPerHour(defaultZoom)
  }, [defaultZoom])

  // Manual scheduler re-run: refetch + recompute; everything reading the scheduler
  // store (this chart, the start-next-task widget, the calendar) updates reactively.
  const handleRefreshSchedule = useCallback(async () => {
    if (isRefreshingSchedule) return
    setIsRefreshingSchedule(true)
    try {
      await refreshSchedule()
      logger.ui.info('Schedule manually re-run from Gantt toolbar', {}, 'gantt-rerun')
    } catch (error) {
      logger.ui.error('Failed to re-run schedule', {
        error: error instanceof Error ? error.message : String(error),
      }, 'gantt-rerun-error')
    } finally {
      setIsRefreshingSchedule(false)
    }
  }, [refreshSchedule, isRefreshingSchedule])

  // Handle freeze schedule snapshot
  const handleFreezeSchedule = useCallback(async () => {
    if (!scheduleResult || isCreatingSnapshot) return

    setIsCreatingSnapshot(true)
    try {
      await createSnapshot(scheduleResult)
      logger.ui.info('Schedule frozen successfully', {}, 'schedule-frozen')
    } catch (error) {
      logger.ui.error('Failed to freeze schedule', {
        error: error instanceof Error ? error.message : String(error),
      }, 'freeze-error')
    } finally {
      setIsCreatingSnapshot(false)
    }
  }, [scheduleResult, createSnapshot, isCreatingSnapshot])

  // Handle unfreeze (delete today's snapshot)
  const handleUnfreezeSchedule = useCallback(async () => {
    if (!todaySnapshot || isCreatingSnapshot) return

    setIsCreatingSnapshot(true)
    try {
      await deleteSnapshot(todaySnapshot.id)
      logger.ui.info('Schedule unfrozen successfully', {}, 'schedule-unfrozen')
    } catch (error) {
      logger.ui.error('Failed to unfreeze schedule', {
        error: error instanceof Error ? error.message : String(error),
      }, 'unfreeze-error')
    } finally {
      setIsCreatingSnapshot(false)
    }
  }, [todaySnapshot, deleteSnapshot, isCreatingSnapshot])

  // Keyboard shortcuts for zoom
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Check if Gantt chart is in view (you might want to add a more specific check)
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return
      }

      if (e.ctrlKey || e.metaKey) {
        if (e.key === '=' || e.key === '+') {
          e.preventDefault()
          handleZoomIn()
        } else if (e.key === '-') {
          e.preventDefault()
          handleZoomOut()
        } else if (e.key === '0') {
          e.preventDefault()
          handleZoomReset()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleZoomIn, handleZoomOut, handleZoomReset])

  // Mouse wheel zoom and pinch-to-zoom support
  const chartContainerRef = useRef<HTMLDivElement>(null)
  const initialPinchDistance = useRef<number>(0)
  const initialZoom = useRef<number>(120)

  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      // On Mac, pinch-to-zoom triggers wheel event with ctrlKey=true
      // Regular Ctrl+scroll also has ctrlKey=true
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault()

        // For pinch gestures, deltaY represents the zoom factor
        // For mouse wheel, it's the scroll amount
        // Pinch gestures typically have smaller deltaY values
        const isPinch = Math.abs(e.deltaY) < 10
        const delta = isPinch
          ? -e.deltaY * 3  // Amplify pinch gesture
          : (e.deltaY > 0 ? -15 : 15)  // Regular scroll

        setPixelsPerHour(prev => Math.max(15, Math.min(300, prev + delta)))
      }
    }

    // Safari-specific gesture events for better pinch support
    const handleGestureStart = (e: any) => {
      e.preventDefault()
      initialPinchDistance.current = e.scale
      initialZoom.current = pixelsPerHour
      setIsPinching(true)
    }

    const handleGestureChange = (e: any) => {
      e.preventDefault()
      const scale = e.scale / initialPinchDistance.current
      const newZoom = Math.round(initialZoom.current * scale)
      setPixelsPerHour(Math.max(15, Math.min(300, newZoom)))
    }

    const handleGestureEnd = (e: any) => {
      e.preventDefault()
      setIsPinching(false)
    }

    // Touch events for pinch-to-zoom on devices without gesture events
    let touches: Touch[] = []
    let lastDistance = 0

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        touches = Array.from(e.touches)
        if (touches[0] && touches[1]) {
          const dx = touches[0].clientX - touches[1].clientX
          const dy = touches[0].clientY - touches[1].clientY
          lastDistance = Math.sqrt(dx * dx + dy * dy)
          setIsPinching(true)
        }
      }
    }

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && touches.length === 2) {
        e.preventDefault()
        const newTouches = Array.from(e.touches)
        if (newTouches[0] && newTouches[1]) {
          const dx = newTouches[0].clientX - newTouches[1].clientX
          const dy = newTouches[0].clientY - newTouches[1].clientY
          const distance = Math.sqrt(dx * dx + dy * dy)

          if (lastDistance > 0) {
            const scale = distance / lastDistance
            const delta = (scale - 1) * 100
            setPixelsPerHour(prev => Math.max(15, Math.min(300, prev + delta)))
          }

          lastDistance = distance
        }
      }
    }

    const handleTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        touches = []
        lastDistance = 0
        setIsPinching(false)
      }
    }

    const container = chartContainerRef.current
    if (!container) return

    // Add wheel event for pinch-to-zoom via trackpad
    container.addEventListener('wheel', handleWheel, { passive: false })

    // Add Safari gesture events
    container.addEventListener('gesturestart', handleGestureStart, { passive: false })
    container.addEventListener('gesturechange', handleGestureChange, { passive: false })
    container.addEventListener('gestureend', handleGestureEnd, { passive: false })

    // Add touch events for other devices
    container.addEventListener('touchstart', handleTouchStart, { passive: false })
    container.addEventListener('touchmove', handleTouchMove, { passive: false })
    container.addEventListener('touchend', handleTouchEnd, { passive: false })

    return () => {
      container.removeEventListener('wheel', handleWheel)
      container.removeEventListener('gesturestart', handleGestureStart)
      container.removeEventListener('gesturechange', handleGestureChange)
      container.removeEventListener('gestureend', handleGestureEnd)
      container.removeEventListener('touchstart', handleTouchStart)
      container.removeEventListener('touchmove', handleTouchMove)
      container.removeEventListener('touchend', handleTouchEnd)
    }
  }, [pixelsPerHour, setIsPinching])

  // Data refreshes are now handled reactively through stores


  // Helper function to convert meetings from workPatterns to ScheduledItem format
  const getMeetingScheduledItems = useCallback((workPatterns: DailyWorkPattern[]): GanttItem[] => {
    const meetingItems: GanttItem[] = []
    const meetingMap = new Map<string, number>()

    workPatterns.forEach(pattern => {
      if (!pattern.meetings || pattern.meetings.length === 0) return

      const date = new Date(pattern.date + 'T00:00:00')

      pattern.meetings.forEach(meeting => {
        const startTime = parseTimeOnDate(date, meeting.startTime)
        const endTime = parseTimeOnDate(date, meeting.endTime)

        // Generate unique meeting IDs per day
        const dateStr = dateToYYYYMMDD(date)
        const baseId = `${meeting.id}-${dateStr}`
        const count = meetingMap.get(baseId) || 0
        meetingMap.set(baseId, count + 1)
        const uniqueMeetingId = count > 0 ? `${baseId}-${count}` : baseId

        // Check if this meeting crosses midnight (end time is earlier than start time)
        const crossesMidnight = endTime <= startTime
        const isSleepBlock = meeting.type === 'blocked' && meeting.name === 'Sleep'

        // Handle meetings that cross midnight (like sleep blocks)
        if (crossesMidnight) {
          if (isSleepBlock) {
            // Split sleep blocks across midnight
            const midnight = addDays(date, 1)
            midnight.setHours(0, 0, 0, 0)

            // Night portion (from start time to midnight)
            meetingItems.push({
              id: `${uniqueMeetingId}-night`,
              name: meeting.name,
              type: GanttItemType.BlockedTime,
              priority: 0,
              duration: (midnight.getTime() - startTime.getTime()) / 60000,
              startTime,
              endTime: midnight,
              color: ThemeColor.Danger,
              isBlocked: true,
              originalItem: meeting,
            })

            // Morning portion (from midnight to end time next day)
            const nextDayStart = addDays(date, 1)
            nextDayStart.setHours(0, 0, 0, 0)

            const nextDayEnd = parseTimeOnDate(addDays(date, 1), meeting.endTime)

            meetingItems.push({
              id: `${uniqueMeetingId}-morning`,
              name: meeting.name,
              type: GanttItemType.BlockedTime,
              priority: 0,
              duration: (nextDayEnd.getTime() - nextDayStart.getTime()) / 60000,
              startTime: nextDayStart,
              endTime: nextDayEnd,
              color: ThemeColor.Danger,
              isBlocked: true,
              originalItem: meeting,
            })
          } else {
            // For other meetings crossing midnight, adjust end time to next day
            endTime.setDate(endTime.getDate() + 1)

            // Add the meeting with corrected end time
            meetingItems.push({
              id: uniqueMeetingId,
              name: meeting.name,
              type: meeting.type === 'meeting' ? GanttItemType.Meeting : GanttItemType.BlockedTime,
              priority: 0,
              duration: (endTime.getTime() - startTime.getTime()) / 60000,
              startTime,
              endTime,
              color: meeting.type === 'meeting' ? ThemeColor.Primary :
                meeting.type === 'break' ? ThemeColor.Success :
                  meeting.type === 'personal' ? ThemeColor.Warning : ThemeColor.Danger,
              isBlocked: true,
              originalItem: meeting,
            })
          }
        } else {
          // Add regular meeting (doesn't cross midnight)
          meetingItems.push({
            id: uniqueMeetingId,
            name: meeting.name,
            type: meeting.type === 'meeting' ? GanttItemType.Meeting : GanttItemType.BlockedTime,
            priority: 0,
            duration: (endTime.getTime() - startTime.getTime()) / 60000,
            startTime,
            endTime,
            color: meeting.type === 'meeting' ? ThemeColor.Primary :
              meeting.type === 'break' ? ThemeColor.Success :
                meeting.type === 'personal' ? ThemeColor.Warning : ThemeColor.Danger,
            isBlocked: true,
            originalItem: meeting,
          })
        }
      })
    })

    return meetingItems
  }, [])

  // Use the scheduler to get properly ordered items
  // Get scheduled items from the reactive scheduler store
  const scheduledItems = useMemo(() => {
    // Convert scheduler store items to GanttChart format
    const ganttItemsFromStore: GanttItem[] = scheduledItemsFromStore.map(item => ({
      id: item.id,
      name: item.name,
      // Map UnifiedScheduleItemType to GanttItemType
      type: item.type === 'workflow-step' ? GanttItemType.WorkflowStep :
            item.type === 'meeting' ? GanttItemType.Meeting :
            item.type === 'blocked-time' ? GanttItemType.BlockedTime :
            item.type === 'async-wait' ? GanttItemType.AsyncWait :
            GanttItemType.Task,
      priority: item.priority,
      duration: item.duration,
      startTime: item.startTime ? new Date(item.startTime) : getCurrentTime(),
      endTime: item.endTime ? new Date(item.endTime) : getCurrentTime(),
      color: item.color || ThemeColor.BorderEmphasis,
      deadline: item.deadline ? new Date(item.deadline) : undefined,
      originalItem: item.originalItem || item,
      // Workflow metadata
      workflowId: item.workflowId,
      workflowName: item.workflowName,
      stepIndex: item.stepIndex,
      isWorkflowStep: item.type === 'workflow-step',
      // Other properties
      blockId: item.blockId,
      isBlocked: item.isBlocked,
      isWaitTime: item.isWaitTime,
    }))

    // Add meetings from work patterns
    const meetingItems = getMeetingScheduledItems(workPatterns)

    // Combine all items
    return [...meetingItems, ...ganttItemsFromStore]
  }, [scheduledItemsFromStore, workPatterns])

  // Process debug info from scheduler
  useEffect(() => {
    if (scheduleResult?.debugInfo) {
      setDebugInfo(scheduleResult.debugInfo)
    }
    if (scheduleResult?.metrics) {
      setSchedulingMetrics(scheduleResult.metrics)
    }
  }, [scheduleResult])


  // Calculate chart dimensions
  const now = getCurrentTime()

  // Start at beginning of current day (or first scheduled item if earlier)
  const todayStart = new Date(now)
  todayStart.setHours(0, 0, 0, 0)

  const chartStartTime = scheduledItems.length > 0 && scheduledItems[0]
    ? new Date(Math.min(scheduledItems[0].startTime.getTime(), todayStart.getTime()))
    : todayStart

  // Calculate end time based on work patterns AND scheduled items
  // Always show at least 7 days ahead or to the last work pattern
  const sevenDaysFromNow = addDays(now, 7)

  // Find the last work pattern date
  const lastPatternDate = workPatterns.length > 0 && workPatterns[workPatterns.length - 1]
    ? new Date(workPatterns[workPatterns.length - 1]!.date + 'T23:59:59')
    : sevenDaysFromNow

  // Use the latest of: last scheduled item, 7 days from now, or last work pattern
  const minimumEndTime = new Date(Math.max(sevenDaysFromNow.getTime(), lastPatternDate.getTime()))

  const chartEndTime = scheduledItems.length > 0
    ? new Date(Math.max(...scheduledItems.map((item: GanttItem) => item.endTime.getTime()), minimumEndTime.getTime()))
    : minimumEndTime

  const totalDuration = chartEndTime.getTime() - chartStartTime.getTime()
  const totalHours = totalDuration / (1000 * 60 * 60)

  // Calculate chart width based on pixelsPerHour
  const chartWidthPx = totalHours * pixelsPerHour
  const minBlockWidth = 60 // Minimum width for a block in pixels

  // Calculate time markers
  const timeMarkers = useMemo(() => {
    const markers: Date[] = []
    const markerTime = new Date(chartStartTime)
    markerTime.setMinutes(0, 0, 0)

    while (markerTime <= chartEndTime) {
      markers.push(new Date(markerTime))
      markerTime.setHours(markerTime.getHours() + 1)
    }
    return markers
  }, [chartStartTime, chartEndTime])

  // Calculate day boundaries for visual separation
  const dayBoundaries = useMemo(() => {
    const boundaries: Date[] = []
    let dayTime = new Date(chartStartTime)
    dayTime.setHours(0, 0, 0, 0)

    while (dayTime <= chartEndTime) {
      boundaries.push(new Date(dayTime))
      dayTime = addDays(dayTime, 1)
    }
    return boundaries
  }, [chartStartTime, chartEndTime])

  const getPositionPx = (date: Date) => {
    const offsetHours = (date.getTime() - chartStartTime.getTime()) / (1000 * 60 * 60)
    return offsetHours * pixelsPerHour
  }

  const getDurationPx = (minutes: number) => {
    const hours = minutes / 60
    return Math.max(hours * pixelsPerHour, minBlockWidth)
  }

  // Snap to current time
  const handleSnapToNow = useCallback(() => {
    if (!chartContainerRef.current) return

    const now = getCurrentTime()
    const nowPosition = getPositionPx(now)

    // Position "now" on the left edge of the viewport
    const scrollPosition = nowPosition
    chartContainerRef.current.scrollLeft = Math.max(0, scrollPosition)
  }, [chartStartTime, pixelsPerHour])

  // Store the snap function in a ref to avoid useEffect dependency issues
  // This prevents the chart from snapping back on hover/interaction
  const handleSnapToNowRef = useRef(handleSnapToNow)
  handleSnapToNowRef.current = handleSnapToNow

  // Auto-snap to now ONLY when chart first mounts
  // Using ref pattern to avoid re-triggering on every render
  useEffect(() => {
    // Small delay to ensure DOM is ready
    const timer = setTimeout(() => {
      handleSnapToNowRef.current()
    }, 100)
    return () => clearTimeout(timer)
  }, []) // Empty deps - only run on mount

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  const formatDate = (date: Date) => {
    return date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })
  }

  const getPriorityLabel = (priority: number) => {
    if (priority >= 64) return 'Critical'
    if (priority >= 49) return 'High'
    if (priority >= 36) return 'Medium'
    return 'Low'
  }

  const getPriorityColor = (priority: number) => {
    if (priority >= 64) return ThemeColor.Danger
    if (priority >= 49) return ThemeColor.AccentOrangeRed
    if (priority >= 36) return ThemeColor.AccentGold
    return ThemeColor.Success
  }

  // Row height based on zoom
  const rowHeight = 40

  // Helper function to calculate remaining wait time for a wait block
  const calculateRemainingWaitTime = useCallback((waitItem: any): { remaining: number; total: number } | null => {
    // Extract parent step ID from wait item ID (format: "step-id-wait")
    const parentStepId = waitItem.id.replace('-wait', '')

    // Find the parent step in sequenced tasks
    const parentStep = sequencedTasks.flatMap(t => t.steps).find(s => s.id === parentStepId)

    if (!parentStep || !parentStep.completedAt || parentStep.status !== 'completed') {
      // Not completed yet - show full wait time
      return null
    }

    // Calculate elapsed time since completion
    const elapsedMs = getCurrentTime().getTime() - new Date(parentStep.completedAt).getTime()
    const elapsedMinutes = Math.floor(elapsedMs / 60000)

    // Calculate remaining wait time
    const totalWaitMinutes = parentStep.asyncWaitTime || 0
    const remainingMinutes = Math.max(0, totalWaitMinutes - elapsedMinutes)

    return {
      remaining: remainingMinutes,
      total: totalWaitMinutes,
    }
  }, [sequencedTasks])

  // Calculate row positions for items (group workflow steps together) and meeting time
  const itemRowPositions = useMemo(() => {
    const positions = new Map<string, number>()
    let currentRow = 0
    const workflowRows = new Map<string, number>()
    const workflowProgress = new Map<string, { completed: number, total: number }>()
    let totalMeetingMinutes = 0
    const unscheduledTasks: Array<{ id: string, name: string, type?: string }> = []

    // Separate items by type
    const blockedItems = scheduledItems.filter((item: GanttItem) => item.isBlocked)
    const taskItems = scheduledItems.filter((item: GanttItem) => !item.isBlocked && !item.isWaitTime)
    const waitItems = scheduledItems.filter((item: GanttItem) => item.isWaitTime)

    // First pass: calculate workflow progress and meeting time
    scheduledItems.forEach((item: GanttItem) => {
      if (item.workflowId && item.type === GanttItemType.WorkflowStep && !item.isWaitTime) {
        if (!workflowProgress.has(item.workflowId)) {
          workflowProgress.set(item.workflowId, { completed: 0, total: 0 })
        }
        const progress = workflowProgress.get(item.workflowId)!
        progress.total++
        if (item.originalItem && 'status' in item.originalItem && item.originalItem.status === 'completed') {
          progress.completed++
        }
      }

      // Calculate meeting time
      if (item.isBlocked && item.type === GanttItemType.Meeting && item.startTime && item.endTime) {
        const duration = (item.endTime.getTime() - item.startTime.getTime()) / (1000 * 60)
        totalMeetingMinutes += duration
      }
    })

    // Second pass: assign positions to blocked items first (meetings, breaks, etc.)
    // Put all blocked items on the same row (row 0) since they don't overlap with tasks
    if (blockedItems.length > 0) {
      blockedItems.forEach((item: any) => {
        positions.set(item.id, currentRow)
      })
      currentRow++
    }

    // Third pass: assign positions to tasks and workflows
    taskItems.forEach((item: any) => {
      if (item.workflowId) {
        // This is a workflow step
        if (!workflowRows.has(item.workflowId)) {
          workflowRows.set(item.workflowId, currentRow)
          currentRow++
        }
        positions.set(item.id, workflowRows.get(item.workflowId)!)
      } else {
        // This is a standalone task
        positions.set(item.id, currentRow)
        currentRow++
      }
    })

    // Fourth pass: assign wait times to same row as their parent workflow

    waitItems.forEach((item: any) => {
      // For workflow async waits, use the workflow row
      if (item.workflowId && workflowRows.has(item.workflowId)) {
        positions.set(item.id, workflowRows.get(item.workflowId)!)
      } else {
        // Fallback: try to find parent by removing '-wait' or '-wait-future' suffix
        const parentId = item.id.replace(/-wait(-future)?$/, '')
        const parentPosition = positions.get(parentId)
        if (parentPosition !== undefined) {
          positions.set(item.id, parentPosition)
        } else {
          // If we can't find parent, put it on its own row
          positions.set(item.id, currentRow)
          currentRow++
        }
      }
    })

    // Debug: Log final positions for wait items

    // Fifth pass: add unscheduled tasks to display (they don't have scheduled times but need rows)
    // Check which tasks were not scheduled
    const scheduledTaskIds = new Set(scheduledItems.map((item: GanttItem) => item.id))
    tasks.forEach(task => {
      if (!scheduledTaskIds.has(task.id) && !task.completed) {
        unscheduledTasks.push({ id: task.id, name: task.name, type: task.type })
        positions.set(task.id, currentRow)
        currentRow++
      }
    })

    // Also check unscheduled workflow steps
    sequencedTasks.forEach(workflow => {
      if (workflow.overallStatus !== 'completed') {
        workflow.steps?.forEach(step => {
          if (step.status !== 'completed' && !scheduledTaskIds.has(step.id)) {
            unscheduledTasks.push({
              id: step.id,
              name: `[${workflow.name}] ${step.name}`,
              type: workflow.type,
            })
            if (!workflowRows.has(workflow.id)) {
              workflowRows.set(workflow.id, currentRow)
              currentRow++
            }
            positions.set(step.id, workflowRows.get(workflow.id)!)
          }
        })
      }
    })

    return { positions, totalRows: currentRow, workflowProgress, totalMeetingMinutes, unscheduledTasks }
  }, [scheduledItems])

  // Check for empty state but don't early return - show timeline with empty state message
  const hasScheduledItems = scheduledItems.length > 0

  return (
    <Space direction="vertical" style={{ width: '100%' }} size="large">
      {/* Loading state for work patterns */}
      {workPatternsLoading && (
        <Card>
          <Space direction="vertical" align="center" style={{ width: '100%', padding: '40px 0' }}>
            <Spin size={32} />
            <Text type="secondary">Loading work patterns...</Text>
          </Space>
        </Card>
      )}

      {/* Info about default patterns */}
      {!workPatternsLoading && workPatterns.some(p => p.blocks.some((b: any) => b.id.startsWith('default-'))) && (
        <Alert
          type="info"
          content={
            <Space>
              <Text>
                Days without defined work blocks will have no tasks scheduled.
              </Text>
            </Space>
          }
          closable
        />
      )}

      {/* Time Override Indicator and Refresh */}
      {isTimeOverridden() && (
        <Alert
          type="warning"
          icon={<IconClockCircle />}
          content={
            <Space>
              <Text style={{ fontWeight: 'bold' }}>Time Override Active:</Text>
              <Text>{getCurrentTime().toLocaleString()}</Text>
            </Space>
          }
        />
      )}

      {/* Modern Metrics Panel - Only show when patterns are loaded */}
      {!workPatternsLoading && (
        <ScheduleMetricsPanel
          metrics={schedulingMetrics}
          scheduledCount={scheduledItems.filter((item: GanttItem) => !item.isWaitTime).length}
          unscheduledCount={debugInfo?.unscheduledItems?.length || 0}
          waitingItems={scheduledItems.filter((item: GanttItem) => {
            if (item.type !== GanttItemType.AsyncWait) return false
            // Only show if parent step is actually waiting (has completedAt)
            const parentStepId = item.id.replace('-wait', '')
            const parentStep = sequencedTasks.flatMap(t => t.steps).find(s => s.id === parentStepId)
            return parentStep?.status === 'waiting' && parentStep?.completedAt
          })}
          sequencedTasks={sequencedTasks}
          currentTime={currentTime}
          className="gantt-metrics"
        />
      )}

      {/* Gantt Chart - Only show when patterns are loaded */}
      {!workPatternsLoading && (
        <Card
          title="Scheduled Tasks (Priority Order)"
          style={{ position: 'relative' }}
        >
          {/* Pinch indicator */}
          {isPinching && (
            <div style={{
              position: 'fixed',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              backgroundColor: ThemeColor.TooltipBg,
              color: ThemeColor.TextOnAccent,
              padding: '12px 24px',
              borderRadius: 8,
              zIndex: 1000,
              fontSize: 18,
              fontWeight: 600,
              pointerEvents: 'none',
            }}>
              {Math.round((pixelsPerHour / 120) * 100)}%
            </div>
          )}
          {/* Zoom controls - responsive: toolbar on mobile, floating overlay on desktop */}
          <div style={isMobile || isCompact ? {
            // Mobile/tablet: flow-based toolbar above chart
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '8px 12px',
            marginBottom: 8,
            backgroundColor: ThemeColor.FillSubtle,
            borderRadius: 8,
            borderBottom: `1px solid ${ThemeColor.Border}`,
          } : {
            // Desktop: floating overlay
            position: 'absolute',
            top: 10,
            right: 10,
            zIndex: 100,
            backgroundColor: ThemeColor.BgSurface,
            padding: 8,
            borderRadius: 8,
            boxShadow: ThemeShadow.Raised,
          }}>
            <Space wrap size="small">
              <Button.Group>
                <Tooltip content="Zoom Out (Ctrl/Cmd + -)">
                  <Button
                    size="small"
                    icon={<IconZoomOut />}
                    onClick={handleZoomOut}
                    disabled={pixelsPerHour <= 15}
                  />
                </Tooltip>
                <Tooltip content="Reset Zoom (Ctrl/Cmd + 0)">
                  <Button size="small" onClick={handleZoomReset}>
                    {Math.round((pixelsPerHour / 120) * 100)}%
                  </Button>
                </Tooltip>
                <Tooltip content="Zoom In (Ctrl/Cmd + +)">
                  <Button
                    size="small"
                    icon={<IconZoomIn />}
                    onClick={handleZoomIn}
                    disabled={pixelsPerHour >= 300}
                  />
                </Tooltip>
              </Button.Group>
              <Tooltip content="Jump to current time">
                <Button
                  size="small"
                  icon={<IconClockCircle />}
                  onClick={handleSnapToNow}
                  type="primary"
                />
              </Tooltip>
              {/* Hide preset dropdown on mobile to save space */}
              {!isMobile && (
                <Dropdown
                  droplist={
                    <Menu onClickMenuItem={(key) => setPixelsPerHour(Number(key))}>
                      {ZOOM_PRESETS.map(preset => (
                        <Menu.Item key={String(preset.value)}>
                          <Space>
                            <span>{preset.label}</span>
                            {pixelsPerHour === preset.value && <span>✓</span>}
                          </Space>
                        </Menu.Item>
                      ))}
                    </Menu>
                  }
                  trigger="click"
                >
                  <Button size="small" icon={<IconExpand />} />
                </Dropdown>
              )}
              {!isMobile && <div style={{ width: 1, height: 24, backgroundColor: ThemeColor.Border }} />}
              <Tooltip content="Re-run the scheduling engine (refetches data, re-anchors to now)">
                <Button
                  size="small"
                  icon={<IconSync />}
                  onClick={handleRefreshSchedule}
                  loading={isRefreshingSchedule}
                  disabled={isRefreshingSchedule}
                >
                  {!isMobile && 'Re-run'}
                </Button>
              </Tooltip>
              <Tooltip content={hasSnapshotToday ? 'Click to unfreeze and allow re-freezing' : 'Freeze current schedule for comparison'}>
                <Button
                  size="small"
                  type={hasSnapshotToday ? 'secondary' : 'primary'}
                  icon={<IconCamera />}
                  onClick={hasSnapshotToday ? handleUnfreezeSchedule : handleFreezeSchedule}
                  loading={isCreatingSnapshot}
                  disabled={(!scheduleResult && !hasSnapshotToday) || isCreatingSnapshot}
                >
                  {!isMobile && (hasSnapshotToday ? 'Unfreeze' : 'Freeze')}
                </Button>
              </Tooltip>
            </Space>
          </div>
          <div
            ref={chartContainerRef}
            style={{ overflowX: 'auto', overflowY: 'hidden', position: 'relative' }}
          >
            <div style={{
              position: 'relative',
              minHeight: itemRowPositions.totalRows * rowHeight + 100,
              width: `${chartWidthPx}px`,
              minWidth: '100%',
            }}>
              {/* Time header */}
              <div style={{
                position: 'sticky',
                top: 0,
                background: ThemeColor.BgSurface,
                borderBottom: `2px solid ${ThemeColor.Border}`,
                zIndex: 10,
                height: 60,
              }}>
                {/* Date labels */}
                <div style={{ position: 'relative', height: 30, borderBottom: `1px solid ${ThemeColor.Border}` }}>
                  {dayBoundaries.map((day: any, index: number) => {
                    const nextDay = dayBoundaries[index + 1]
                    const widthPx = nextDay
                      ? getPositionPx(nextDay) - getPositionPx(day)
                      : chartWidthPx - getPositionPx(day)

                    const dateStr = dayjs(day).format('YYYY-MM-DD')
                    const pattern = workPatterns.find(p => p.date === dateStr)
                    const hasCustomPattern = pattern && !pattern.blocks.some((b: any) => b.id.startsWith('default-'))
                    const dayOfWeek = day.getDay()
                    // Check if weekend days have work hours configured
                    const hasWeekendWork = workSettings?.customWorkHours?.[dayOfWeek] !== undefined
                    const isWeekend = (dayOfWeek === 0 || dayOfWeek === 6) && !hasWeekendWork

                    return (
                      <div
                        key={day.getTime()}
                        style={{
                          position: 'absolute',
                          left: `${getPositionPx(day)}px`,
                          width: `${widthPx}px`,
                          padding: '4px 8px',
                          fontWeight: 500,
                          borderRight: `1px solid ${ThemeColor.Border}`,
                          background: isWeekend ? ThemeColor.FillSubtle : hasCustomPattern ? ThemeColor.PrimaryLight : ThemeColor.BgSurface,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <span>{formatDate(day)}</span>
                          {hasCustomPattern && (
                            <Tag size="small" color="blue" style={{ marginLeft: 4 }}>
                              Custom
                            </Tag>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* Time labels */}
                <div style={{
                  position: 'relative',
                  height: 30,
                  background: ThemeColor.FillSubtle,
                  borderTop: `1px solid ${ThemeColor.Border}`,
                  overflow: 'visible',
                }}>
                  <div style={{ position: 'absolute', left: 10, top: 5, fontSize: 10, color: ThemeColor.TextTertiary }}>
                    {timeMarkers.length} time markers, showing every {pixelsPerHour >= 60 ? 1 : 2} hours
                  </div>
                  {timeMarkers
                    .filter(time => {
                      // Show every hour when zoomed in, every 2 hours when zoomed out
                      const hourInterval = pixelsPerHour >= 60 ? 1 : 2
                      return time.getHours() % hourInterval === 0 && time.getMinutes() === 0
                    })
                    .map((time) => {
                      const position = getPositionPx(time)
                      return (
                        <div
                          key={time.getTime()}
                          style={{
                            position: 'absolute',
                            left: `${position}px`,
                            top: '50%',
                            transform: 'translate(-50%, -50%)',
                            fontSize: 11,
                            color: ThemeColor.TextSecondary,
                            fontWeight: 'normal',
                            padding: '2px 6px',
                            whiteSpace: 'nowrap',
                            background: ThemeColor.BgSurface,
                            border: `1px solid ${ThemeColor.Border}`,
                            borderRadius: 2,
                          }}
                        >
                          {formatTime(time)}
                        </div>
                      )
                    })
                  }
                </div>
              </div>

              {/* Chart body */}
              <div
                style={{ position: 'relative', paddingTop: 10 }}
                onDragOver={(e) => {
                  if (!draggedItem) return
                  e.preventDefault()
                  e.dataTransfer.dropEffect = 'move'

                  // Calculate drop position
                  const rect = e.currentTarget.getBoundingClientRect()
                  const relativeX = e.clientX - rect.left - dragOffset.x
                  const relativeY = e.clientY - rect.top - dragOffset.y

                  // Convert X position to time
                  const dropTime = new Date(chartStartTime.getTime() + (relativeX / pixelsPerHour) * 3600000)

                  // Convert Y position to row
                  const dropRow = Math.floor(relativeY / rowHeight)

                  setDropTarget({ time: dropTime, row: dropRow })
                }}
                onDragLeave={(e) => {
                  // Only clear if leaving the entire chart area
                  if (!e.currentTarget.contains(e.relatedTarget as Element)) {
                    setDropTarget(null)
                  }
                }}
                onDrop={async (e) => {
                  e.preventDefault()

                  if (!draggedItem || !dropTarget) return

                  const { Message } = await import('../common/Message')

                  try {
                    // Extract the task/workflow ID from the dragged item
                    const itemId = draggedItem.originalItem?.id || draggedItem.id

                    // Set a hard deadline at the dropped time
                    // Add the item's duration to get the deadline time
                    const deadlineTime = new Date(dropTarget.time)
                    const durationMinutes = draggedItem.duration || 60
                    deadlineTime.setMinutes(deadlineTime.getMinutes() + durationMinutes)

                    // Update the task or workflow with the new deadline
                    if (draggedItem.type === GanttItemType.Task) {
                      await updateTask(itemId, {
                        deadline: deadlineTime,
                      })
                      Message.success(`Task deadline set to ${dayjs(deadlineTime).format('MMM D, h:mm A')}`)
                    } else if (draggedItem.type === GanttItemType.WorkflowStep || draggedItem.workflowId) {
                      // For workflow steps, update the parent workflow
                      const workflowId = draggedItem.workflowId || itemId
                      await updateSequencedTask(workflowId, {
                        deadline: deadlineTime,
                      })
                      Message.success(`Workflow deadline set to ${dayjs(deadlineTime).format('MMM D, h:mm A')}`)
                    }

                    // Schedule will automatically recompute via reactive store subscription
                    // No need to call initializeData() - updateSequencedTask already updates the store
                    Message.info('Schedule updated to respect the new deadline')
                  } catch (error) {
                    logger.db.error('Failed to set deadline', {
                      error: error instanceof Error ? error.message : String(error),
                      itemId: draggedItem?.id || draggedItem?.workflowId,
                    }, 'deadline-set-error')
                    Message.error('Failed to set deadline')
                  } finally {
                    setDraggedItem(null)
                    setDropTarget(null)
                  }
                }}
              >
                {/* Row labels and backgrounds */}
                <div style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  width: '100%',
                  zIndex: 1,
                }}>
                  {Array.from({ length: itemRowPositions.totalRows }).map((_, rowIndex) => {
                    // Find what's in this row
                    const rowItems = scheduledItems.filter(item =>
                      itemRowPositions.positions.get(item.id) === rowIndex,
                    )
                    const unscheduledInRow = itemRowPositions.unscheduledTasks.find(t =>
                      itemRowPositions.positions.get(t.id) === rowIndex,
                    )
                    const firstItem = rowItems[0]
                    const isWorkflowRow = firstItem?.workflowId
                    const isBlockedRow = rowIndex === 0 && rowItems.some(item => item.isBlocked)
                    const isUnscheduledRow = !firstItem && unscheduledInRow
                    const rowLabel = isBlockedRow
                      ? 'Meetings & Blocked Time'
                      : isWorkflowRow
                        ? firstItem.workflowName
                        : isUnscheduledRow
                          ? `${unscheduledInRow.name} (Unscheduled)`
                          : firstItem?.name.replace(/\[.*\]\s*/, '')

                    return (
                      <div
                        key={rowIndex}
                        style={{
                          position: 'absolute',
                          top: rowIndex * rowHeight,
                          height: rowHeight,
                          width: '100%',
                          background: rowIndex % 2 === 0 ? 'transparent' : ThemeColor.FillSubtle,
                          borderBottom: isWorkflowRow ? `2px solid ${ThemeColor.Border}` : `1px solid ${ThemeColor.BorderSubtle}`,
                        }}
                      >
                        {rowLabel && (
                          <div
                            style={{
                              position: 'sticky',
                              left: 0,
                              background: isBlockedRow ? ThemeColor.DangerLight : isWorkflowRow ? ThemeColor.PrimaryLight : ThemeColor.FillMuted,
                              padding: '8px 12px',
                              fontSize: 12,
                              fontWeight: isBlockedRow || isWorkflowRow ? 600 : 400,
                              color: isBlockedRow ? ThemeColor.Danger : isWorkflowRow ? ThemeColor.AccentPurple : ThemeColor.TextSecondary,
                              borderRight: `2px solid ${ThemeColor.BorderStrong}`,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              width: effectiveRowLabelWidth,
                              minWidth: effectiveRowLabelWidth,
                              height: '100%',
                              display: 'flex',
                              alignItems: 'center',
                              zIndex: 20,
                              boxShadow: ThemeShadow.Edge,
                            }}
                          >
                            {isBlockedRow && (
                              <>
                                <span style={{ marginRight: 6 }}>📅</span>
                                <span style={{ flex: 1 }}>{rowLabel}</span>
                                <span style={{
                                  marginLeft: 8,
                                  fontSize: 11,
                                  color: ThemeColor.TextTertiary,
                                  backgroundColor: ThemeColor.OverlayHover,
                                  padding: '2px 6px',
                                  borderRadius: 10,
                                }}>
                                  {rowItems.length} items
                                </span>
                              </>
                            )}
                            {!isBlockedRow && isWorkflowRow && (
                              <>
                                <span style={{ marginRight: 6 }}>🔄</span>
                                <span style={{ flex: 1 }}>{rowLabel}</span>
                                {firstItem.workflowId && itemRowPositions.workflowProgress.has(firstItem.workflowId) && (
                                  <span style={{
                                    marginLeft: 8,
                                    fontSize: 11,
                                    color: ThemeColor.TextTertiary,
                                    backgroundColor: ThemeColor.OverlayHover,
                                    padding: '2px 6px',
                                    borderRadius: 10,
                                  }}>
                                    {itemRowPositions.workflowProgress.get(firstItem.workflowId!)!.completed}/
                                    {itemRowPositions.workflowProgress.get(firstItem.workflowId!)!.total}
                                  </span>
                                )}
                              </>
                            )}
                            {!isBlockedRow && !isWorkflowRow && rowLabel}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
                {/* Drop target indicator */}
                {dropTarget && draggedItem && (
                  <div
                    style={{
                      position: 'absolute',
                      left: `${getPositionPx(dropTarget.time)}px`,
                      top: dropTarget.row * rowHeight + 5,
                      width: `${getDurationPx(draggedItem.duration)}px`,
                      height: rowHeight - 10,
                      background: withAlpha(ThemeColor.Primary, 20),
                      border: `2px dashed ${ThemeColor.Primary}`,
                      borderRadius: 4,
                      pointerEvents: 'none',
                      zIndex: 100,
                    }}
                  >
                    <div
                      style={{
                        padding: '4px 8px',
                        fontSize: 11,
                        color: ThemeColor.Primary,
                        fontWeight: 600,
                      }}
                    >
                      Set deadline: {dayjs(dropTarget.time).format('MMM D, h:mm A')}
                    </div>
                  </div>
                )}

                {/* Grid lines */}
                {timeMarkers
                  .filter(time => {
                    const hourInterval = pixelsPerHour >= 60 ? 1 : 2
                    return time.getHours() % hourInterval === 0
                  })
                  .map((time) => (
                    <div
                      key={time.getTime()}
                      style={{
                        position: 'absolute',
                        left: `${getPositionPx(time)}px`,
                        top: 0,
                        bottom: 0,
                        width: 1,
                        background: ThemeColor.BorderSubtle,
                        zIndex: 0,
                      }}
                    />
                  ))
                }

                {/* Day separators */}
                {dayBoundaries.slice(1).map((day) => (
                  <div
                    key={`sep-${day.getTime()}`}
                    style={{
                      position: 'absolute',
                      left: `${getPositionPx(day)}px`,
                      top: 0,
                      bottom: 0,
                      width: 2,
                      background: ThemeColor.Border,
                      zIndex: 1,
                    }}
                  />
                ))}

                {/* Current time indicator */}
                {getCurrentTime() >= chartStartTime && getCurrentTime() <= chartEndTime && (
                  <div
                    style={{
                      position: 'absolute',
                      left: `${getPositionPx(getCurrentTime())}px`,
                      top: 0,
                      bottom: 0,
                      width: 2,
                      background: ThemeColor.Danger,
                      zIndex: 5,
                    }}
                  >
                    <div
                      style={{
                        position: 'absolute',
                        top: -10,
                        left: '50%',
                        transform: 'translateX(-50%)',
                        background: ThemeColor.Danger,
                        color: ThemeColor.TextOnAccent,
                        padding: '2px 8px',
                        borderRadius: 4,
                        fontSize: 12,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      Now
                    </div>
                  </div>
                )}

                {/* Dependency arrows - render before bars so they appear behind */}
                <svg
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: '100%',
                    pointerEvents: 'none',
                    zIndex: 1,
                  }}
                >
                  {scheduledItems.map((item) => {
                    if (!item.originalItem || !('dependsOn' in item.originalItem) || !item.originalItem.dependsOn) {
                      return null
                    }

                    const dependencies = item.originalItem.dependsOn as string[]

                    return dependencies.map((depId) => {
                      // Find the dependent item
                      const dependentItem = scheduledItems.find(si =>
                        si.originalItem && 'id' in si.originalItem && si.originalItem.id === depId,
                      )

                      if (!dependentItem || !itemRowPositions.positions.has(dependentItem.id) || !itemRowPositions.positions.has(item.id)) {
                        return null
                      }

                      const fromX = getPositionPx(dependentItem.endTime)
                      const fromY = (itemRowPositions.positions.get(dependentItem.id) || 0) * rowHeight + rowHeight / 2
                      const toX = getPositionPx(item.startTime)
                      const toY = (itemRowPositions.positions.get(item.id) || 0) * rowHeight + rowHeight / 2

                      // Calculate control points for a nice curve
                      const midX = (fromX + toX) / 2
                      const ctrlX1 = midX
                      const ctrlX2 = midX

                      return (
                        <g key={`${dependentItem.id}-${item.id}`}>
                          {/* Arrow path */}
                          <path
                            d={`M ${fromX} ${fromY} C ${ctrlX1} ${fromY}, ${ctrlX2} ${toY}, ${toX} ${toY}`}
                            stroke={item.color}
                            strokeWidth="2"
                            fill="none"
                            strokeDasharray={item.isWaitTime ? '5,5' : 'none'}
                            opacity={0.6}
                          />
                          {/* Arrow head */}
                          {!item.isWaitTime && (
                            <polygon
                              points={`${toX},${toY} ${toX - 8},${toY - 4} ${toX - 8},${toY + 4}`}
                              fill={item.color}
                              opacity={0.8}
                            />
                          )}
                        </g>
                      )
                    })
                  })}
                </svg>

                {/* Empty state message */}
                {!hasScheduledItems && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '50%',
                      left: '50%',
                      transform: 'translate(-50%, -50%)',
                      textAlign: 'center',
                      zIndex: 10,
                    }}
                  >
                    <Empty
                      description={
                        <Space direction="vertical" align="center">
                          <Text>No scheduled items to display</Text>
                          {workPatterns.length === 0 ? (
                            <>
                              <Text type="secondary">You need to set up your work schedule first</Text>
                              <Text type="secondary" style={{ display: 'block', marginTop: 8 }}>
                                Please configure your work schedule in Settings
                              </Text>
                            </>
                          ) : (
                            <Text type="secondary">Add some tasks or workflows to see them scheduled</Text>
                          )}
                        </Space>
                      }
                    />
                  </div>
                )}

                {/* Gantt bars */}
                {scheduledItems.map((item) => {
                  const leftPx = getPositionPx(item.startTime)
                  const widthPx = getDurationPx(item.duration)
                  const isWaitTime = item.isWaitTime
                  const isBlocked = item.isBlocked
                  const isSleep = item.type === GanttItemType.BlockedTime &&
                    item.originalItem && 'name' in item.originalItem && item.originalItem.name === 'Sleep'
                  const isHovered = hoveredItem === item.id ||
                    (item.workflowId && hoveredItem?.startsWith(item.workflowId))

                  // Check for deadline violation with extensive logging
                  // For workflow steps, inherit deadline from parent workflow ONLY if parent has deadline
                  const parentWorkflow = item.workflowId ? sequencedTasks.find(w => w.id === item.workflowId) : null
                  const effectiveDeadline = item.deadline || (parentWorkflow?.deadline ? parentWorkflow.deadline : null)

                  // Commented out to reduce log spam - this was running for EVERY item on EVERY render
                  // logger.ui.debug('🔍 [DEADLINE] Checking deadline for item', {
                  //   itemId: item.id,
                  //   itemName: item.name,
                  //   hasOwnDeadline: !!item.deadline,
                  //   ownDeadline: item.deadline,
                  //   effectiveDeadline: effectiveDeadline,
                  //   endTime: item.endTime,
                  //   isWorkflow: !!item.workflowId,
                  //   workflowName: item.workflowName,
                  //   inheritedFromWorkflow: !item.deadline && !!effectiveDeadline,
                  // })

                  const isDeadlineViolated = effectiveDeadline &&
                    dayjs(item.endTime).isAfter(dayjs(effectiveDeadline))

                  if (effectiveDeadline) {
                    const deadlineDate = dayjs(effectiveDeadline)
                    const endTimeDate = dayjs(item.endTime)
                    const delayMinutes = endTimeDate.diff(deadlineDate, 'minutes')
                    const isInheritedDeadline = !item.deadline && !!effectiveDeadline

                    logger.ui.debug('Item has deadline', {
                      itemId: item.id,
                      itemName: item.name,
                      deadline: deadlineDate.format('YYYY-MM-DD HH:mm'),
                      endTime: endTimeDate.format('YYYY-MM-DD HH:mm'),
                      isViolated: isDeadlineViolated,
                      delayMinutes: isDeadlineViolated ? delayMinutes : 0,
                      delayHours: isDeadlineViolated ? Math.floor(delayMinutes / 60) : 0,
                      isWorkflow: !!item.workflowId,
                      workflowName: item.workflowName,
                      deadlineSource: isInheritedDeadline ? 'INHERITED_FROM_WORKFLOW' : 'DIRECT_DEADLINE',
                    }, 'deadline-check')

                    if (isDeadlineViolated) {
                      logger.ui.warn('Deadline violation detected', {
                        itemId: item.id,
                        itemName: item.name,
                        deadline: deadlineDate.format('YYYY-MM-DD HH:mm:ss'),
                        actualEnd: endTimeDate.format('YYYY-MM-DD HH:mm:ss'),
                        delayMinutes,
                        delayHours: Math.floor(delayMinutes / 60),
                        delayText: delayMinutes >= 60
                          ? `${Math.floor(delayMinutes / 60)}h ${delayMinutes % 60}m`
                          : `${delayMinutes}m`,
                        isWorkflow: !!item.workflowId,
                        workflowName: item.workflowName,
                        deadlineSource: isInheritedDeadline ? 'INHERITED_FROM_WORKFLOW' : 'DIRECT_DEADLINE',
                        violationType: item.workflowId
                          ? (isInheritedDeadline ? 'WORKFLOW_STEP_DEADLINE' : 'WORKFLOW_DEADLINE')
                          : 'TASK_DEADLINE',
                      }, 'deadline-violation')
                    } else {
                      logger.ui.trace('Deadline on time', {
                        itemId: item.id,
                        itemName: item.name,
                        deadline: deadlineDate.format('YYYY-MM-DD HH:mm'),
                        endTime: endTimeDate.format('YYYY-MM-DD HH:mm'),
                        marginMinutes: deadlineDate.diff(endTimeDate, 'minutes'),
                        deadlineSource: isInheritedDeadline ? 'INHERITED_FROM_WORKFLOW' : 'DIRECT_DEADLINE',
                      }, 'deadline-ok')
                    }
                  }

                  // Calculate proper position for all items including blocked ones
                  const topPosition = (itemRowPositions.positions.get(item.id) || 0) * rowHeight + 5

                  return (
                    <div
                      key={item.id}
                      draggable={!isWaitTime && !isBlocked}
                      style={{
                        position: 'absolute',
                        top: topPosition,
                        height: rowHeight - 10,
                        left: `${leftPx}px`,
                        width: `${widthPx}px`,
                        cursor: (!isWaitTime && !isBlocked) ? 'move' : 'pointer',
                        opacity: draggedItem?.id === item.id ? 0.5 : 1,
                      }}
                      onMouseEnter={() => setHoveredItem(item.id)}
                      onMouseLeave={() => setHoveredItem(null)}
                      onDragStart={(e) => {
                        if (isWaitTime || isBlocked) return

                        // Calculate offset from mouse to item start
                        const rect = e.currentTarget.getBoundingClientRect()
                        setDragOffset({
                          x: e.clientX - rect.left,
                          y: e.clientY - rect.top,
                        })

                        setDraggedItem(item)
                        e.dataTransfer.effectAllowed = 'move'

                        // Store item data for drop handling
                        e.dataTransfer.setData('text/plain', JSON.stringify({
                          id: item.id,
                          duration: item.duration,
                          type: item.type,
                        }))
                      }}
                      onDragEnd={() => {
                        setDraggedItem(null)
                        setDropTarget(null)
                      }}
                    >
                      <Tooltip
                        content={(() => {
                          const lines = [`${item.name}`]

                          if (!item.isWaitTime && !item.isBlocked) {
                            lines.push(`Priority: ${getPriorityLabel(item.priority)} (${item.priority})`)
                            lines.push(`Type: ${item.type === GanttItemType.Task ? 'Task' : 'Workflow Step'}`)
                          }

                          lines.push(`Duration: ${item.duration < 60 ? `${item.duration} minutes` : `${(item.duration / 60).toFixed(1)} hours`}`)
                          lines.push(`Start: ${formatDate(item.startTime)} ${formatTime(item.startTime)}`)
                          lines.push(`End: ${formatDate(item.endTime)} ${formatTime(item.endTime)}`)

                          if (item.workflowName) {
                            lines.push(`Workflow: ${item.workflowName}`)
                          }

                          if (item.deadline) {
                            const deadlineStr = dayjs(item.deadline).format('MMM D, YYYY h:mm A')
                            const isOverdue = dayjs(item.deadline).isBefore(dayjs())
                            const isUrgent = dayjs(item.deadline).isBefore(dayjs().add(1, 'day'))
                            lines.push(`Deadline: ${deadlineStr} ${isOverdue ? '(OVERDUE!)' : isUrgent ? '(DUE SOON!)' : ''}`)
                          }

                          if (item.isWaitTime) {
                            lines.push('Status: Waiting for async operation')
                          }

                          if (item.isBlocked) {
                            lines.push('Status: Blocked time')
                          }

                          return lines.join('\n')
                        })()}
                        position="top"
                        trigger="hover"
                      >
                        <div
                          style={{
                            height: '100%',
                            background: isSleep
                              ? 'linear-gradient(135deg, #1a1a2e 0%, #0f0f1e 100%)'
                              : isBlocked
                                ? `repeating-linear-gradient(45deg, ${item.color}, ${item.color} 10px, ${withAlpha(item.color, 53)} 10px, ${withAlpha(item.color, 53)} 20px)`
                                : isWaitTime
                                  ? `repeating-linear-gradient(45deg, ${withAlpha(item.color, 27)}, ${withAlpha(item.color, 27)} 5px, transparent 5px, transparent 10px)`
                                  : item.color,
                            opacity: isBlocked ? 0.7 : isWaitTime ? 0.5 : (isHovered ? 1 : 0.85),
                            borderRadius: 4,
                            border: isDeadlineViolated ? `3px solid ${ThemeColor.Danger}` : `1px solid ${item.color}`,
                            borderStyle: isBlocked ? 'solid' : isWaitTime ? 'dashed' : 'solid',
                            display: 'flex',
                            alignItems: 'center',
                            padding: '0 8px',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                            position: 'relative',
                            overflow: 'hidden',
                            transform: isHovered ? 'scaleY(1.1)' : 'scaleY(1)',
                            zIndex: isHovered ? 10 : 2,
                            boxShadow: isHovered ? ThemeShadow.Raised : 'none',
                          }}
                        >
                          {/* Deadline Violation Badge */}
                          {effectiveDeadline && !isWaitTime && isDeadlineViolated && (
                            <DeadlineViolationBadge
                              deadline={effectiveDeadline}
                              endTime={item.endTime}
                              isWorkflow={!!item.workflowId}
                              {...(item.workflowName && { workflowName: item.workflowName })}
                            />
                          )}

                          {/* Priority indicator */}
                          {!isWaitTime && (
                            <div
                              style={{
                                position: 'absolute',
                                left: 0,
                                top: 0,
                                bottom: 0,
                                width: 4,
                                background: getPriorityColor(item.priority),
                              }}
                            />
                          )}

                          {/* Deadline indicator */}
                          {item.deadline && !isWaitTime && (
                            <div
                              style={{
                                position: 'absolute',
                                right: 4,
                                top: '50%',
                                transform: 'translateY(-50%)',
                                background: dayjs(item.deadline).isBefore(dayjs()) ? ThemeColor.Danger :
                                  dayjs(item.deadline).isBefore(dayjs().add(1, 'day')) ? ThemeColor.Warning : ThemeColor.Primary,
                                color: ThemeColor.TextOnAccent,
                                padding: '2px 6px',
                                borderRadius: 3,
                                fontSize: 10,
                                fontWeight: 600,
                                whiteSpace: 'nowrap',
                                display: widthPx > 80 ? 'block' : 'none',
                              }}
                            >
                              📅 {dayjs(item.deadline).format('MMM D')}
                            </div>
                          )}

                          {/* Sleep icon for sleep blocks */}
                          {isSleep && widthPx > 20 && (
                            <IconMoon style={{ color: ThemeColor.TextOnAccent, marginRight: 4, fontSize: 16 }} />
                          )}

                          {/* Wait time countdown overlay */}
                          {isWaitTime && (() => {
                            const countdown = calculateRemainingWaitTime(item)
                            if (countdown && countdown.remaining < countdown.total) {
                              return (
                                <div
                                  style={{
                                    position: 'absolute',
                                    top: '50%',
                                    left: '50%',
                                    transform: 'translate(-50%, -50%)',
                                    background: countdown.remaining > 0 ? withAlpha(ThemeColor.BgSurface, 95) : withAlpha(ThemeColor.Success, 95),
                                    color: countdown.remaining > 0 ? ThemeColor.TextPrimary : ThemeColor.TextOnAccent,
                                    padding: '4px 10px',
                                    borderRadius: 4,
                                    fontSize: 11,
                                    fontWeight: 600,
                                    whiteSpace: 'nowrap',
                                    boxShadow: ThemeShadow.Raised,
                                    border: countdown.remaining > 0 ? `1px solid ${ThemeColor.Border}` : `1px solid ${ThemeColor.Success}`,
                                  }}
                                >
                                  {countdown.remaining > 0 ? (
                                    <>⏱️ {Math.floor(countdown.remaining / 60)}h {countdown.remaining % 60}m left</>
                                  ) : (
                                    <>✓ Wait complete!</>
                                  )}
                                </div>
                              )
                            }
                            return null
                          })()}

                          {/* Task name */}
                          {widthPx > 30 && (
                            <Text
                              style={{
                                color: ThemeColor.TextOnAccent,
                                fontSize: pixelsPerHour < 60 ? 11 : 13,
                                fontWeight: isWaitTime ? 400 : 500,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                paddingLeft: isWaitTime ? 0 : 8,
                                display: 'block',
                              }}
                            >
                              {item.stepIndex !== undefined && !isWaitTime && (
                                <span style={{
                                  marginRight: 4,
                                  fontWeight: 'bold',
                                  backgroundColor: withAlpha(ThemeColor.TextOnAccent, 20),
                                  padding: '0 3px',
                                  borderRadius: 3,
                                  fontSize: '0.9em',
                                }}>
                                  {item.stepIndex + 1}
                                </span>
                              )}
                              {item.workflowId ? item.name.replace(/^\[.*?\]\s*/, '') : item.name}
                            </Text>
                          )}
                        </div>
                      </Tooltip>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Legend - responsive wrapping for mobile */}
          <div style={{ marginTop: 20, borderTop: `1px solid ${ThemeColor.Border}`, paddingTop: 16 }}>
            <Space direction="vertical" size="small" style={{ width: '100%' }}>
              <Space wrap size="small">
                <Tag color="red">Critical Priority (64+)</Tag>
                <Tag color="orange">High Priority (49-63)</Tag>
                <Tag color="gold">Medium Priority (36-48)</Tag>
                <Tag color="green">Low Priority (&lt;36)</Tag>
              </Space>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: isMobile ? 8 : 16 }}>
                <Text type="secondary" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{
                    display: 'inline-block',
                    width: 20,
                    height: 2,
                    backgroundColor: ThemeColor.BorderEmphasis,
                    verticalAlign: 'middle',
                  }} />
                  Dependencies
                </Text>
                <Text type="secondary">Dashed = Async waiting</Text>
                <Text type="secondary">Striped = Blocked time</Text>
                <Text type="secondary" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <IconMoon />
                  Sleep blocks
                </Text>
                <Text type="secondary" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{
                    backgroundColor: ThemeColor.FillMuted,
                    padding: '0 4px',
                    borderRadius: 3,
                    color: ThemeColor.TextSecondary,
                  }}>1</span>
                  Step number
                </Text>
              </div>
            </Space>
          </div>
        </Card>
      )}

      {/* Block Utilization Display - Shows today's blocks only, positioned below the timeline */}
      {!workPatternsLoading && debugInfo?.blockUtilization && debugInfo.blockUtilization.length > 0 && (
        <Card title="Block Utilization (Today)" style={{ marginTop: 16 }}>
          {/* Scroll indicator for mobile */}
          {isMobile && (
            <Text type="secondary" style={{ fontSize: 12, marginBottom: 8, display: 'block' }}>
              ← Scroll horizontally to see all columns →
            </Text>
          )}
          {/* Horizontal scroll container for responsive table */}
          <div style={{
            overflowX: 'auto',
            WebkitOverflowScrolling: 'touch',
          }}>
            <table style={{
              width: '100%',
              borderCollapse: 'collapse',
              minWidth: isMobile ? 600 : 'auto',
            }}>
              <thead>
                <tr style={{ borderBottom: `2px solid ${ThemeColor.BorderSubtle}` }}>
                  <th style={{ padding: isMobile ? '4px 6px' : '8px', textAlign: 'left', whiteSpace: 'nowrap' }}>Date</th>
                  <th style={{ padding: isMobile ? '4px 6px' : '8px', textAlign: 'left', whiteSpace: 'nowrap' }}>Block ID</th>
                  <th style={{ padding: isMobile ? '4px 6px' : '8px', textAlign: 'left', whiteSpace: 'nowrap' }}>Time</th>
                  <th style={{ padding: isMobile ? '4px 6px' : '8px', textAlign: 'left', whiteSpace: 'nowrap' }}>Type</th>
                  <th style={{ padding: isMobile ? '4px 6px' : '8px', textAlign: 'left', whiteSpace: 'nowrap' }}>Capacity</th>
                  <th style={{ padding: isMobile ? '4px 6px' : '8px', textAlign: 'left', whiteSpace: 'nowrap' }}>Used</th>
                  <th style={{ padding: isMobile ? '4px 6px' : '8px', textAlign: 'left', whiteSpace: 'nowrap' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {debugInfo.blockUtilization.map((block: BlockUtilizationInfo, index: number) => (
                  <tr key={`${block.blockId}-${index}`} style={{ borderBottom: `1px solid ${ThemeColor.BorderSubtle}` }}>
                    <td style={{ padding: isMobile ? '4px 6px' : '8px', whiteSpace: 'nowrap' }}>{block.date}</td>
                    <td style={{ padding: isMobile ? '4px 6px' : '8px', fontFamily: 'monospace', fontSize: '0.85em', whiteSpace: 'nowrap' }}>
                      {block.blockId}
                    </td>
                    <td style={{ padding: isMobile ? '4px 6px' : '8px', whiteSpace: 'nowrap' }}>
                      {block.startTime} - {block.endTime}
                    </td>
                    <td style={{ padding: isMobile ? '4px 6px' : '8px' }}>
                      {(() => {
                        const display = getBlockTypeDisplay(block.typeConfig, userTypes)
                        return (
                          <Tag color={display.color} size={isMobile ? 'small' : 'default'}>
                            {display.name}
                          </Tag>
                        )
                      })()}
                    </td>
                    <td style={{ padding: isMobile ? '4px 6px' : '8px', whiteSpace: 'nowrap' }}>
                      {block.capacity}min
                    </td>
                    <td style={{ padding: isMobile ? '4px 6px' : '8px', whiteSpace: 'nowrap' }}>
                      {block.used}/{block.capacity} ({Math.round((block.used / block.capacity) * 100)}%)
                    </td>
                    <td style={{ padding: isMobile ? '4px 6px' : '8px' }}>
                      {block.utilization === 0 ? (
                        <Tag color="gray" size={isMobile ? 'small' : 'default'}>{block.reasonNotFilled?.[0] || 'Unused'}</Tag>
                      ) : block.utilization < 1 ? (
                        <Tag color="orange" size={isMobile ? 'small' : 'default'}>Partially Used</Tag>
                      ) : (
                        <Tag color="green" size={isMobile ? 'small' : 'default'}>Fully Used</Tag>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Scheduling Debug Info - Show automatically when there are issues */}
      {debugInfo && (debugInfo.unscheduledItems.length > 0 || debugInfo.warnings.length > 0) && (
        <DebugInfoComponent debugInfo={{
          unscheduledItems: debugInfo.unscheduledItems.map(item => ({
            id: item.id || '',
            name: item.name,
            duration: item.duration,
            type: item.type,
            reason: item.reason,
            priorityBreakdown: item.priorityBreakdown,
          })),
          scheduledItems: debugInfo.scheduledItems.map(item => ({
            id: item.id || '',
            name: item.name,
            type: item.type,
            startTime: item.startTime || '',
            duration: item.duration,
            priority: item.priority,
            priorityBreakdown: item.priorityBreakdown,
          })),
          warnings: debugInfo.warnings,
          blockUtilization: debugInfo.blockUtilization,
          totalScheduled: debugInfo.totalScheduled,
          totalUnscheduled: debugInfo.totalUnscheduled,
          scheduleEfficiency: debugInfo.scheduleEfficiency,
        }} />
      )}
    </Space>
  )
}
