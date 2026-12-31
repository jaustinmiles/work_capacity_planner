/**
 * Modern metrics display panel for schedule visualization
 * Provides an elegant, informative view of scheduling metrics
 */

import React from 'react'
import { Card, Grid, Progress, Tooltip, Tag, Space } from '@arco-design/web-react'
import {
  IconClockCircle,
  IconCalendar,
  IconThunderbolt,
  IconFire,
  IconCheckCircle,
  IconExclamationCircle,
  IconInfoCircle,
} from '@arco-design/web-react/icon'
import { SchedulingMetrics } from '../../../shared/unified-scheduler'
import {
  getUtilizationDescription,
  getDeadlineRiskDescription,
} from '../../../shared/scheduler-metrics'
import { getCurrentTime } from '../../../shared/time-provider'
import { calculateRemainingWaitTime, formatCountdown } from '../../../shared/time-utils'
import { useSortedUserTaskTypes } from '../../store/useUserTaskTypeStore'
import './ScheduleMetricsPanel.css'
import { ThemeColor, withAlpha } from '../../theme/theme-tokens'

const { Row, Col } = Grid

interface WaitingItem {
  id: string
  name: string
  startTime?: Date
  endTime?: Date
  duration: number
}

interface ScheduleMetricsPanelProps {
  metrics: SchedulingMetrics | null
  scheduledCount: number
  unscheduledCount: number
  waitingItems?: WaitingItem[]
  sequencedTasks?: any[]
  currentTime?: Date
  className?: string
}

/**
 * Work Hours Metric - displays dynamic type breakdown
 */
const WorkHoursMetric: React.FC<{ metrics: SchedulingMetrics }> = ({ metrics }) => {
  const userTypes = useSortedUserTaskTypes()
  const hoursByType = metrics.hoursByType || {}
  const totalHours = Object.values(hoursByType).reduce((sum, h) => sum + h, 0)

  // Get display info for each type
  const typeBreakdown = Object.entries(hoursByType)
    .filter(([, hours]) => hours > 0)
    .map(([typeId, hours]) => {
      const userType = userTypes.find(t => t.id === typeId)
      return {
        typeId,
        hours,
        name: userType?.name || 'Unknown',
        color: userType?.color || '#8c8c8c',
        emoji: userType?.emoji,
      }
    })
    .slice(0, 3) // Show max 3 types in the breakdown

  return (
    <div className="metric-card">
      <div className="metric-icon" style={{ backgroundColor: ThemeColor.PrimaryLight }}>
        <IconClockCircle style={{ color: ThemeColor.Primary, fontSize: 24 }} />
      </div>
      <div className="metric-content">
        <div className="metric-title">Total Work</div>
        <div className="metric-value">{Math.round(totalHours)}h</div>
        <div className="metric-breakdown">
          <Space size={4} wrap>
            {typeBreakdown.map(({ typeId, hours, name, color, emoji }) => (
              <Tag key={typeId} color={color} size="small">
                {emoji && `${emoji} `}{Math.round(hours)}h {name.toLowerCase()}
              </Tag>
            ))}
            {typeBreakdown.length === 0 && (
              <Tag color="gray" size="small">No work scheduled</Tag>
            )}
          </Space>
        </div>
      </div>
    </div>
  )
}

export const ScheduleMetricsPanel: React.FC<ScheduleMetricsPanelProps> = ({
  metrics,
  scheduledCount,
  unscheduledCount,
  waitingItems = [],
  sequencedTasks = [],
  currentTime = new Date(),
  className,
}) => {
  if (!metrics) {
    return (
      <Card className={`schedule-metrics-panel ${className || ''}`}>
        <div className="metrics-loading">
          <IconInfoCircle style={{ fontSize: 48, color: ThemeColor.TextTertiary }} />
          <p>No metrics available</p>
        </div>
      </Card>
    )
  }

  const totalItems = scheduledCount + unscheduledCount
  const completionRate = totalItems > 0 ? (scheduledCount / totalItems) * 100 : 100
  const utilization = metrics.averageUtilization || 0
  const utilizationInfo = getUtilizationDescription(utilization)
  const riskInfo = getDeadlineRiskDescription(metrics.deadlineRiskScore || 0)

  // Format completion date
  const completionDate = metrics.projectedCompletionDate
    ? new Date(metrics.projectedCompletionDate)
    : null
  const daysUntilCompletion = completionDate
    ? Math.ceil((completionDate.getTime() - getCurrentTime().getTime()) / (1000 * 60 * 60 * 24))
    : 0

  return (
    <Card className={`schedule-metrics-panel ${className || ''}`}>
      {/* Header with completion stats */}
      <div className="metrics-header">
        <Row gutter={24} align="center">
          <Col span={12}>
            <div className="metric-stat">
              <div className="stat-value">
                <span className="value-number">{scheduledCount}</span>
                <span className="value-suffix">/{totalItems}</span>
              </div>
              <div className="stat-label">Tasks Scheduled</div>
              <Progress
                percent={completionRate}
                size="small"
                showText={false}
                color={completionRate === 100 ? ThemeColor.Success : ThemeColor.Primary}
                style={{ marginTop: 8 }}
              />
            </div>
          </Col>
          <Col span={12}>
            <div className="metric-stat">
              <div className="stat-value">
                <IconCalendar style={{ marginRight: 8 }} />
                <span className="value-number">{daysUntilCompletion}</span>
                <span className="value-suffix">days</span>
              </div>
              <div className="stat-label">Until Completion</div>
              {completionDate && (
                <Tag color="arcoblue" style={{ marginTop: 8 }}>
                  {completionDate.toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </Tag>
              )}
            </div>
          </Col>
        </Row>
      </div>

      {/* Key Metrics Grid */}
      <div className="metrics-grid">
        <Row gutter={[16, 16]}>
          {/* Utilization Metric */}
          <Col xs={24} sm={12} lg={6}>
            <div className="metric-card">
              <div className="metric-icon" style={{ backgroundColor: withAlpha(utilizationInfo.color, 8) }}>
                <IconThunderbolt style={{ color: utilizationInfo.color, fontSize: 24 }} />
              </div>
              <div className="metric-content">
                <div className="metric-title">Utilization</div>
                <div className="metric-value" style={{ color: utilizationInfo.color }}>
                  {Math.round(utilization * 100)}%
                </div>
                <div className="metric-label">{utilizationInfo.label}</div>
                <Tooltip content={utilizationInfo.description}>
                  <IconInfoCircle
                    style={{
                      position: 'absolute',
                      top: 8,
                      right: 8,
                      color: ThemeColor.TextTertiary,
                      cursor: 'pointer',
                    }}
                  />
                </Tooltip>
              </div>
              <Progress
                percent={utilization * 100}
                size="small"
                showText={false}
                color={utilizationInfo.color}
                style={{ position: 'absolute', bottom: 0, left: 0, right: 0 }}
              />
            </div>
          </Col>

          {/* Deadline Risk Metric */}
          <Col xs={24} sm={12} lg={6}>
            <div className="metric-card">
              <div className="metric-icon" style={{ backgroundColor: withAlpha(riskInfo.color, 8) }}>
                {riskInfo.icon === '🚨' ? (
                  <IconExclamationCircle style={{ color: riskInfo.color, fontSize: 24 }} />
                ) : (
                  <IconCheckCircle style={{ color: riskInfo.color, fontSize: 24 }} />
                )}
              </div>
              <div className="metric-content">
                <div className="metric-title">Deadline Risk</div>
                <div className="metric-value" style={{ color: riskInfo.color }}>
                  {riskInfo.label}
                </div>
                {(metrics.deadlinesMissed ?? 0) > 0 && (
                  <div className="metric-label">{metrics.deadlinesMissed} at risk</div>
                )}
                <Tooltip content={riskInfo.description}>
                  <IconInfoCircle
                    style={{
                      position: 'absolute',
                      top: 8,
                      right: 8,
                      color: ThemeColor.TextTertiary,
                      cursor: 'pointer',
                    }}
                  />
                </Tooltip>
              </div>
              <Progress
                percent={(metrics.deadlineRiskScore || 0) * 100}
                size="small"
                showText={false}
                color={riskInfo.color}
                style={{ position: 'absolute', bottom: 0, left: 0, right: 0 }}
              />
            </div>
          </Col>

          {/* Work Hours Metric */}
          <Col xs={24} sm={12} lg={6}>
            <WorkHoursMetric metrics={metrics} />
          </Col>

          {/* Priority Metric */}
          <Col xs={24} sm={12} lg={6}>
            <div className="metric-card">
              <div className="metric-icon" style={{ backgroundColor: ThemeColor.WarningLight }}>
                <IconFire style={{ color: ThemeColor.Warning, fontSize: 24 }} />
              </div>
              <div className="metric-content">
                <div className="metric-title">Avg Priority</div>
                <div className="metric-value">
                  {Math.round(metrics.averagePriority || 0)}
                </div>
                <div className="metric-label">
                  {(metrics.averagePriority ?? 0) >= 70
                    ? 'High Priority'
                    : (metrics.averagePriority ?? 0) >= 40
                    ? 'Medium Priority'
                    : 'Low Priority'}
                </div>
              </div>
            </div>
          </Col>
        </Row>
      </div>

      {/* Peak Utilization Warning */}
      {(metrics.peakUtilization ?? 0) > 0.9 && (
        <div className="metrics-warning">
          <IconExclamationCircle style={{ marginRight: 8 }} />
          <span>
            Peak utilization reaches {Math.round((metrics.peakUtilization ?? 0) * 100)}% -
            consider redistributing tasks for better balance
          </span>
        </div>
      )}

      {/* Unscheduled Items Warning */}
      {unscheduledCount > 0 && (
        <div className="metrics-info">
          <IconInfoCircle style={{ marginRight: 8 }} />
          <span>
            {unscheduledCount} items couldn&apos;t be scheduled due to capacity or dependency constraints
          </span>
        </div>
      )}

      {/* Waiting Tasks with Countdown Timers */}
      {waitingItems.length > 0 && (
        <div className="metrics-waiting" style={{ marginTop: 16, padding: '12px', background: ThemeColor.WarningLight, borderRadius: '8px' }}>
          <div style={{ marginBottom: 8, fontWeight: 600, color: ThemeColor.Warning }}>
            <IconClockCircle style={{ marginRight: 8 }} />
            Async Wait Periods
          </div>
          <Space direction="vertical" size="small" style={{ width: '100%' }}>
            {waitingItems.map(item => {
              // Extract the step name and find actual step for completion time
              const stepName = item.name.replace('⏳ Waiting: ', '').replace('⏳ Wait: ', '')
              const parentStepId = item.id.replace('-wait', '')
              const parentStep = sequencedTasks.flatMap((t: any) => t.steps).find((s: any) => s.id === parentStepId)

              // Only show timer if step is actually completed/waiting with completedAt
              let remainingMinutes = 0
              let countdownText = 'Waiting...'

              if (parentStep?.completedAt && parentStep?.asyncWaitTime) {
                // Use actual completion time, not scheduled time
                remainingMinutes = calculateRemainingWaitTime(
                  new Date(parentStep.completedAt),
                  parentStep.asyncWaitTime,
                  currentTime,
                )
                countdownText = remainingMinutes > 0 ? formatCountdown(remainingMinutes) : 'Complete'
              } else {
                // Step not completed yet - don't show in this panel
                return null
              }

              return (
                <div key={item.id} style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '8px 12px',
                  background: ThemeColor.BgSurface,
                  borderRadius: '6px',
                  border: `1px solid ${ThemeColor.WarningLightBorder}`,
                }}>
                  <span style={{ color: ThemeColor.TextSecondary }}>{stepName}</span>
                  <Tag
                    color={remainingMinutes <= 0 ? 'green' : 'orange'}
                    size="small"
                    icon={remainingMinutes <= 0 ? <IconCheckCircle /> : <IconClockCircle />}
                  >
                    {countdownText}
                  </Tag>
                </div>
              )
            })}
          </Space>
        </div>
      )}
    </Card>
  )
}

export default ScheduleMetricsPanel
