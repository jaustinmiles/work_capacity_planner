/**
 * PomodoroTimer — Circular countdown timer widget with idle start state
 *
 * Three states:
 * 1. **Idle** — No active cycle. Shows a "Start Pomodoro" button.
 * 2. **Active (no task)** — Cycle running, no task started yet. Timer + hint.
 * 3. **Active (with task)** — Cycle running with linked task. Timer + task name.
 *
 * Reads reactive state from usePomodoroTimer() — re-renders every second
 * via the store's tick engine (no local setInterval needed).
 */

import { useState } from 'react'
import { Space, Button, Tag, Typography, Progress } from '@arco-design/web-react'
import { IconPause, IconPlayArrow, IconSkipNext, IconClose } from '@arco-design/web-react/icon'
import { PomodoroPhase, PomodoroPromptType } from '@shared/enums'
import { formatPomodoroTime } from '@shared/pomodoro-types'
import { usePomodoroStore, usePomodoroTimer, usePomodoroSettings } from '../../store/usePomodoroStore'
import { BreakActivityModal } from './BreakActivityModal'
import { NextTaskModal } from './NextTaskModal'
import { logger } from '@/logger'
import { ThemeColor } from '../../theme/theme-tokens'

const { Text } = Typography

interface PhaseStyle {
  label: string
  color: ThemeColor
  bgColor: ThemeColor
  borderColor: ThemeColor
}

const DEFAULT_PHASE_STYLE: PhaseStyle = { label: 'Work', color: ThemeColor.Primary, bgColor: ThemeColor.PrimaryLight, borderColor: ThemeColor.PrimaryLightBorder }

const PHASE_CONFIG: Record<string, PhaseStyle> = {
  [PomodoroPhase.Work]: DEFAULT_PHASE_STYLE,
  [PomodoroPhase.ShortBreak]: { label: 'Short Break', color: ThemeColor.Success, bgColor: ThemeColor.SuccessLight, borderColor: ThemeColor.SuccessLightBorder },
  [PomodoroPhase.LongBreak]: { label: 'Long Break', color: ThemeColor.AccentPurple, bgColor: ThemeColor.AccentPurpleLight, borderColor: ThemeColor.AccentPurpleBorder },
  [PomodoroPhase.Paused]: { label: 'Paused', color: ThemeColor.Warning, bgColor: ThemeColor.WarningLight, borderColor: ThemeColor.WarningLightBorder },
  [PomodoroPhase.Completed]: { label: 'Completed', color: ThemeColor.TextTertiary, bgColor: ThemeColor.FillSubtle, borderColor: ThemeColor.BorderStrong },
}

const IDLE_STYLE: PhaseStyle = { label: 'Pomodoro', color: ThemeColor.Danger, bgColor: ThemeColor.DangerLight, borderColor: ThemeColor.DangerLightBorder }

export function PomodoroTimer() {
  const timerState = usePomodoroTimer()
  const settings = usePomodoroSettings()
  const startPomodoro = usePomodoroStore((s) => s.startPomodoro)
  const pauseCycle = usePomodoroStore((s) => s.pauseCycle)
  const resumeCycle = usePomodoroStore((s) => s.resumeCycle)
  const endCycle = usePomodoroStore((s) => s.endCycle)
  const dismissPrompt = usePomodoroStore((s) => s.dismissPrompt)
  const transitionToBreak = usePomodoroStore((s) => s.transitionToBreak)
  const pendingPrompt = usePomodoroStore((s) => s.pendingPrompt)
  const [isStarting, setIsStarting] = useState(false)

  // ── Idle state: no active cycle ──
  if (!timerState.currentCycleId) {
    const handleStart = async (): Promise<void> => {
      try {
        setIsStarting(true)
        await startPomodoro()
      } catch (error) {
        logger.ui.error('Failed to start Pomodoro', {
          error: error instanceof Error ? error.message : String(error),
        })
      } finally {
        setIsStarting(false)
      }
    }

    return (
      <div
        style={{
          background: IDLE_STYLE.bgColor,
          border: `1px solid ${IDLE_STYLE.borderColor}`,
          borderRadius: 8,
          padding: '12px 16px',
        }}
      >
        <Button
          long
          type="primary"
          style={{ background: IDLE_STYLE.color, borderColor: IDLE_STYLE.color }}
          loading={isStarting}
          onClick={handleStart}
        >
          🍅 Start Pomodoro
        </Button>
      </div>
    )
  }

  // ── Active state ──
  const phase = PHASE_CONFIG[timerState.currentPhase] ?? DEFAULT_PHASE_STYLE
  const progressPercent = timerState.totalSeconds > 0
    ? Math.round((1 - timerState.remainingSeconds / timerState.totalSeconds) * 100)
    : 0

  const handlePauseResume = async (): Promise<void> => {
    if (timerState.currentPhase === PomodoroPhase.Paused) {
      await resumeCycle()
    } else {
      await pauseCycle()
    }
  }

  const handleSkip = (): void => {
    dismissPrompt()
    usePomodoroStore.getState()._onTimerExpired()
  }

  const hasTask = !!timerState.currentTaskName
  const isWorkPhase = timerState.currentPhase === PomodoroPhase.Work

  // Show "Start Break" whenever work phase is expired — whether or not the break prompt modal is showing
  const needsBreakStart = isWorkPhase && !timerState.isActive && timerState.remainingSeconds === 0

  return (
    <div
      style={{
        background: phase.bgColor,
        border: `1px solid ${phase.borderColor}`,
        borderRadius: 8,
        padding: '12px 16px',
      }}
    >
      <Space direction="vertical" style={{ width: '100%' }} size="small">
        {/* Phase label + cycle indicator */}
        <Space style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space>
            <Tag color={phase.color} style={{ fontWeight: 600 }}>🍅 {phase.label}</Tag>
            <Text type="secondary" style={{ fontSize: 12 }}>
              Cycle {timerState.cycleNumber} of {settings.cyclesBeforeLongBreak}
            </Text>
          </Space>
          {hasTask && (
            <Text style={{ fontSize: 13, fontWeight: 500 }} ellipsis>
              {timerState.currentTaskName}
            </Text>
          )}
        </Space>

        {/* Hint when work phase active but no task started yet */}
        {isWorkPhase && !hasTask && !needsBreakStart && (
          <Text type="secondary" style={{ fontSize: 12, fontStyle: 'italic' }}>
            Start any task to link it to this cycle
          </Text>
        )}

        {/* Start Break button — shown when break prompt was dismissed */}
        {needsBreakStart && (
          <Button
            long
            type="primary"
            style={{ background: ThemeColor.Success, borderColor: ThemeColor.Success }}
            onClick={() => transitionToBreak()}
          >
            Start Break ({settings.shortBreakMinutes} min)
          </Button>
        )}

        {/* Timer display + progress */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Progress
            type="circle"
            percent={progressPercent}
            size="small"
            style={{ width: 48, height: 48 }}
            color={phase.color}
            formatText={() => ''}
          />
          <Text style={{ fontSize: 28, fontWeight: 700, fontFamily: 'monospace', color: phase.color }}>
            {formatPomodoroTime(timerState.remainingSeconds)}
          </Text>

          {/* Controls */}
          <Space style={{ marginLeft: 'auto' }}>
            {timerState.isActive || timerState.currentPhase === PomodoroPhase.Paused ? (
              <Button
                shape="circle"
                size="small"
                icon={timerState.currentPhase === PomodoroPhase.Paused ? <IconPlayArrow /> : <IconPause />}
                onClick={handlePauseResume}
              />
            ) : null}
            {timerState.isActive && (
              <Button
                shape="circle"
                size="small"
                icon={<IconSkipNext />}
                onClick={handleSkip}
              />
            )}
            <Button
              shape="circle"
              size="small"
              status="danger"
              icon={<IconClose />}
              onClick={endCycle}
            />
          </Space>
        </div>
      </Space>

      {/* Pomodoro modals — mounted here for global visibility (any tab) */}
      <BreakActivityModal
        visible={pendingPrompt === PomodoroPromptType.BreakActivity}
        onClose={() => dismissPrompt()}
      />
      <NextTaskModal
        visible={pendingPrompt === PomodoroPromptType.NextTask}
        onClose={() => dismissPrompt()}
      />
    </div>
  )
}
