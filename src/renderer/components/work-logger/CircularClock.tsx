import React, { useState, useRef, useEffect } from 'react'
import { Tooltip } from '@arco-design/web-react'
import {
  WorkSessionData,
  generateArcPath,
  angleToMinutes,
  minutesToTime,
  roundToQuarter,
  checkOverlap,
} from './SessionState'
import { useContainerQuery } from '../../hooks/useContainerQuery'
import { useResponsive } from '../../providers/ResponsiveProvider'
import { resolveDragCreateRange, isDragReleased } from '../../utils/work-logger-drag'
import { Meeting } from '@shared/work-blocks-types'
import { MeetingType } from '@shared/enums'
import { parseTimeString } from '@shared/time-utils'
import { ThemeColor, withAlpha } from '../../theme/theme-tokens'

interface CircularClockProps {
  sessions: WorkSessionData[]
  collapsedWorkflows?: Set<string>
  onSessionUpdate: (id: string, startMinutes: number, endMinutes: number) => void
  onSessionCreate: (startMinutes: number, endMinutes: number) => void
  onSessionDelete: (id: string) => void
  selectedSessionId?: string
  onSessionSelect: (id: string | null) => void
  currentTime?: Date
  meetings?: Meeting[]
  sleepBlocks?: Array<{ startMinutes: number; endMinutes: number }>
  bedtimeHour?: number
  wakeTimeHour?: number
  maxSize?: number // Fixed size for ultra-wide sidebar mode (overrides container-based sizing)
}

interface DragState {
  sessionId: string
  edge: 'start' | 'end' | 'move'
  initialAngle: number
  initialStartMinutes: number
  initialEndMinutes: number
}

const BASE_CLOCK_SIZE = 400
const BASE_OUTER_RADIUS = 170
const BASE_INNER_RADIUS = 120
const BASE_HOUR_LABEL_RADIUS = 185

// Clock configuration - Show full 24 hours
const WORKDAY_START = 0 // 12 AM (midnight)
const WORKDAY_END = 24 // 12 AM next day (full day)
const WORKDAY_HOURS = WORKDAY_END - WORKDAY_START // 24 hours

// Minimum duration for a drag-created session (one quarter-hour snap step)
const MIN_CREATE_DURATION_MINUTES = 15

// Default circadian rhythm peaks and dips (based on 10 PM bedtime)
const DEFAULT_BEDTIME = 22 // 10 PM
const DEFAULT_WAKE_TIME = 6 // 6 AM

export function CircularClock({
  sessions,
  collapsedWorkflows = new Set(),
  onSessionUpdate,
  onSessionCreate,
  onSessionDelete: _onSessionDelete,
  selectedSessionId,
  onSessionSelect,
  currentTime = new Date(),
  meetings = [],
  bedtimeHour = DEFAULT_BEDTIME,
  wakeTimeHour = DEFAULT_WAKE_TIME,
  maxSize: propMaxSize,
}: CircularClockProps) {
  const svgRef = useRef<any>(null)
  const [dragState, setDragState] = useState<DragState | null>(null)
  // Tracks whether the pointer actually moved during a drag, so a plain click
  // on an arc/handle never commits a (snapped) position change on release
  const dragDidMoveRef = useRef(false)
  const [creatingSession, setCreatingSession] = useState<{
    startMinutes: number
    currentMinutes: number
  } | null>(null)
  const [hoveredSession, setHoveredSession] = useState<string | null>(null)

  // Responsive sizing
  const { ref: clockContainerRef, width: containerWidth, height: containerHeight } = useContainerQuery<HTMLDivElement>()
  const { scale: _globalScale, isCompact: _isCompact, isMobile } = useResponsive()

  // Calculate responsive dimensions based on container or fixed maxSize
  const calculateClockDimensions = () => {
    // If a fixed maxSize is provided (ultra-wide sidebar mode), use it directly
    if (propMaxSize !== undefined) {
      const size = Math.max(200, propMaxSize - 40) // 40px padding
      const scale = size / BASE_CLOCK_SIZE

      return {
        clockSize: size,
        center: size / 2,
        outerRadius: BASE_OUTER_RADIUS * scale,
        innerRadius: BASE_INNER_RADIUS * scale,
        hourLabelRadius: BASE_HOUR_LABEL_RADIUS * scale,
        fontSize: {
          hours: Math.max(10, Math.floor(12 * scale)),
          labels: Math.max(8, Math.floor(11 * scale)),
          tiny: Math.max(6, Math.floor(8 * scale)),
        },
      }
    }

    // Use container size if available, with padding
    const maxSize = Math.min(
      containerWidth || BASE_CLOCK_SIZE,
      containerHeight || BASE_CLOCK_SIZE,
      isMobile ? 360 : 600,  // Increased from 320/400 to 360/600
    ) - 40 // 40px padding

    const size = Math.max(200, maxSize) // Minimum 200px to fit small mobile viewports
    const scale = size / BASE_CLOCK_SIZE

    return {
      clockSize: size,
      center: size / 2,
      outerRadius: BASE_OUTER_RADIUS * scale,
      innerRadius: BASE_INNER_RADIUS * scale,
      hourLabelRadius: BASE_HOUR_LABEL_RADIUS * scale,
      fontSize: {
        hours: Math.max(10, Math.floor(12 * scale)),
        labels: Math.max(8, Math.floor(11 * scale)),
        tiny: Math.max(6, Math.floor(8 * scale)),
      },
    }
  }

  const dimensions = calculateClockDimensions()
  const { clockSize, center, outerRadius, innerRadius, hourLabelRadius, fontSize } = dimensions

  // Get current time in minutes
  const currentMinutes = currentTime.getHours() * 60 + currentTime.getMinutes()

  // Calculate circadian rhythm peaks based on user's sleep schedule
  // Based on typical circadian patterns:
  // - Morning peak: ~4 hours after waking
  // - Afternoon dip: ~8 hours after waking
  // - Evening peak: ~4 hours before bedtime
  const morningPeak = (wakeTimeHour + 4) % 24
  const afternoonDip = (wakeTimeHour + 8) % 24
  const eveningPeak = (bedtimeHour - 4 + 24) % 24

  // Convert minutes to angle for 12-hour workday clock (8 AM = top)
  const minutesToAngle = (minutes: number): number => {
    const hours = minutes / 60
    // Map hours to 0-360 degrees where 8 AM is at top (270 degrees)
    if (hours >= WORKDAY_START && hours <= WORKDAY_END) {
      // During workday: map to full circle
      const workdayProgress = (hours - WORKDAY_START) / WORKDAY_HOURS
      return (workdayProgress * 360 - 90) % 360
    }
    // Outside workday: compress into inner ring
    return -1 // Signal to use inner ring
  }

  // Process sessions to handle collapsed workflows
  const displaySessions = React.useMemo(() => {
    if (collapsedWorkflows.size === 0) {
      return sessions
    }

    const processedSessions: WorkSessionData[] = []

    // Process each session
    sessions.forEach(session => {
      if (session.taskId && collapsedWorkflows.has(session.taskId)) {
        // This session belongs to a collapsed workflow
        // Keep the session but mark it as part of a collapsed workflow
        processedSessions.push({
          ...session,
          isCollapsed: true,
          // Add a note to indicate it's part of a collapsed workflow
          notes: `${session.taskName}${session.stepName ? ' - ' + session.stepName : ''}`,
        })
      } else {
        // Regular session or expanded workflow step
        processedSessions.push(session)
      }
    })

    return processedSessions
  }, [sessions, collapsedWorkflows])

  // Handle mouse position to minutes conversion
  const getMinutesFromMouse = (e: React.MouseEvent | MouseEvent): number => {
    if (!svgRef.current) return 0

    const rect = svgRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left - center
    const y = e.clientY - rect.top - center

    return angleToMinutes(x + center, y + center, center, center, WORKDAY_START, WORKDAY_HOURS)
  }

  // Handle arc click/drag start
  const handleArcMouseDown = (
    e: React.MouseEvent,
    sessionId: string,
    edge: 'start' | 'end' | 'move',
  ) => {
    e.preventDefault()
    e.stopPropagation()

    const session = displaySessions.find(s => s.id === sessionId)
    if (!session) return

    const minutes = getMinutesFromMouse(e)

    dragDidMoveRef.current = false
    setDragState({
      sessionId,
      edge,
      initialAngle: minutes,
      initialStartMinutes: session.startMinutes,
      initialEndMinutes: session.endMinutes,
    })

    onSessionSelect(sessionId)
  }

  // Handle clock face press to start creating a new session.
  // The gesture is press (anchor) → drag (rubber band) → release (commit),
  // so creation is wired to mousedown — never to click, which fires on
  // release and would leave the rubber band armed after the gesture ended.
  const handleClockFaceMouseDown = (e: React.MouseEvent): void => {
    // Check if pressing on empty space
    const target = e.target as Element
    if (!target.classList.contains('clock-face')) return

    e.preventDefault()
    const minutes = roundToQuarter(getMinutesFromMouse(e))
    setCreatingSession({
      startMinutes: minutes,
      currentMinutes: minutes,
    })
  }

  // Handle drag and creation
  useEffect(() => {
    // Apply the session move/resize implied by the pointer position in `e`.
    // Used for every mousemove AND for the final mouseup, so the position the
    // user releases at is exactly what persists.
    const applyDragMove = (e: MouseEvent): void => {
      if (!dragState) return
      const minutes = getMinutesFromMouse(e)
      const deltaMinutes = minutes - dragState.initialAngle

      if (dragState.edge === 'move') {
        let newStart = dragState.initialStartMinutes + deltaMinutes
        let newEnd = dragState.initialEndMinutes + deltaMinutes

        // Handle wrap-around at midnight
        if (newStart < 0) {
          newStart += 1440
          newEnd += 1440
        } else if (newEnd > 1440) {
          newStart -= 1440
          newEnd -= 1440
        }

        // Check for overlaps
        const movedSession: WorkSessionData = {
          id: dragState.sessionId,
          taskId: '',
          taskName: '',
          startMinutes: roundToQuarter(newStart % 1440),
          endMinutes: roundToQuarter(newEnd % 1440),
          type: sessions.find(s => s.id === dragState.sessionId)?.type || '',
          color: sessions.find(s => s.id === dragState.sessionId)?.color || '',
        }

        if (!checkOverlap(movedSession, displaySessions, dragState.sessionId)) {
          onSessionUpdate(
            dragState.sessionId,
            roundToQuarter(newStart % 1440),
            roundToQuarter(newEnd % 1440),
          )
        }
      } else if (dragState.edge === 'start') {
        const newStart = roundToQuarter(minutes)
        if (newStart !== dragState.initialEndMinutes) {
          const resizedSession: WorkSessionData = {
            id: dragState.sessionId,
            taskId: '',
            taskName: '',
            startMinutes: newStart,
            endMinutes: dragState.initialEndMinutes,
            type: sessions.find(s => s.id === dragState.sessionId)?.type || '',
            color: sessions.find(s => s.id === dragState.sessionId)?.color || '',
          }

          if (!checkOverlap(resizedSession, displaySessions, dragState.sessionId)) {
            onSessionUpdate(dragState.sessionId, newStart, dragState.initialEndMinutes)
          }
        }
      } else if (dragState.edge === 'end') {
        const newEnd = roundToQuarter(minutes)
        if (newEnd !== dragState.initialStartMinutes) {
          const resizedSession: WorkSessionData = {
            id: dragState.sessionId,
            taskId: '',
            taskName: '',
            startMinutes: dragState.initialStartMinutes,
            endMinutes: newEnd,
            type: sessions.find(s => s.id === dragState.sessionId)?.type || '',
            color: sessions.find(s => s.id === dragState.sessionId)?.color || '',
          }

          if (!checkOverlap(resizedSession, displaySessions, dragState.sessionId)) {
            onSessionUpdate(dragState.sessionId, dragState.initialStartMinutes, newEnd)
          }
        }
      }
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
        const releaseMinutes = roundToQuarter(getMinutesFromMouse(e))
        const range = resolveDragCreateRange(
          creatingSession.startMinutes,
          releaseMinutes,
          MIN_CREATE_DURATION_MINUTES,
        )

        if (range) {
          // Check for overlaps with existing sessions
          const newSession: WorkSessionData = {
            id: 'temp-new',
            taskId: '',
            taskName: '',
            startMinutes: range.startMinutes,
            endMinutes: range.endMinutes,
            type: '',
            color: '',
          }

          if (!checkOverlap(newSession, displaySessions)) {
            onSessionCreate(range.startMinutes, range.endMinutes)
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
        setCreatingSession({
          ...creatingSession,
          currentMinutes: roundToQuarter(getMinutesFromMouse(e)),
        })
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
  }, [dragState, creatingSession, onSessionUpdate, onSessionCreate])

  return (
    <div ref={clockContainerRef} className="circular-clock" style={{ display: 'flex', justifyContent: 'center', padding: 16, width: '100%', minHeight: 400 }}>
      <svg
        ref={svgRef}
        width={clockSize}
        height={clockSize}
        style={{ cursor: 'crosshair' }}
      >
        {/* Clock face background */}
        <circle
          className="clock-face"
          cx={center}
          cy={center}
          r={outerRadius}
          fill={ThemeColor.FillSubtle}
          stroke={ThemeColor.Border}
          strokeWidth={2}
          onMouseDown={handleClockFaceMouseDown}
        />

        {/* Inner circle */}
        <circle
          cx={center}
          cy={center}
          r={innerRadius}
          fill={ThemeColor.BgSurface}
          stroke={ThemeColor.Border}
          strokeWidth={1}
        />

        {/* Hour markers and labels for 12-hour workday */}
        {Array.from({ length: WORKDAY_HOURS + 1 }, (_, i) => {
          const hour = WORKDAY_START + i
          const angle = (i * 30 - 90) * (Math.PI / 180) // 30 degrees per hour
          const isMainHour = i % 3 === 0 // Show every 3 hours
          const markerRadius = isMainHour ? outerRadius : outerRadius - 5
          const x1 = center + (outerRadius - 10) * Math.cos(angle)
          const y1 = center + (outerRadius - 10) * Math.sin(angle)
          const x2 = center + markerRadius * Math.cos(angle)
          const y2 = center + markerRadius * Math.sin(angle)

          const labelX = center + hourLabelRadius * Math.cos(angle)
          const labelY = center + hourLabelRadius * Math.sin(angle)

          // Check if this is a circadian peak or dip
          const isCircadianPoint = hour === morningPeak || hour === afternoonDip || hour === eveningPeak

          return (
            <g key={hour}>
              {/* Hour marker */}
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={isCircadianPoint ? ThemeColor.Primary : ThemeColor.BorderEmphasis}
                strokeWidth={isMainHour ? 2 : 1}
              />

              {/* Hour label - only show every other hour on mobile */}
              {isMainHour && (!isMobile || hour % 2 === 0) && (
                <text
                  x={labelX}
                  y={labelY + 4}
                  textAnchor="middle"
                  fontSize={fontSize.hours}
                  fill={isCircadianPoint ? ThemeColor.Primary : ThemeColor.TextSecondary}
                  fontWeight="bold"
                >
                  {hour > 12 ? hour - 12 : hour}
                  {!isMobile && (hour >= 12 ? 'pm' : 'am')}
                </text>
              )}
            </g>
          )
        })}

        {/* Circadian rhythm indicators */}
        {(() => {
          const currentHour = currentTime.getHours()
          let energyLevel = 'Normal'
          let energyColor = ThemeColor.TextTertiary

          // Determine energy level based on proximity to peaks/dips
          const hourDiff = (a: number, b: number) => {
            const diff = Math.abs(a - b)
            return Math.min(diff, 24 - diff)
          }

          if (hourDiff(currentHour, morningPeak) <= 1 || hourDiff(currentHour, eveningPeak) <= 1) {
            energyLevel = 'Peak Focus'
            energyColor = ThemeColor.Primary
          } else if (hourDiff(currentHour, afternoonDip) <= 1) {
            energyLevel = 'Low Energy'
            energyColor = ThemeColor.Warning
          } else if (hourDiff(currentHour, wakeTimeHour) <= 1) {
            energyLevel = 'Waking Up'
            energyColor = ThemeColor.Success
          } else if (hourDiff(currentHour, bedtimeHour) <= 1) {
            energyLevel = 'Winding Down'
            energyColor = ThemeColor.AccentPurple
          }

          return (
            <text
              x={center}
              y={center}
              textAnchor="middle"
              fontSize={fontSize.labels}
              fill={energyColor}
              fontWeight="500"
            >
              {energyLevel}
            </text>
          )
        })()}

        {/* Work sessions as arcs */}
        {displaySessions.map(session => {
          const isSelected = session.id === selectedSessionId
          const isHovered = session.id === hoveredSession
          const isCollapsed = session.isCollapsed || false

          // Use consistent arc radii for all sessions
          const arcInnerRadius = innerRadius
          const arcOuterRadius = outerRadius

          const path = generateArcPath(
            session.startMinutes,
            session.endMinutes,
            arcInnerRadius,
            arcOuterRadius,
            center,
            center,
            WORKDAY_START,
            WORKDAY_HOURS,
          )

          return (
            <g key={session.id}>
              {/* Main arc */}
              <Tooltip
                content={
                  <div>
                    <div>{session.taskName}</div>
                    {session.stepName && <div>{session.stepName}</div>}
                    {isCollapsed && session.notes && <div style={{ fontSize: '0.9em', opacity: 0.8 }}>{session.notes}</div>}
                    <div>
                      {minutesToTime(session.startMinutes)} - {minutesToTime(session.endMinutes)}
                    </div>
                    <div>{session.endMinutes - session.startMinutes} minutes</div>
                  </div>
                }
              >
                <path
                  d={path}
                  fill={session.color + (isSelected ? '44' : '33')}
                  stroke={session.color}
                  strokeWidth={isSelected ? 5 : isHovered ? 4 : 3}  // Increased from 3:2 to 5:4:3
                  strokeDasharray={isCollapsed ? '4 2' : undefined}
                  style={{
                    cursor: 'move',
                    filter: isHovered ? 'brightness(1.1)' : undefined,
                    transition: 'filter 0.2s',
                  }}
                  onMouseDown={(e) => handleArcMouseDown(e, session.id, 'move')}
                  onMouseEnter={() => setHoveredSession(session.id)}
                  onMouseLeave={() => setHoveredSession(null)}
                  onClick={(e) => {
                    e.stopPropagation()
                    onSessionSelect(session.id)
                  }}
                />
              </Tooltip>

              {/* Drag handles at edges */}
              {isSelected && (
                <>
                  {/* Start handle - use the same angle calculation as minutesToAngle */}
                  <circle
                    cx={center + ((arcInnerRadius + arcOuterRadius) / 2) * Math.cos(minutesToAngle(session.startMinutes) * Math.PI / 180)}
                    cy={center + ((arcInnerRadius + arcOuterRadius) / 2) * Math.sin(minutesToAngle(session.startMinutes) * Math.PI / 180)}
                    r={10}  // Increased from 6 to 10
                    fill={ThemeColor.BgSurface}
                    stroke={session.color}
                    strokeWidth={3}  // Increased from 2 to 3
                    style={{ cursor: 'ew-resize' }}
                    onMouseDown={(e) => handleArcMouseDown(e, session.id, 'start')}
                  />

                  {/* End handle - use the same angle calculation as minutesToAngle */}
                  <circle
                    cx={center + ((arcInnerRadius + arcOuterRadius) / 2) * Math.cos(minutesToAngle(session.endMinutes) * Math.PI / 180)}
                    cy={center + ((arcInnerRadius + arcOuterRadius) / 2) * Math.sin(minutesToAngle(session.endMinutes) * Math.PI / 180)}
                    r={10}  // Increased from 6 to 10
                    fill={ThemeColor.BgSurface}
                    stroke={session.color}
                    strokeWidth={3}  // Increased from 2 to 3
                    style={{ cursor: 'ew-resize' }}
                    onMouseDown={(e) => handleArcMouseDown(e, session.id, 'end')}
                  />
                </>
              )}
            </g>
          )
        })}

        {/* Meetings as arcs on outer ring */}
        {meetings.map((meeting) => {
          // Convert HH:MM to minutes using shared utility
          const [startH, startM] = parseTimeString(meeting.startTime)
          const [endH, endM] = parseTimeString(meeting.endTime)
          const startMinutes = startH * 60 + startM
          const endMinutes = endH * 60 + endM

          // Color based on meeting type (same as SwimLaneTimeline)
          const color = meeting.type === MeetingType.Meeting ? ThemeColor.AccentPurple :
                        meeting.type === MeetingType.Break ? ThemeColor.AccentCyan :
                        meeting.type === MeetingType.Personal ? ThemeColor.Success : ThemeColor.TextTertiary

          const path = generateArcPath(
            startMinutes,
            endMinutes,
            outerRadius + 5,    // Slightly outside work sessions
            outerRadius + 18,   // Thin ring
            center,
            center,
            WORKDAY_START,
            WORKDAY_HOURS,
          )

          return (
            <Tooltip
              key={meeting.id}
              content={
                <div>
                  <div style={{ fontWeight: 'bold' }}>{meeting.name}</div>
                  <div>{meeting.startTime} - {meeting.endTime}</div>
                  <div style={{ opacity: 0.8, fontSize: '0.9em' }}>{meeting.type}</div>
                </div>
              }
            >
              <path
                d={path}
                fill={withAlpha(color, 20)}
                stroke={color}
                strokeWidth={2}
                strokeDasharray="4 2"
                style={{ cursor: 'default' }}
              />
            </Tooltip>
          )
        })}

        {/* Creating session preview */}
        {creatingSession && (
          <path
            d={generateArcPath(
              Math.min(creatingSession.startMinutes, creatingSession.currentMinutes),
              Math.max(creatingSession.startMinutes, creatingSession.currentMinutes),
              innerRadius,
              outerRadius,
              center,
              center,
              WORKDAY_START,
              WORKDAY_HOURS,
            )}
            fill={withAlpha(ThemeColor.Primary, 13)}
            stroke={ThemeColor.Primary}
            strokeWidth={2}
            strokeDasharray="4 2"
            pointerEvents="none"
          />
        )}

        {/* Current time indicator - only show during workday */}
        {currentMinutes >= WORKDAY_START * 60 && currentMinutes <= WORKDAY_END * 60 && (
          <line
            x1={center}
            y1={center}
            x2={center + (outerRadius - 20) * Math.cos(minutesToAngle(currentMinutes) * Math.PI / 180)}
            y2={center + (outerRadius - 20) * Math.sin(minutesToAngle(currentMinutes) * Math.PI / 180)}
            stroke={ThemeColor.Danger}
            strokeWidth={2}
            strokeLinecap="round"
          />
        )}

        {/* Center dot */}
        <circle
          cx={center}
          cy={center}
          r={4}
          fill={ThemeColor.Danger}
        />

        {/* Current time text */}
        <text
          x={center}
          y={center + 50}
          textAnchor="middle"
          fontSize={fontSize.hours}
          fill={ThemeColor.TextPrimary}
          fontWeight="bold"
        >
          {currentTime.toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          })}
        </text>
      </svg>
    </div>
  )
}
