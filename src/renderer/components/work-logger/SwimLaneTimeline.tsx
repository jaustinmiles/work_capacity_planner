import React, { useState, useEffect, useRef } from 'react'
import { Typography, Tooltip, Button, Switch, Input, Select, Space } from '@arco-design/web-react'
import { IconDown, IconRight, IconZoomIn, IconZoomOut, IconPlus, IconCheck, IconClose } from '@arco-design/web-react/icon'
import { Task } from '@shared/types'
import { SequencedTask } from '@shared/sequencing-types'
import {
  WorkSessionData,
  minutesToTime,
  checkOverlap,
  getTypeColor,
} from './SessionState'
import { useSortedUserTaskTypes } from '../../store/useUserTaskTypeStore'
import { useContainerQuery } from '../../hooks/useContainerQuery'
import { useResponsive } from '../../providers/ResponsiveProvider'
import {
  resolveDragCreateRange,
  swimLanePixelsToMinutes,
  isDragReleased,
} from '../../utils/work-logger-drag'
import { getCurrentTime } from '@shared/time-provider'
import { MeetingType } from '@shared/enums'
import { MOBILE_LAYOUT } from '@shared/constants'
import { ThemeColor, withAlpha } from '../../theme/theme-tokens'

const { Text } = Typography

interface SwimLaneTimelineProps {
  sessions: WorkSessionData[]
  tasks: (Task | SequencedTask)[]
  meetings?: Array<{
    id: string
    name: string
    startTime: string
    endTime: string
    type: MeetingType
  }>
  onSessionUpdate: (id: string, startMinutes: number, endMinutes: number) => void
  onSessionCreate: (taskId: string, startMinutes: number, endMinutes: number, stepId?: string) => void
  onSessionDelete: (id: string) => void
  selectedSessionId?: string
  onSessionSelect: (id: string | null) => void
  expandedWorkflows?: Set<string>
  onExpandedWorkflowsChange?: (expanded: Set<string>) => void
  bedtimeHour?: number
  wakeTimeHour?: number
  maxHeight?: number | string
  dayCount?: number // Dynamic day count for ultra-wide screens (default: 3)
  onQuickCreateTask?: (data: QuickCreateTaskData) => Promise<void>
}

/** Minimal data for quick task creation from swim lanes */
export interface QuickCreateTaskData {
  name: string
  type: string // UserTaskType.id
  duration: number // minutes
  importance: number // 1-10
  urgency: number // 1-10
}

// Note: Time label width is now responsive - see responsiveTimeLabelWidth in component
const HEADER_HEIGHT = 40
const MIN_CONTAINER_HEIGHT = 200
const MAX_CONTENT_HEIGHT = 500 // Max height before vertical scrolling kicks in
const START_HOUR = 0
const END_HOUR = 24
const HOURS_PER_DAY = 24
const DEFAULT_TOTAL_DAYS = 3 // Show yesterday, today, tomorrow by default
// Removed unused: MIN_LANE_HEIGHT, MAX_LANE_HEIGHT
const MIN_HOUR_WIDTH = 40
const MAX_HOUR_WIDTH = 200

interface DragState {
  sessionId: string
  edge: 'start' | 'end' | 'move'
  initialX: number
  initialStartMinutes: number
  initialEndMinutes: number
}

export function SwimLaneTimeline({
  sessions,
  tasks,
  meetings = [],
  onSessionUpdate,
  onSessionCreate,
  onSessionDelete: _onSessionDelete,
  selectedSessionId,
  onSessionSelect,
  expandedWorkflows: externalExpandedWorkflows,
  onExpandedWorkflowsChange,
  bedtimeHour = 22,
  wakeTimeHour = 6,
  maxHeight,
  dayCount = DEFAULT_TOTAL_DAYS,
  onQuickCreateTask,
}: SwimLaneTimelineProps) {
  // Calculate total hours based on day count
  const TOTAL_DAYS = dayCount
  const TOTAL_HOURS = HOURS_PER_DAY * TOTAL_DAYS
  const [dragState, setDragState] = useState<DragState | null>(null)
  // Tracks whether the pointer actually moved during a drag, so a plain click
  // on a session never commits a position change on release
  const dragDidMoveRef = useRef(false)
  const [creatingSession, setCreatingSession] = useState<{
    taskId: string
    stepId?: string
    startX: number
    currentX: number
  } | null>(null)
  const [hoveredSession, setHoveredSession] = useState<string | null>(null)
  const [internalExpandedWorkflows, setInternalExpandedWorkflows] = useState<Set<string>>(new Set())
  const [baseHourWidth, setBaseHourWidth] = useState(80)

  // Calculate zoom-responsive visual elements
  const zoomFactor = baseHourWidth / 80 // 80 = baseline (used for horizontal scaling only)
  // Keep lane height fixed - no vertical zoom coupling
  const laneHeight = 32
  const headerFontSize = Math.max(10, Math.min(14, 12 * Math.sqrt(zoomFactor))) // Gentle font scaling
  const timeFontSize = Math.max(9, Math.min(12, 10 * Math.sqrt(zoomFactor)))
  const sessionFontSize = Math.max(9, Math.min(13, 11 * Math.sqrt(zoomFactor)))
  const [currentTime, setCurrentTime] = useState(new Date())
  const [showCircadianRhythm, setShowCircadianRhythm] = useState(false)

  // Quick-create task state
  const [showQuickCreate, setShowQuickCreate] = useState(false)
  const [quickCreateName, setQuickCreateName] = useState('')
  const [quickCreateType, setQuickCreateType] = useState('')
  const [quickCreateDuration, setQuickCreateDuration] = useState(60)
  const [quickCreateLoading, setQuickCreateLoading] = useState(false)

  // Responsive container measurement - now actively used for responsive sizing
  const { ref: timelineRef, width: containerWidth, isNarrow } = useContainerQuery<HTMLDivElement>()
  const { isCompact, isMobile } = useResponsive()
  const userTaskTypes = useSortedUserTaskTypes()

  // Responsive time label width based on viewport
  const responsiveTimeLabelWidth = React.useMemo(() => {
    if (isMobile || isNarrow) return MOBILE_LAYOUT.SWIM_LANE_TIME_LABEL_WIDTH_MOBILE
    if (isCompact) return MOBILE_LAYOUT.SWIM_LANE_TIME_LABEL_WIDTH_TABLET
    return MOBILE_LAYOUT.SWIM_LANE_TIME_LABEL_WIDTH_DESKTOP
  }, [isMobile, isCompact, isNarrow])

  // Hour width is simply the baseHourWidth - no complex calculations needed
  const hourWidth = baseHourWidth

  // containerWidth available from useContainerQuery for future auto-zoom features
  void containerWidth


  // Use external state if provided, otherwise use internal
  const expandedWorkflows = externalExpandedWorkflows ?? internalExpandedWorkflows
  const setExpandedWorkflows = onExpandedWorkflowsChange ?? setInternalExpandedWorkflows

  // Update current time every minute
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(new Date())
    }, 60000) // Update every minute

    return () => clearInterval(interval)
  }, [])

  // Auto-scroll to "now" on mount if viewing today
  useEffect(() => {
    if (!timelineRef.current) return

    const nowHours = currentTime.getHours() + currentTime.getMinutes() / 60
    if (nowHours >= START_HOUR && nowHours <= END_HOUR) {
      const nowMinutes = currentTime.getHours() * 60 + currentTime.getMinutes()
      const nowLeft = minutesToPixels(nowMinutes)

      // Center the current time in the viewport
      const viewportWidth = timelineRef.current.clientWidth
      const scrollPosition = nowLeft - viewportWidth / 2

      timelineRef.current.scrollLeft = Math.max(0, scrollPosition)
    }
  }, []) // Only run on mount

  // Convert minutes to pixels (positioned in "Today" section - middle of 3-day view)
  const minutesToPixels = (minutes: number): number => {
    const hours = minutes / 60 - START_HOUR
    // Add one day's worth of hours to position in "Today" (middle section)
    return (hours + HOURS_PER_DAY) * hourWidth + responsiveTimeLabelWidth
  }

  // Convert pixels to minutes (accounting for day offset in 3-day view)
  const pixelsToMinutes = (pixels: number): number => {
    return swimLanePixelsToMinutes(
      pixels,
      hourWidth,
      responsiveTimeLabelWidth,
      HOURS_PER_DAY,
      START_HOUR,
      END_HOUR,
    )
  }

  // Calculate circadian rhythm energy level (0-1) for a given hour with smooth interpolation
  const getCircadianEnergy = (hour: number): number => {
    // Use sine waves to create smooth circadian rhythm curve
    // Peaks and troughs adjusted based on user's sleep/wake times

    // Normalize hour to 0-24 range
    const h = hour % 24

    // Calculate peak energy time (4 hours after wake)
    const morningPeak = (wakeTimeHour + 4) % 24

    // Base circadian rhythm using cosine wave
    // Peak at morning peak time, trough 12 hours later
    const baseRhythm = 0.5 + 0.5 * Math.cos((h - morningPeak) * Math.PI / 12)

    // Add post-lunch dip (7 hours after wake)
    const lunchDipTime = (wakeTimeHour + 7) % 24
    const lunchDip = 0.15 * Math.cos((h - lunchDipTime) * Math.PI / 6)

    // Add afternoon boost (9 hours after wake)
    const afternoonPeakTime = (wakeTimeHour + 9) % 24
    const afternoonBoost = 0.1 * Math.cos((h - afternoonPeakTime) * Math.PI / 4)

    // Combine and clamp between 0.1 and 1.0
    const energy = Math.max(0.1, Math.min(1.0, baseRhythm - lunchDip + afternoonBoost))

    // Scale down during sleep hours
    // Handle cases where bedtime is before midnight and wake is after
    const isInSleepHours = bedtimeHour > wakeTimeHour
      ? (h >= bedtimeHour || h < wakeTimeHour)  // Sleep wraps around midnight
      : (h >= bedtimeHour && h < wakeTimeHour)   // Sleep within same day

    if (isInSleepHours) {
      return energy * 0.3
    }

    return energy
  }

  // Toggle workflow expansion
  const toggleWorkflow = (taskId: string) => {
    const next = new Set(expandedWorkflows)
    if (next.has(taskId)) {
      next.delete(taskId)
    } else {
      next.add(taskId)
    }
    setExpandedWorkflows(next)
  }

  // Build swim lanes with collapsible workflows
  const swimLanes: Array<{
    id: string
    name: string
    sessions: WorkSessionData[]
    isWorkflow?: boolean
    isExpanded?: boolean
    taskId?: string
    stepId?: string  // Add stepId to track workflow steps
    indent?: boolean
    isMeeting?: boolean
    isTimeSink?: boolean
    meetingType?: string
    meetingStartMinutes?: number
    meetingEndMinutes?: number
  }> = []

  // Build swim lanes - ensure stable ordering
  // First, deduplicate tasks by ID to avoid duplicate lanes
  const uniqueTasks = new Map<string, typeof tasks[0]>()
  tasks.forEach(task => {
    if (!uniqueTasks.has(task.id)) {
      uniqueTasks.set(task.id, task)
    }
  })

  Array.from(uniqueTasks.values()).forEach(task => {
    const hasSteps = task.hasSteps && task.steps && task.steps.length > 0

    if (!hasSteps) {
      // Regular task (not a workflow)
      const taskSessions = sessions.filter(s => s.taskId === task.id && !s.stepId)
      swimLanes.push({
        id: task.id,
        name: task.name,
        sessions: taskSessions,
        taskId: task.id,  // Add taskId for regular tasks too
        isWorkflow: false,
      })
      return
    }

    // It's a workflow
    const isExpanded = expandedWorkflows.has(task.id)

    if (!isExpanded) {
      // Collapsed: show all workflow sessions on single lane
      const allWorkflowSessions = sessions.filter(s =>
        s.taskId === task.id ||
        (task.steps?.some(step => step.id === s.stepId) || false),
      )

      swimLanes.push({
        id: task.id,
        name: task.name,
        sessions: allWorkflowSessions,
        isWorkflow: true,
        isExpanded: false,
        taskId: task.id,
      })
    } else {
      // Expanded: show header + individual step lanes

      // Workflow header (for expand/collapse button)
      swimLanes.push({
        id: task.id,
        name: task.name,
        sessions: [], // No sessions on header when expanded
        isWorkflow: true,
        isExpanded: true,
        taskId: task.id,
      })

      // Step lanes
      if (task.steps) {
        task.steps.forEach(step => {
          // Filter sessions that belong to this specific step AND workflow
          // Sessions for workflow steps have taskId=workflowId and stepId=stepId
          const stepSessions = sessions.filter(s =>
            s.stepId === step.id && s.taskId === task.id,
          )
          swimLanes.push({
            id: `${task.id}-${step.id}`,
            name: step.name,
            sessions: stepSessions,
            taskId: task.id,  // Add the parent task ID
            stepId: step.id,  // Add the step ID
            indent: true,
            isWorkflow: false,
          })
        })
      }
    }
  })

  // Add meetings lane at the beginning if there are meetings
  if (meetings.length > 0) {
    // Convert meeting sessions to match WorkSessionData format for rendering
    const meetingSessions: WorkSessionData[] = meetings.map(meeting => {
      const [startHour, startMin] = meeting.startTime.split(':').map(Number)
      const [endHour, endMin] = meeting.endTime.split(':').map(Number)
      const startMinutes = (startHour ?? 0) * 60 + (startMin ?? 0)
      const endMinutes = (endHour ?? 0) * 60 + (endMin ?? 0)

      return {
        id: `meeting-${meeting.id}`,
        taskId: '',
        taskName: meeting.name,
        startMinutes,
        endMinutes,
        type: MeetingType.Meeting, // System type for meetings
        isDragging: false,
        color: meeting.type === MeetingType.Meeting ? ThemeColor.AccentPurple :
          meeting.type === MeetingType.Break ? ThemeColor.AccentCyan :
            meeting.type === MeetingType.Personal ? ThemeColor.Success : ThemeColor.TextTertiary,
      }
    })

    swimLanes.unshift({
      id: 'meetings-lane',
      name: '📅 Meetings & Events',
      sessions: meetingSessions,
      isMeeting: true,
    })
  }

  // Add time sinks lane - filter sessions with taskId starting with 'sink-'
  const timeSinkSessions = sessions.filter(s => s.taskId.startsWith('sink-'))
  if (timeSinkSessions.length > 0) {
    swimLanes.unshift({
      id: 'time-sinks-lane',
      name: '⏱️ Time Sinks',
      sessions: timeSinkSessions,
      isTimeSink: true,
    })
  }

  // Calculate content-based height for the container
  // Snap to fit content, but cap at effectiveMaxHeight before scrolling
  // maxHeight prop takes precedence over the default MAX_CONTENT_HEIGHT (when numeric)
  // String values like "100%" are used for CSS but don't affect the calculation
  const effectiveMaxHeight = typeof maxHeight === 'number' ? maxHeight : MAX_CONTENT_HEIGHT
  const contentHeight = swimLanes.length * laneHeight + HEADER_HEIGHT
  const snappedHeight = Math.max(MIN_CONTAINER_HEIGHT, Math.min(contentHeight, effectiveMaxHeight))
  // Removed needsVerticalScroll - overflowY: 'auto' handles this automatically

  // Helper function to get task type from task ID and optional step ID
  const getTaskType = (taskId: string, stepId?: string): string => {
    const task = tasks.find(t => t.id === taskId)
    if (!task) return userTaskTypes[0]?.id || '' // Default to first user type

    if (stepId && task.hasSteps && task.steps) {
      const step = task.steps.find(s => s.id === stepId)
      if (step) return step.type
    }

    return task.type || '' // Workflows may not have a type
  }

  // Handle drag start
  const handleMouseDown = (
    e: React.MouseEvent,
    sessionId: string,
    edge: 'start' | 'end' | 'move',
  ) => {
    e.preventDefault()
    e.stopPropagation()

    const session = sessions.find(s => s.id === sessionId)
    if (!session) return

    dragDidMoveRef.current = false
    setDragState({
      sessionId,
      edge,
      initialX: e.clientX,
      initialStartMinutes: session.startMinutes,
      initialEndMinutes: session.endMinutes,
    })

    onSessionSelect(sessionId)
  }

  // Handle creating new session by dragging
  const handleLaneMouseDown = (
    e: React.MouseEvent,
    taskId: string,
    stepId?: string,
  ) => {
    // Only create if clicking on empty space
    const target = e.target as HTMLElement
    if (!target.classList.contains('swim-lane')) {
      return
    }

    e.preventDefault()
    const rect = timelineRef.current?.getBoundingClientRect()
    if (!rect) {
      return
    }

    // Get the timeline area element to account for scroll
    const timelineArea = target.closest('.swim-lane') as HTMLElement
    if (!timelineArea) {
      return
    }
    const timelineRect = timelineArea.getBoundingClientRect()

    const x = e.clientX - timelineRect.left + responsiveTimeLabelWidth
    setCreatingSession({
      taskId,
      ...(stepId !== undefined && { stepId }),
      startX: x,
      currentX: x,
    })
  }

  // Handle drag move
  useEffect(() => {
    // Apply the session move/resize implied by the pointer position in `e`.
    // Used for every mousemove AND for the final mouseup, so the position the
    // user releases at is exactly what persists.
    const applyDragMove = (e: MouseEvent): void => {
      if (dragState) {
        const deltaX = e.clientX - dragState.initialX
        const deltaMinutes = (deltaX / hourWidth) * 60

        if (dragState.edge === 'move') {
          const newStart = dragState.initialStartMinutes + deltaMinutes
          const newEnd = dragState.initialEndMinutes + deltaMinutes

          if (newStart >= START_HOUR * 60 && newEnd <= END_HOUR * 60) {
            // Get the actual session to preserve its properties
            const currentSession = sessions.find(s => s.id === dragState.sessionId)
            if (!currentSession) return

            // Check for overlaps
            const movedSession: WorkSessionData = {
              id: dragState.sessionId,
              taskId: currentSession.taskId,
              taskName: currentSession.taskName,
              startMinutes: newStart,
              endMinutes: newEnd,
              type: currentSession.type,
              color: currentSession.color,
            }

            if (!checkOverlap(movedSession, sessions, dragState.sessionId)) {
              onSessionUpdate(dragState.sessionId, newStart, newEnd)
            }
          }
        } else if (dragState.edge === 'start') {
          const newStart = dragState.initialStartMinutes + deltaMinutes
          if (newStart >= START_HOUR * 60 && newStart < dragState.initialEndMinutes) {
            // Get the actual session to preserve its properties
            const currentSession = sessions.find(s => s.id === dragState.sessionId)
            if (!currentSession) return

            const resizedSession: WorkSessionData = {
              id: dragState.sessionId,
              taskId: currentSession.taskId,
              taskName: currentSession.taskName,
              startMinutes: newStart,
              endMinutes: dragState.initialEndMinutes,
              type: currentSession.type,
              color: currentSession.color,
            }

            if (!checkOverlap(resizedSession, sessions, dragState.sessionId)) {
              onSessionUpdate(dragState.sessionId, newStart, dragState.initialEndMinutes)
            }
          }
        } else if (dragState.edge === 'end') {
          const newEnd = dragState.initialEndMinutes + deltaMinutes
          if (newEnd <= END_HOUR * 60 && newEnd > dragState.initialStartMinutes) {
            // Get the actual session to preserve its properties
            const currentSession = sessions.find(s => s.id === dragState.sessionId)
            if (!currentSession) return

            const resizedSession: WorkSessionData = {
              id: dragState.sessionId,
              taskId: currentSession.taskId,
              taskName: currentSession.taskName,
              startMinutes: dragState.initialStartMinutes,
              endMinutes: newEnd,
              type: currentSession.type,
              color: currentSession.color,
            }

            if (!checkOverlap(resizedSession, sessions, dragState.sessionId)) {
              onSessionUpdate(dragState.sessionId, dragState.initialStartMinutes, newEnd)
            }
          }
        }
      }
    }

    // Map a document-level mouse event to the swim-lane x coordinate system.
    // All lanes share the same horizontal origin, so any lane's rect works —
    // and the gesture keeps following x even when the cursor drifts
    // vertically out of the lane it started in.
    const laneXFromEvent = (e: MouseEvent): number | null => {
      const lane = timelineRef.current?.querySelector('.swim-lane')
      if (!lane) return null
      const rect = lane.getBoundingClientRect()
      return e.clientX - rect.left + responsiveTimeLabelWidth
    }

    // Commit the gesture from the release event's position. This is the ONLY
    // place a drag-create is committed, so the end the user placed (and not
    // some later unrelated mouseup) is exactly what persists.
    const finishGesture = (e: MouseEvent): void => {
      if (dragState) {
        if (dragDidMoveRef.current) {
          applyDragMove(e)
        }
      } else if (creatingSession) {
        const releaseX = laneXFromEvent(e) ?? creatingSession.currentX
        const range = resolveDragCreateRange(
          pixelsToMinutes(creatingSession.startX),
          pixelsToMinutes(releaseX),
          15,
        )

        if (range) {
          // Get the correct task type
          const taskType = getTaskType(creatingSession.taskId, creatingSession.stepId)
          const taskColor = getTypeColor(userTaskTypes, taskType)

          // Check for overlaps with existing sessions
          const newSession: WorkSessionData = {
            id: 'temp-new',
            taskId: creatingSession.taskId,
            taskName: '',
            ...(creatingSession.stepId !== undefined && { stepId: creatingSession.stepId }),
            startMinutes: range.startMinutes,
            endMinutes: range.endMinutes,
            type: taskType,
            color: taskColor,
          }

          // Only check overlaps for sessions on the same lane
          const laneSessions = sessions.filter(s =>
            (creatingSession.stepId && s.stepId === creatingSession.stepId) ||
            (!creatingSession.stepId && s.taskId === creatingSession.taskId && !s.stepId),
          )

          if (!checkOverlap(newSession, laneSessions)) {
            onSessionCreate(
              creatingSession.taskId,
              range.startMinutes,
              range.endMinutes,
              creatingSession.stepId,
            )
          }
        }
        setCreatingSession(null)
      }
      setDragState(null)
    }

    const handleMouseMove = (e: MouseEvent): void => {
      if (isDragReleased(e.buttons)) {
        // The mouseup happened where the document could not observe it
        // (e.g. outside the window) - terminate at this position instead of
        // leaving the gesture armed for an arbitrary later mouseup.
        finishGesture(e)
        return
      }

      if (dragState) {
        dragDidMoveRef.current = true
        applyDragMove(e)
      } else if (creatingSession) {
        const x = laneXFromEvent(e)
        if (x !== null) {
          setCreatingSession({ ...creatingSession, currentX: x })
        }
      }
    }

    const handleMouseUp = (e: MouseEvent): void => {
      finishGesture(e)
    }

    if (dragState || creatingSession) {
      document.addEventListener('mousemove', handleMouseMove)
      document.addEventListener('mouseup', handleMouseUp)
      return () => {
        document.removeEventListener('mousemove', handleMouseMove)
        document.removeEventListener('mouseup', handleMouseUp)
      }
    }
    return undefined
  }, [dragState, creatingSession, onSessionUpdate, onSessionCreate, hourWidth])

  const DEFAULT_IMPORTANCE = 5
  const DEFAULT_URGENCY = 5

  const handleQuickCreate = async (): Promise<void> => {
    if (!quickCreateName.trim() || !quickCreateType || !onQuickCreateTask) return

    setQuickCreateLoading(true)
    try {
      await onQuickCreateTask({
        name: quickCreateName.trim(),
        type: quickCreateType,
        duration: quickCreateDuration,
        importance: DEFAULT_IMPORTANCE,
        urgency: DEFAULT_URGENCY,
      })
      // Reset form on success
      setQuickCreateName('')
      setQuickCreateType('')
      setQuickCreateDuration(60)
      setShowQuickCreate(false)
    } finally {
      setQuickCreateLoading(false)
    }
  }

  const handleQuickCreateCancel = (): void => {
    setShowQuickCreate(false)
    setQuickCreateName('')
    setQuickCreateType('')
    setQuickCreateDuration(60)
  }

  return (
    <div style={{
      height: snappedHeight,
      position: 'relative',
      // Note: Using visible overflow allows the inner div's scroll to work properly
      // The inner div handles all scrolling, this is just a size container
    }}>
      {/* Zoom Controls - Floating Overlay */}
      <div style={{
        position: 'absolute',
        top: 8,
        right: 8,
        zIndex: 100,
        background: withAlpha(ThemeColor.BgSurface, 95),
        border: `1px solid ${ThemeColor.Border}`,
        borderRadius: 6,
        padding: '4px 8px',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
      }}>
        {/* Compact zoom controls */}
        <Tooltip content="Zoom Out (Horizontal)">
          <Button
            size="mini"
            icon={<IconZoomOut />}
            onClick={() => setBaseHourWidth(Math.max(MIN_HOUR_WIDTH, baseHourWidth - 40))}
            disabled={baseHourWidth <= MIN_HOUR_WIDTH}
          />
        </Tooltip>
        <Text style={{ fontSize: 11, color: ThemeColor.TextTertiary }}>
          Zoom: {Math.round(zoomFactor * 100)}% | W:{Math.round(hourWidth)}px
        </Text>
        <Tooltip content="Zoom In (Horizontal)">
          <Button
            size="mini"
            icon={<IconZoomIn />}
            onClick={() => setBaseHourWidth(Math.min(MAX_HOUR_WIDTH, baseHourWidth + 40))}
            disabled={baseHourWidth >= MAX_HOUR_WIDTH}
          />
        </Tooltip>
        <div style={{ width: 1, height: 16, background: ThemeColor.Border }} />
        <Tooltip content="Circadian Rhythm">
          <Switch
            checked={showCircadianRhythm}
            onChange={setShowCircadianRhythm}
            size="small"
          />
        </Tooltip>
      </div>

      <div
        ref={timelineRef}
        className="swimlane-timeline"
        style={{
          position: 'relative',
          overflowX: 'auto', // Allow horizontal scroll for 3-day timeline
          overflowY: 'auto', // Always allow vertical scroll when content overflows
          background: ThemeColor.FillSubtle,
          borderRadius: 8,
          height: snappedHeight, // Use explicit pixel height instead of 100%
          maxHeight: snappedHeight, // Cap at the same height to enable scrolling
          width: '100%',
          maxWidth: '100%',
        }}
      >
        {/* Time axis header */}
        <div
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 10,
            background: ThemeColor.BgSurface,
            borderBottom: `1px solid ${ThemeColor.Border}`,
            height: 40,
            display: 'flex',
          }}
        >
          <div
            style={{
              width: responsiveTimeLabelWidth,
              minWidth: responsiveTimeLabelWidth,
              borderRight: `1px solid ${ThemeColor.Border}`,
              display: 'flex',
              alignItems: 'center',
              paddingLeft: 8,
              flexShrink: 0,
            }}
          >
            <Text style={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>Tasks</Text>
          </div>
          <div style={{
            position: 'relative',
            width: TOTAL_HOURS * hourWidth, // Let timeline be its natural width
            minWidth: TOTAL_HOURS * hourWidth,
            overflow: 'visible', // Allow content to be visible for scrolling
            flexShrink: 0, // Prevent flex from shrinking the timeline
          }}>
            {Array.from({ length: TOTAL_HOURS + 1 }, (_, i) => {
              const dayIndex = Math.floor(i / HOURS_PER_DAY) // 0 = yesterday, 1 = today, 2 = tomorrow
              const hourInDay = i % HOURS_PER_DAY
              const actualHour = START_HOUR + hourInDay

              const today = getCurrentTime()
              const displayDate = new Date(today)
              displayDate.setDate(today.getDate() + (dayIndex - 1)) // -1, 0, +1 days

              const dayLabel = dayIndex === 0 ? 'Yesterday' :
                dayIndex === 1 ? 'Today' : 'Tomorrow'

              return (
                <div
                  key={i}
                  style={{
                    position: 'absolute',
                    left: i * hourWidth,
                    top: 0,
                    height: '100%',
                    width: Math.max(hourWidth, 40), // Ensure minimum column width
                    borderLeft: i % HOURS_PER_DAY === 0 ? `2px solid ${ThemeColor.Primary}` : `1px solid ${ThemeColor.Border}`,
                    paddingLeft: 4,
                    display: 'flex',
                    alignItems: 'center',
                    flexDirection: 'column',
                    background: i % HOURS_PER_DAY === 0 ? ThemeColor.FillSubtle : 'transparent',
                    boxSizing: 'border-box',
                  }}
                >
                  {i % HOURS_PER_DAY === 0 && (
                    <Text style={{ fontSize: headerFontSize, color: ThemeColor.Primary, fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                      {dayLabel}
                    </Text>
                  )}
                  <Text style={{ fontSize: timeFontSize, color: ThemeColor.TextTertiary, whiteSpace: 'nowrap' }}>
                    {actualHour.toString().padStart(2, '0')}:00
                  </Text>
                </div>
              )
            })}
          </div>
        </div>

        {/* Swim lanes */}
        <div style={{ position: 'relative' }}>
          {/* Now marker - continuous overlay across all lanes */}
          {(() => {
            const nowHours = currentTime.getHours() + currentTime.getMinutes() / 60
            if (nowHours >= START_HOUR && nowHours <= END_HOUR) {
              const nowMinutes = currentTime.getHours() * 60 + currentTime.getMinutes()
              const nowLeft = minutesToPixels(nowMinutes) - responsiveTimeLabelWidth
              return (
                <div
                  style={{
                    position: 'absolute',
                    left: responsiveTimeLabelWidth + nowLeft,
                    top: 0,
                    bottom: 0,
                    width: 2,
                    backgroundColor: ThemeColor.Danger,
                    zIndex: 20,
                    pointerEvents: 'none',
                  }}
                >
                  <div
                    style={{
                      position: 'absolute',
                      top: -4,
                      left: -4,
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      backgroundColor: ThemeColor.Danger,
                    }}
                  />
                </div>
              )
            }
            return null
          })()}

          {swimLanes.map((lane) => (
            <div
              key={lane.id}
              style={{
                height: laneHeight,
                minHeight: laneHeight,
                maxHeight: laneHeight,
                borderBottom: `1px solid ${ThemeColor.Border}`,
                display: 'flex',
                position: 'relative',
                width: responsiveTimeLabelWidth + TOTAL_HOURS * hourWidth,
                minWidth: responsiveTimeLabelWidth + TOTAL_HOURS * hourWidth,
              }}
            >
              {/* Task name */}
              <div
                style={{
                  width: responsiveTimeLabelWidth,
                  minWidth: responsiveTimeLabelWidth,
                  borderRight: `1px solid ${ThemeColor.Border}`,
                  padding: '4px',
                  display: 'flex',
                  alignItems: 'center',
                  background: lane.isWorkflow ? ThemeColor.FillSubtle : ThemeColor.BgSurface,
                  position: 'sticky',
                  left: 0,
                  zIndex: 5,
                  paddingLeft: lane.indent ? 24 : 4,
                  flexShrink: 0,
                }}
              >
                {lane.isWorkflow && (
                  <Button
                    size="mini"
                    type="text"
                    icon={lane.isExpanded ? <IconDown /> : <IconRight />}
                    onClick={() => toggleWorkflow(lane.taskId!)}
                    style={{
                      minWidth: 20,
                      width: 20,
                      height: 20,
                      padding: 0,
                      marginRight: 4,
                    }}
                  />
                )}
                <Tooltip content={lane.name}>
                  <Text
                    style={{
                      fontSize: sessionFontSize,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      fontWeight: lane.isWorkflow ? 'bold' : 'normal',
                    }}
                  >
                    {lane.name}
                  </Text>
                </Tooltip>
              </div>

              {/* Timeline area */}
              <div
                className="swim-lane"
                style={{
                  width: TOTAL_HOURS * hourWidth, // Let timeline be its natural width
                  minWidth: TOTAL_HOURS * hourWidth,
                  position: 'relative',
                  cursor: 'crosshair',
                  overflow: 'visible', // Allow content to be visible for scrolling
                  flexShrink: 0, // Prevent flex container from shrinking this
                }}
                onMouseDown={(e) => {
                  // Don't allow creating on meetings or time sinks lane
                  if (lane.isMeeting || lane.isTimeSink) {
                    return
                  }

                  // Don't allow creating on collapsed workflow lanes - user should expand first
                  if (lane.isWorkflow && !lane.isExpanded) {
                    return
                  }

                  // Use the taskId and stepId directly from the lane object
                  if (lane.taskId) {
                    handleLaneMouseDown(e, lane.taskId, lane.stepId)
                  }
                }}
              >
                {/* Circadian Rhythm Curve */}
                {showCircadianRhythm && (
                  <svg
                    style={{
                      position: 'absolute',
                      left: responsiveTimeLabelWidth,
                      top: 0,
                      width: TOTAL_HOURS * hourWidth,
                      height: '100%',
                      pointerEvents: 'none',
                      zIndex: 0,
                    }}
                  >
                    <defs>
                      <linearGradient id="circadianGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stopColor={ThemeColor.AccentGold} stopOpacity="0.3" />
                        <stop offset="100%" stopColor={ThemeColor.AccentGold} stopOpacity="0.05" />
                      </linearGradient>
                    </defs>

                    {/* Generate smooth curve path */}
                    <path
                      d={(() => {
                        const points: string[] = []
                        const height = 400 // Fixed height for the curve
                        const samples = 100 // Number of points for smooth curve

                        for (let i = 0; i <= samples; i++) {
                          const hour = START_HOUR + (i / samples) * TOTAL_HOURS
                          const x = (i / samples) * TOTAL_HOURS * hourWidth
                          const energy = getCircadianEnergy(hour)
                          // Invert Y and scale to use bottom 60% of height
                          const y = height - (energy * height * 0.6)

                          if (i === 0) {
                            points.push(`M ${x} ${y}`)
                          } else {
                            // Use line for smooth curve (with many points it appears smooth)
                            points.push(`L ${x} ${y}`)
                          }
                        }

                        // Close the path to create filled area
                        points.push(`L ${TOTAL_HOURS * hourWidth} ${height}`)
                        points.push(`L 0 ${height}`)
                        points.push('Z')

                        return points.join(' ')
                      })()}
                      fill="url(#circadianGradient)"
                      stroke={ThemeColor.AccentGold}
                      strokeWidth="2"
                      opacity="0.7"
                    />

                    {/* Add curve line on top for clarity */}
                    <path
                      d={(() => {
                        const points: string[] = []
                        const height = 400 // Fixed height for the curve
                        const samples = 100

                        for (let i = 0; i <= samples; i++) {
                          const hour = START_HOUR + (i / samples) * TOTAL_HOURS
                          const x = (i / samples) * TOTAL_HOURS * hourWidth
                          const energy = getCircadianEnergy(hour)
                          const y = height - (energy * height * 0.6)

                          if (i === 0) {
                            points.push(`M ${x} ${y}`)
                          } else {
                            points.push(`L ${x} ${y}`)
                          }
                        }

                        return points.join(' ')
                      })()}
                      fill="none"
                      stroke={ThemeColor.Warning}
                      strokeWidth="2"
                      opacity="0.8"
                    />

                    {/* Peak and dip labels */}
                    <text
                      x={4 * hourWidth}
                      y={20}
                      fill={ThemeColor.Warning}
                      fontSize="11"
                      fontWeight="bold"
                      textAnchor="middle"
                    >
                      Morning Peak
                    </text>
                    <text
                      x={10 * hourWidth}
                      y={20}
                      fill={ThemeColor.Warning}
                      fontSize="11"
                      fontWeight="bold"
                      textAnchor="middle"
                    >
                      Afternoon Peak
                    </text>
                    <text
                      x={7.5 * hourWidth}
                      y={380}
                      fill={ThemeColor.Primary}
                      fontSize="11"
                      textAnchor="middle"
                    >
                      Post-lunch Dip
                    </text>
                  </svg>
                )}

                {/* Hour grid lines */}
                {Array.from({ length: TOTAL_HOURS + 1 }, (_, i) => (
                  <div
                    key={i}
                    style={{
                      position: 'absolute',
                      left: i * hourWidth,
                      top: 0,
                      bottom: 0,
                      width: 0,
                      borderLeft: `1px solid ${ThemeColor.BorderSubtle}`,
                    }}
                  />
                ))}

                {/* Sessions */}
                {lane.sessions.map((session, sessionIndex) => {
                  const left = minutesToPixels(session.startMinutes)
                  const actualWidth = (session.endMinutes - session.startMinutes) / 60 * hourWidth
                  // Use minimum visual width of 20px for very short sessions (for clickability)
                  // But don't mislead - the tooltip shows the accurate time
                  const width = Math.max(actualWidth, 20)
                  const isSelected = session.id === selectedSessionId
                  const isHovered = session.id === hoveredSession
                  const isMeetingSession = lane.isMeeting
                  const isTimeSinkSession = lane.isTimeSink

                  const sessionKey = `${lane.id}-${session.id}-${sessionIndex}`

                  return (
                    <div
                      key={sessionKey}
                      style={{
                        position: 'absolute',
                        left: left - responsiveTimeLabelWidth,
                        top: Math.max(2, 4 * zoomFactor),
                        bottom: Math.max(2, 4 * zoomFactor),
                        width,
                        background: isMeetingSession
                          ? withAlpha(ThemeColor.AccentPurple, 67)
                          : session.completed
                            ? `repeating-linear-gradient(45deg, ${withAlpha(session.color, 20)}, ${withAlpha(session.color, 20)} 10px, ${withAlpha(session.color, 33)} 10px, ${withAlpha(session.color, 33)} 20px)`
                            : withAlpha(session.color, isSelected ? 20 : 13),
                        border: `${Math.max(1, 2 * zoomFactor)}px solid ${isMeetingSession ? ThemeColor.AccentPurple : session.color}`,
                        borderRadius: isMeetingSession ? 8 : Math.max(2, 4 * zoomFactor),
                        cursor: isMeetingSession ? 'default' : 'move',
                        display: 'flex',
                        alignItems: 'center',
                        padding: `0 ${Math.max(2, 4 * zoomFactor)}px`,
                        overflow: 'hidden',
                        boxShadow: isHovered ? '0 2px 8px rgba(0,0,0,0.15)' : undefined,
                        transition: 'box-shadow 0.2s',
                        opacity: session.completed ? 0.8 : 1,
                      }}
                      onMouseDown={isMeetingSession ? undefined : (e) => handleMouseDown(e, session.id, 'move')}
                      onMouseEnter={() => setHoveredSession(session.id)}
                      onMouseLeave={() => setHoveredSession(null)}
                      onClick={(e) => {
                        e.stopPropagation()
                        onSessionSelect(session.id)
                      }}
                    >
                      {/* Resize handles - only show when selected and not a meeting */}
                      {isSelected && !isMeetingSession && (
                        <>
                          <div
                            style={{
                              position: 'absolute',
                              left: 0,
                              top: 0,
                              bottom: 0,
                              width: 8,
                              cursor: 'ew-resize',
                              background: withAlpha(ThemeColor.TextOnAccent, 50),
                              borderLeft: `2px solid ${session.color}`,
                              zIndex: 10,
                            }}
                            onMouseDown={(e) => handleMouseDown(e, session.id, 'start')}
                          />
                          <div
                            style={{
                              position: 'absolute',
                              right: 0,
                              top: 0,
                              bottom: 0,
                              width: 8,
                              cursor: 'ew-resize',
                              background: withAlpha(ThemeColor.TextOnAccent, 50),
                              borderRight: `2px solid ${session.color}`,
                              zIndex: 10,
                            }}
                            onMouseDown={(e) => handleMouseDown(e, session.id, 'end')}
                          />
                        </>
                      )}

                      {/* Session content */}
                      <Tooltip
                        content={
                          <div>
                            <div style={{ fontWeight: 'bold' }}>{session.taskName}</div>
                            {session.stepName && <div>{session.stepName}</div>}
                            <div>
                              {minutesToTime(session.startMinutes)} - {minutesToTime(session.endMinutes)}
                            </div>
                            <div style={{ fontWeight: 'bold' }}>
                              {session.endMinutes - session.startMinutes} minutes
                              ({Math.round((session.endMinutes - session.startMinutes) / 60 * 10) / 10} hours)
                            </div>
                            {width > actualWidth && (
                              <div style={{ color: ThemeColor.Warning, marginTop: 4, fontSize: 11 }}>
                                ℹ️ Expanded for visibility (zoom in to see actual size)
                              </div>
                            )}
                            {isMeetingSession && <div style={{ marginTop: 4, fontStyle: 'italic' }}>Meeting/Event</div>}
                            {isTimeSinkSession && <div style={{ marginTop: 4, fontStyle: 'italic' }}>⏱️ Time Sink</div>}
                          </div>
                        }
                      >
                        <Text
                          style={{
                            fontSize: sessionFontSize,
                            color: ThemeColor.TextOnAccent,
                            fontWeight: isMeetingSession ? 600 : 500,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            display: 'flex',
                            alignItems: 'center',
                            gap: Math.max(2, 4 * zoomFactor),
                          }}
                        >
                          {isMeetingSession && width > 30 ? (
                            <>
                              {width > 80 && session.taskName}
                              {width > 50 && width <= 80 && `${session.taskName.substring(0, 8)}...`}
                              {width <= 50 && `${session.endMinutes - session.startMinutes}m`}
                            </>
                          ) : (
                            <>
                              {width > 100 && session.taskName}
                              {width > 60 && width <= 100 && `${session.endMinutes - session.startMinutes}m`}
                              {width <= 60 && `${session.endMinutes - session.startMinutes}m`}
                            </>
                          )}
                        </Text>
                      </Tooltip>
                    </div>
                  )
                })}

                {/* Creating session preview */}
                {creatingSession && (
                  (creatingSession.stepId && lane.id === `${creatingSession.taskId}-${creatingSession.stepId}`) ||
                  (!creatingSession.stepId && lane.id === creatingSession.taskId)
                ) && (
                    <div
                      style={{
                        position: 'absolute',
                        left: Math.min(creatingSession.startX, creatingSession.currentX) - responsiveTimeLabelWidth,
                        top: 4,
                        bottom: 4,
                        width: Math.abs(creatingSession.currentX - creatingSession.startX),
                        background: withAlpha(ThemeColor.Primary, 13),
                        border: `2px dashed ${ThemeColor.Primary}`,
                        borderRadius: 4,
                        pointerEvents: 'none',
                      }}
                    />
                  )}
              </div>
            </div>
          ))}

          {/* Quick-create task row */}
          {onQuickCreateTask && (
            <div
              style={{
                borderBottom: `1px solid ${ThemeColor.Border}`,
                display: 'flex',
                position: 'relative',
                width: responsiveTimeLabelWidth + TOTAL_HOURS * hourWidth,
                minWidth: responsiveTimeLabelWidth + TOTAL_HOURS * hourWidth,
                minHeight: showQuickCreate ? 'auto' : laneHeight,
                height: showQuickCreate ? 'auto' : laneHeight,
                background: showQuickCreate ? ThemeColor.FillSubtle : 'transparent',
              }}
            >
              <div
                style={{
                  width: responsiveTimeLabelWidth,
                  minWidth: responsiveTimeLabelWidth,
                  borderRight: `1px solid ${ThemeColor.Border}`,
                  padding: '4px',
                  display: 'flex',
                  alignItems: showQuickCreate ? 'flex-start' : 'center',
                  justifyContent: showQuickCreate ? 'flex-start' : 'center',
                  background: ThemeColor.FillSubtle,
                  position: 'sticky',
                  left: 0,
                  zIndex: 5,
                  flexShrink: 0,
                }}
              >
                {showQuickCreate ? (
                  <Space direction="vertical" size="small" style={{ width: '100%', padding: '4px 0' }}>
                    <Input
                      placeholder="Task name"
                      size="small"
                      value={quickCreateName}
                      onChange={setQuickCreateName}
                      autoFocus
                      onPressEnter={() => {
                        if (quickCreateName.trim() && quickCreateType) {
                          void handleQuickCreate()
                        }
                      }}
                      style={{ width: '100%' }}
                    />
                    <Select
                      placeholder="Type"
                      size="small"
                      value={quickCreateType || undefined}
                      onChange={setQuickCreateType}
                      style={{ width: '100%' }}
                    >
                      {userTaskTypes.map(t => (
                        <Select.Option key={t.id} value={t.id}>
                          {t.emoji} {t.name}
                        </Select.Option>
                      ))}
                    </Select>
                    <Input
                      placeholder="Duration (min)"
                      size="small"
                      type="number"
                      value={String(quickCreateDuration)}
                      onChange={(val) => setQuickCreateDuration(Math.max(5, Number(val) || 60))}
                      style={{ width: '100%' }}
                      addAfter="min"
                    />
                    <Space>
                      <Button
                        size="mini"
                        type="primary"
                        icon={<IconCheck />}
                        onClick={() => void handleQuickCreate()}
                        loading={quickCreateLoading}
                        disabled={!quickCreateName.trim() || !quickCreateType}
                      >
                        Create
                      </Button>
                      <Button
                        size="mini"
                        icon={<IconClose />}
                        onClick={handleQuickCreateCancel}
                      >
                        Cancel
                      </Button>
                    </Space>
                  </Space>
                ) : (
                  <Button
                    size="mini"
                    type="text"
                    icon={<IconPlus />}
                    onClick={() => setShowQuickCreate(true)}
                    style={{ color: ThemeColor.TextTertiary }}
                  >
                    Add Task
                  </Button>
                )}
              </div>
              {/* Empty timeline area for the add row */}
              <div style={{
                flex: 1,
                minHeight: laneHeight,
              }} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
