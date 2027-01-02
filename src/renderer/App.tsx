import { useState, useEffect, useMemo, useCallback } from 'react'
import { Layout, Typography, ConfigProvider, Button, Space, Badge, Spin, Alert, Popconfirm, Tabs, Modal, Dropdown, Menu } from '@arco-design/web-react'
import { IconApps, IconCalendar, IconList, IconBranch, IconSchedule, IconDelete, IconUserGroup, IconClockCircle, IconMenuFold, IconMenuUnfold, IconSettings, IconStar, IconMindMapping, IconBulb, IconBook, IconSkin, IconCheck, IconSound } from '@arco-design/web-react/icon'
import { FloatingChatButton, FloatingSidebarButton, SkinOrnamentDefs } from './components/layout'
import { MOBILE_LAYOUT } from '@shared/constants'
import enUS from '@arco-design/web-react/es/locale/en-US'
import { Message } from './components/common/Message'
import { ErrorBoundary } from './components/common/ErrorBoundary'
import { ResponsiveProvider, useResponsive } from './providers/ResponsiveProvider'
import { TaskList } from './components/tasks/TaskList'
import { TaskForm } from './components/tasks/TaskForm'
import { SequencedTaskForm } from './components/tasks/SequencedTaskForm'
import { SequencedTaskView } from './components/tasks/SequencedTaskView'
import { EisenhowerMatrix } from './components/tasks/EisenhowerMatrix'
import { WeeklyCalendar } from './components/calendar/WeeklyCalendar'
import { GanttChart } from './components/timeline/GanttChart'
import { ChatSidebar } from './components/chat/ChatSidebar'
import { useConversationStore } from './store/useConversationStore'
import { TaskCreationFlow } from './components/ai/TaskCreationFlow'
// VoiceAmendmentModal removed - voice functionality now integrated into ChatView
import { WorkStatusWidget } from './components/status/WorkStatusWidget'
import { WorkScheduleModal } from './components/settings/WorkScheduleModal'
import { MultiDayScheduleEditor } from './components/settings/MultiDayScheduleEditor'
import { SessionManager } from './components/session/SessionManager'
import { TaskTypeManager } from './components/settings/TaskTypeManager'
import { SchedulingSettings } from './components/settings/SchedulingSettings'
import { WorkLoggerDual } from './components/work-logger/WorkLoggerDual'
import { RankingView } from './components/ranking/RankingView'
import { SprintBoard } from './components/sprint/SprintBoard'
import { EndeavorList } from './components/endeavors/EndeavorList'
import { EndeavorDetail } from './components/endeavors/EndeavorDetail'
import { EndeavorGraphView } from './components/endeavors/graph/EndeavorGraphView'
import { DeepWorkBoardView } from './components/deep-work/DeepWorkBoardView'
import { JournalView } from './components/journal/JournalView'
import { TimerTab } from './components/timers/TimerTab'
import { useTimerStore } from './store/useTimerStore'
import { usePomodoroStore } from './store/usePomodoroStore'
import { MemoryPanel } from './components/memory/MemoryPanel'
import { DecisionView } from './components/decision/DecisionView'
import { DevTools } from './components/dev/DevTools'
import { TimeSinkManager } from './components/time-sinks/TimeSinkManager'
import { TimeSinkLogger } from './components/time-sinks/TimeSinkLogger'
import { useTaskStore } from './store/useTaskStore'
import { useWorkPatternStore } from './store/useWorkPatternStore'
import { useEndeavorStore } from './store/useEndeavorStore'
import { useTimeSinkStore } from './store/useTimeSinkStore'
import { useScheduleSnapshotStore } from './store/useScheduleSnapshotStore'
import { useUserTaskTypeStore } from './store/useUserTaskTypeStore'
import { useDeepWorkBoardStore } from './store/useDeepWorkBoardStore'
import { useSchedulerStore } from './store/useSchedulerStore'
import { connectStores } from './store/storeConnector'
import { getDatabase } from './services/database'
import { logger } from '@/logger'
import { ThemeColor, ThemeShadow } from './theme/theme-tokens'
import { useApplySkin, useLexicon, useSkinFeature, useSoundOnChange } from './hooks/useSkinTheme'
import { LexiconTerm } from './theme/lexicon'
import { OrnamentClass, SKIN_CONFIG, SKIN_ORDER, SkinFeature } from './theme/skins'
import { SkinSound } from './theme/skin-sounds'
import { useLayoutStore } from './store/useLayoutStore'


const { Header, Sider, Content } = Layout
const { Title } = Typography

import { TaskStatus, StepStatus, ViewType, SkinId } from '@shared/enums'

interface ExtractedTask {
  name: string
  description: string
  estimatedDuration: number
  importance: number
  urgency: number
  type: string
  needsMoreInfo?: boolean
}

function AppContent() {
  // Initialize stores and connections
  useEffect(() => {
    logger.system.info('Initializing reactive stores', {}, 'app-init')

    // Connect stores for reactive updates
    const disconnectStores = connectStores()

    // Initialize stores asynchronously AFTER session is ensured
    // Using async IIFE since useEffect can't be async directly
    const initializeStores = async () => {
      try {
        // CRITICAL: Ensure session is set before loading any session-scoped data
        const db = getDatabase()
        await db.ensureSession()

        // Initialize work patterns
        await useWorkPatternStore.getState().loadWorkPatterns()

        // Initialize endeavor dependencies (cross-workflow hard blocks feed the scheduler)
        await useEndeavorStore.getState().loadAllDependencies()

        // Initialize time sinks
        await useTimeSinkStore.getState().loadSinks()

        // Initialize schedule snapshots (for frozen schedule persistence)
        // Important: await this to ensure snapshots are loaded before user interaction
        await useScheduleSnapshotStore.getState().loadSnapshots()

        // Initialize user task types (needed for task type display)
        await useUserTaskTypeStore.getState().loadTypes()

        // Initialize Pomodoro (restores active cycle if app was refreshed mid-pomodoro)
        await usePomodoroStore.getState().initialize()

        // Initialize timers (loads active timers, catches up expired ones)
        await useTimerStore.getState().initialize()

        logger.system.info('All stores initialized successfully', {}, 'app-init')
      } catch (error) {
        logger.system.error('Failed to initialize stores', {
          error: error instanceof Error ? error.message : String(error),
        }, 'app-init-error')
      }
    }

    initializeStores()

    logger.system.info('Application initialized', {
      environment: process.env.NODE_ENV,
      timestamp: new Date().toISOString(),
    }, 'app-init')

    // Set up listener for main process logs
    if (window.electronAPI?.onMainLog) {
      window.electronAPI.onMainLog((entry: any) => {
        // Forward main process logs to logger
        const message = `[Main/${entry.scope || 'System'}] ${entry.message}`
        const data = entry.data || undefined

        // Map numeric levels to logger methods
        switch (entry.level) {
          case 0:
            logger.error(message, data)
            break
          case 1:
            logger.warn(message, data)
            break
          case 2:
            logger.info(message, data)
            break
          case 3:
            logger.debug(message, data)
            break
          default:
            logger.info(message, data)
        }
      })
    }

    return () => {
      disconnectStores?.()
    }
  }, [])

  // Session loading is now handled in useTaskStore.initializeData()
  // to prevent flash of default session

  const [activeView, setActiveView] = useState<ViewType>(ViewType.Timeline)
  const [taskFormVisible, setTaskFormVisible] = useState(false)
  const [sequencedTaskFormVisible, setSequencedTaskFormVisible] = useState(false)
  const [taskCreationFlowVisible, setTaskCreationFlowVisible] = useState(false)

  // Chat sidebar state from conversation store
  const { sidebarOpen, sidebarWidth, toggleSidebar } = useConversationStore()
  const [extractedTasks, setExtractedTasks] = useState<ExtractedTask[]>([])
  const [showWorkSchedule, setShowWorkSchedule] = useState(false)
  const [showSessionManager, setShowSessionManager] = useState(false)
  const [showWorkLoggerDual, setShowWorkLoggerDual] = useState(false)
  const [showDevTools, setShowDevTools] = useState(false)
  const [showTaskTypeManager, setShowTaskTypeManager] = useState(false)
  const [selectedEndeavorId, setSelectedEndeavorId] = useState<string | null>(null)
  const [endeavorViewMode, setEndeavorViewMode] = useState<'list' | 'graph'>('list')

  // Open an endeavor in the Deep Work Board and navigate to it
  const handleOpenEndeavorInWhiteboard = useCallback(async (endeavorId: string) => {
    try {
      await useDeepWorkBoardStore.getState().openFromEndeavor(endeavorId)
      setActiveView(ViewType.DeepWork)
    } catch (err) {
      logger.ui.error('Failed to open endeavor in whiteboard', {
        endeavorId,
        error: err instanceof Error ? err.message : String(err),
      }, 'endeavor-whiteboard-error')
    }
  }, [])

  // Graph mode and Deep Work Board need full-height container without padding/maxWidth constraints
  const isGraphMode = activeView === ViewType.Endeavors && endeavorViewMode === 'graph' && !selectedEndeavorId
  const isFullCanvasMode = isGraphMode || activeView === ViewType.DeepWork || activeView === ViewType.Ranking || activeView === ViewType.Journal

  // Responsive breakpoints
  const [screenWidth, setScreenWidth] = useState(window.innerWidth)
  const { isMobile, isCompact, isUltraWide, isSuperUltraWide } = useResponsive()
  useApplySkin()
  const lexicon = useLexicon()
  const skin = useLayoutStore((state) => state.skin)
  const setSkin = useLayoutStore((state) => state.setSkin)
  const soundEffectsEnabled = useLayoutStore((state) => state.soundEffectsEnabled)
  const setSoundEffectsEnabled = useLayoutStore((state) => state.setSoundEffectsEnabled)
  const skinMakesSound = useSkinFeature(SkinFeature.Sounds)

  // Dynamic content max-width based on screen size
  const contentMaxWidth = useMemo(() => {
    if (isSuperUltraWide) return 2800
    if (isUltraWide) return 2200
    return 1200
  }, [isUltraWide, isSuperUltraWide])

  // Sidebar collapsed state - persist to localStorage + auto-collapse on narrow screens
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    const saved = window.localStorage.getItem('sidebarCollapsed')
    const userPreference = saved === 'true'
    // Auto-collapse below 1024px unless user explicitly set it
    const shouldAutoCollapse = window.innerWidth < 1024 && saved === null
    return userPreference || shouldAutoCollapse
  })

  // Handle window resize for responsive behavior
  useEffect(() => {
    const handleResize = () => {
      const newWidth = window.innerWidth
      setScreenWidth(newWidth)

      // Auto-collapse sidebar on narrow screens (only if not user-set)
      const userSet = window.localStorage.getItem('sidebarCollapsed') !== null
      if (!userSet) {
        const shouldCollapse = newWidth < 1024
        if (shouldCollapse !== sidebarCollapsed) {
          setSidebarCollapsed(shouldCollapse)
        }
      }
    }

    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [sidebarCollapsed])

  const handleSidebarCollapse = (collapsed: boolean) => {
    setSidebarCollapsed(collapsed)
    window.localStorage.setItem('sidebarCollapsed', collapsed.toString())
  }

  const {
    tasks,
    sequencedTasks,
    addSequencedTask,
    loadSequencedTasks,
    updateSequencedTask,
    deleteSequencedTask,
    initializeData,
    isLoading,
    error,
    startWorkOnStep,
    pauseWorkOnStep,
  } = useTaskStore()

  const incompleteTasks = tasks.filter(task => !task.completed).length
  const activeWorkflows = sequencedTasks.filter(w => w.overallStatus !== 'completed').length

  // Initialize data when app starts
  useEffect(() => {
    logger.system.info('App initialization started - loading data from database', {}, 'app-data-init')

    // Ensure session is set BEFORE loading any data
    // This is critical for tRPC mode where session ID must be in headers
    const initWithSession = async () => {
      try {
        const db = getDatabase()
        const sessionId = await db.ensureSession()
        logger.system.info('Session ensured', { sessionId }, 'app-session-init')

        // Load scheduling preferences into scheduler store
        const prefs = await db.getSchedulingPreferences(sessionId)
        if (prefs) {
          useSchedulerStore.getState().setInputs({
            schedulingPreferences: {
              taskSplittingEnabled: prefs.taskSplittingEnabled,
              minimumSplitMinutes: prefs.minimumSplitMinutes,
            },
          })
        }

        // Now safe to load data
        initializeData()
      } catch (error) {
        logger.system.error('Failed to ensure session', {
          error: error instanceof Error ? error.message : String(error),
        }, 'app-session-error')
        // Still try to initialize - might work in local mode
        initializeData()
      }
    }

    initWithSession()

    // Start polling for expired wait times (separate from task completion)
    // This prevents race conditions during task completion
    const cleanupPolling = useTaskStore.getState().startExpiredWaitTimePolling()

    // Cleanup polling on unmount
    return () => {
      cleanupPolling()
    }
  }, []) // Empty dependency array - run once on mount. We omit initializeData to avoid infinite re-renders.

  // Stores now handle data refresh automatically through reactive subscriptions
  // No need for event listeners or manual refresh handlers

  useSoundOnChange(activeView, SkinSound.PageTurn)

  // Log view changes
  useEffect(() => {
    logger.ui.info('View changed', {
      view: activeView,
    }, 'view-change')
  }, [activeView])

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      // Cmd/Ctrl + Shift + D for DevTools
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === 'D') {
        e.preventDefault()
        logger.ui.debug('DevTools opened via keyboard shortcut', {}, 'devtools-shortcut')
        setShowDevTools(true)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])


  const handleTaskCreationComplete = (): void => {
    setTaskCreationFlowVisible(false)
    setExtractedTasks([])
  }

  const handleDeleteSequencedTask = async (taskId: string): Promise<void> => {
    try {
      await deleteSequencedTask(taskId)
      Message.success('Workflow deleted successfully')
    } catch (error) {
      logger.ui.error('Error deleting workflow', {
        error: error instanceof Error ? error.message : String(error),
        taskId,
      }, 'workflow-delete-error')
      Message.error('Failed to delete workflow')
    }
  }

  const handleStartWorkflow = async (id: string): Promise<void> => {
    try {
      // Find the workflow
      const workflow = sequencedTasks.find(st => st.id === id)
      if (!workflow) return

      // Find the first pending step or the current in-progress step
      let stepToStart = workflow.steps.find(step => step.status === StepStatus.InProgress)

      if (!stepToStart) {
        stepToStart = workflow.steps.find(step => step.status === StepStatus.Pending)
        if (!stepToStart) {
          Message.warning('No pending steps in this workflow')
          return
        }
      }

      // Start time tracking on the step
      startWorkOnStep(stepToStart.id, id)

      // Update the workflow status to in_progress and set the current step
      await updateSequencedTask(id, {
        overallStatus: TaskStatus.InProgress,
        currentStepId: stepToStart.id,
        steps: workflow.steps.map(step =>
          step.id === stepToStart!.id
            ? { ...step, status: StepStatus.InProgress }
            : step,
        ),
      })

      Message.success('Workflow started - time tracking active')
      logger.ui.info('Started time tracking for step', { stepName: stepToStart.name, workflowId: id }, 'workflow-step-start')
    } catch (error) {
      logger.ui.error('Failed to start workflow', {
        error: error instanceof Error ? error.message : String(error),
        workflowId: id,
      }, 'workflow-start-error')
      Message.error('Failed to start workflow')
    }
  }

  const handlePauseWorkflow = async (id: string): Promise<void> => {
    try {
      const workflow = sequencedTasks.find(st => st.id === id)
      if (!workflow) return

      // Find the current in-progress step
      const inProgressStep = workflow.steps.find(step => step.status === StepStatus.InProgress)

      // Pause time tracking if there's an active step
      if (inProgressStep) {
        await pauseWorkOnStep(inProgressStep.id)
        logger.ui.info('Paused time tracking for step', { stepName: inProgressStep.name, workflowId: id }, 'workflow-step-pause')
      }

      // Update the workflow and step statuses
      const updatedSteps = workflow.steps.map(step =>
        step.status === StepStatus.InProgress
          ? { ...step, status: StepStatus.Pending }
          : step,
      )

      await updateSequencedTask(id, {
        overallStatus: TaskStatus.NotStarted,
        currentStepId: null as any,
        steps: updatedSteps,
      })

      Message.success('Workflow paused - time logged')
    } catch (error) {
      logger.ui.error('Failed to pause workflow', {
        error: error instanceof Error ? error.message : String(error),
        workflowId: id,
      }, 'workflow-pause-error')
      Message.error('Failed to pause workflow')
    }
  }

  const handleUpdateStep = async (stepId: string, updates: any): Promise<void> => {
    try {
      await getDatabase().updateTaskStepProgress(stepId, updates)
      // Refresh the sequenced tasks to show updated status
      await loadSequencedTasks()
      Message.success('Step updated successfully')
    } catch (error) {
      logger.ui.error('Failed to update step', {
        error: error instanceof Error ? error.message : String(error),
        stepId,
      }, 'step-update-error')
      Message.error('Failed to update step')
    }
  }

  const handleResetWorkflow = async (id: string): Promise<void> => {
    try {
      const workflow = sequencedTasks.find(st => st.id === id)
      if (!workflow) return

      // Reset all steps to pending
      const resetSteps = workflow.steps.map(step => ({
        id: step.id,
        taskId: step.taskId,
        name: step.name,
        duration: step.duration,
        type: step.type,
        dependsOn: step.dependsOn,
        asyncWaitTime: step.asyncWaitTime,
        stepIndex: step.stepIndex,
        percentComplete: 0,
        status: StepStatus.Pending,
        completedAt: null as any,
        actualDuration: null as any,
        startedAt: null as any,
      }))

      await updateSequencedTask(id, {
        overallStatus: TaskStatus.NotStarted,
        currentStepId: null as any,
        steps: resetSteps,
      })

      Message.success('Workflow reset to initial state')
    } catch (error) {
      logger.ui.error('Failed to reset workflow', {
        error: error instanceof Error ? error.message : String(error),
        workflowId: id,
      }, 'workflow-reset-error')
      Message.error('Failed to reset workflow')
    }
  }

  const handleDeleteAllSequencedTasks = async (): Promise<void> => {
    try {
      await getDatabase().deleteAllSequencedTasks()
      await initializeData() // Reload all data
      Message.success('All workflows deleted successfully')
    } catch (error) {
      logger.ui.error('Error deleting all workflows', {
        error: error instanceof Error ? error.message : String(error),
      }, 'workflows-delete-all-error')
      Message.error('Failed to delete all workflows')
    }
  }

  return (
    <ConfigProvider locale={enUS}>
      <SkinOrnamentDefs />
        <Layout style={{ minHeight: '100vh' }}>
          <Sider
            collapsible
            collapsed={sidebarCollapsed}
            onCollapse={handleSidebarCollapse}
            width={screenWidth < 768 ? 280 : 320}
            collapsedWidth={
              isMobile
                ? MOBILE_LAYOUT.SIDEBAR_COLLAPSED_WIDTH_MOBILE
                : isCompact
                  ? MOBILE_LAYOUT.SIDEBAR_COLLAPSED_WIDTH_TABLET
                  : MOBILE_LAYOUT.SIDEBAR_COLLAPSED_WIDTH_DESKTOP
            }
            trigger={null}
            style={{
              background: ThemeColor.BgSurface,
              boxShadow: ThemeShadow.Edge,
              overflow: 'hidden',
              // Fully hide on mobile when collapsed
              display: isMobile && sidebarCollapsed ? 'none' : 'block',
              // Responsive sidebar width
              minWidth: sidebarCollapsed
                ? (isMobile ? 0 : isCompact ? MOBILE_LAYOUT.SIDEBAR_COLLAPSED_WIDTH_TABLET : MOBILE_LAYOUT.SIDEBAR_COLLAPSED_WIDTH_DESKTOP)
                : (screenWidth < 768 ? 280 : 320),
              maxWidth: sidebarCollapsed
                ? (isMobile ? 0 : isCompact ? MOBILE_LAYOUT.SIDEBAR_COLLAPSED_WIDTH_TABLET : MOBILE_LAYOUT.SIDEBAR_COLLAPSED_WIDTH_DESKTOP)
                : (screenWidth < 768 ? 280 : 320),
            }}
          >
            <div style={{
              padding: '16px',
              borderBottom: `1px solid ${ThemeColor.Border}`,
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              minHeight: 60,
            }}>
              <Button
                type="text"
                size="default"
                icon={sidebarCollapsed ? <IconMenuUnfold /> : <IconMenuFold />}
                onClick={() => handleSidebarCollapse(!sidebarCollapsed)}
                style={{
                  minWidth: 32,
                  padding: '4px 8px',
                }}
              />
              {!sidebarCollapsed && (
                <Title heading={5} style={{ margin: 0, color: ThemeColor.TextPrimary, flex: 1 }}>
                  Work Capacity
                </Title>
              )}
            </div>


            {/* Work Status Widget */}
            {!sidebarCollapsed && (
              <div style={{ padding: '20px 16px' }}>
                <WorkStatusWidget />
              </div>
            )}

            {/* Time Sink Logger */}
            {!sidebarCollapsed && (
              <div style={{ padding: '0 16px 16px 16px' }}>
                <TimeSinkLogger onOpenSettings={() => setShowTaskTypeManager(true)} />
              </div>
            )}

          </Sider>

          {/* Floating button to reopen sidebar on mobile when fully collapsed */}
          {isMobile && sidebarCollapsed && (
            <FloatingSidebarButton onClick={() => handleSidebarCollapse(false)} />
          )}

          <Layout style={{
            // Add right margin when chat sidebar is open (sidebar is fixed position)
            marginRight: sidebarOpen ? sidebarWidth : 0,
            transition: 'margin-right 0.2s ease',
          }}>
            <Header style={{
              background: ThemeColor.FillSubtle,
              borderBottom: `1px solid ${ThemeColor.Border}`,
              padding: '0 24px',
              height: 64,
              display: 'flex',
              alignItems: 'center',
              gap: 24,
            }}>
              {/* Horizontal Navigation Tabs - hide text on mobile */}
              <Tabs
                activeTab={activeView}
                onChange={(key) => setActiveView(key as ViewType)}
                type="line"
                style={{ flex: 1, minWidth: 0 }}
              >
                <Tabs.TabPane
                  key={ViewType.Timeline}
                  title={
                    <Space>
                      <IconSchedule />
                      {!isMobile && <span>{lexicon.view(ViewType.Timeline)}</span>}
                    </Space>
                  }
                />
                <Tabs.TabPane
                  key={ViewType.Schedule}
                  title={
                    <Space>
                      <IconCalendar />
                      {!isMobile && <span>{lexicon.view(ViewType.Schedule)}</span>}
                    </Space>
                  }
                />
                <Tabs.TabPane
                  key={ViewType.Workflows}
                  title={
                    <Space>
                      <IconBranch />
                      {!isMobile && <span>{lexicon.view(ViewType.Workflows)}</span>}
                      {activeWorkflows > 0 && <Badge count={activeWorkflows} dot />}
                    </Space>
                  }
                />
                <Tabs.TabPane
                  key={ViewType.Tasks}
                  title={
                    <Space>
                      <IconList />
                      {!isMobile && <span>{lexicon.view(ViewType.Tasks)}</span>}
                      {incompleteTasks > 0 && <Badge count={incompleteTasks} dot />}
                    </Space>
                  }
                />
                <Tabs.TabPane
                  key={ViewType.Sprint}
                  title={
                    <Space>
                      <IconApps />
                      {!isMobile && <span>{lexicon.view(ViewType.Sprint)}</span>}
                    </Space>
                  }
                />
                <Tabs.TabPane
                  key={ViewType.Endeavors}
                  title={
                    <Space>
                      <IconStar />
                      {!isMobile && <span>{lexicon.view(ViewType.Endeavors)}</span>}
                    </Space>
                  }
                />
                <Tabs.TabPane
                  key={ViewType.DeepWork}
                  title={
                    <Space>
                      <IconMindMapping />
                      {!isMobile && <span>{lexicon.view(ViewType.DeepWork)}</span>}
                    </Space>
                  }
                />
                <Tabs.TabPane
                  key={ViewType.Timers}
                  title={
                    <Space>
                      <IconClockCircle />
                      {!isMobile && <span>{lexicon.view(ViewType.Timers)}</span>}
                    </Space>
                  }
                />
                <Tabs.TabPane
                  key={ViewType.Memory}
                  title={
                    <Space>
                      <IconBulb />
                      {!isMobile && <span>{lexicon.view(ViewType.Memory)}</span>}
                    </Space>
                  }
                />
                <Tabs.TabPane
                  key={ViewType.Decision}
                  title={
                    <Space>
                      <IconStar />
                      {!isMobile && <span>{lexicon.view(ViewType.Decision)}</span>}
                    </Space>
                  }
                />
                <Tabs.TabPane
                  key={ViewType.Journal}
                  title={
                    <Space>
                      <IconBook />
                      {!isMobile && <span>{lexicon.view(ViewType.Journal)}</span>}
                    </Space>
                  }
                />
                <Tabs.TabPane
                  key={ViewType.Calendar}
                  title={
                    <Space>
                      <IconCalendar />
                      {!isMobile && <span>{lexicon.view(ViewType.Calendar)}</span>}
                    </Space>
                  }
                />
                <Tabs.TabPane
                  key={ViewType.Matrix}
                  title={
                    <Space>
                      <IconApps />
                      {!isMobile && <span>{lexicon.view(ViewType.Matrix)}</span>}
                    </Space>
                  }
                />
              </Tabs>

              {/* Action Buttons: Log Work + Settings dropdown */}
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
                <Button
                  type="primary"
                  icon={<IconClockCircle />}
                  onClick={() => setShowWorkLoggerDual(true)}
                  title={lexicon.term(LexiconTerm.LogWork)}
                >
                  {!isMobile && lexicon.term(LexiconTerm.LogWork)}
                </Button>
                <Dropdown
                  droplist={
                    <Menu>
                      <Menu.Item key="settings" onClick={() => setShowTaskTypeManager(true)}>
                        <Space size="small"><IconSettings /> {lexicon.term(LexiconTerm.Settings)}</Space>
                      </Menu.Item>
                      <Menu.Item key="sessions" onClick={() => setShowSessionManager(true)}>
                        <Space size="small"><IconUserGroup /> {lexicon.term(LexiconTerm.Sessions)}</Space>
                      </Menu.Item>
                      <Menu.SubMenu
                        key="appearance"
                        title={<Space size="small"><IconSkin /> {lexicon.term(LexiconTerm.Appearance)}</Space>}
                      >
                        {SKIN_ORDER.map((skinId: SkinId) => (
                          <Menu.Item key={skinId} onClick={() => setSkin(skinId)}>
                            <Space size="small">
                              <IconCheck style={{ visibility: skinId === skin ? 'visible' : 'hidden' }} />
                              {SKIN_CONFIG[skinId].label}
                            </Space>
                          </Menu.Item>
                        ))}
                        {skinMakesSound && (
                          <Menu.Item key="sound-effects" onClick={() => setSoundEffectsEnabled(!soundEffectsEnabled)}>
                            <Space size="small">
                              <IconCheck style={{ visibility: soundEffectsEnabled ? 'visible' : 'hidden' }} />
                              <IconSound />
                              {lexicon.term(LexiconTerm.SoundEffects)}
                            </Space>
                          </Menu.Item>
                        )}
                      </Menu.SubMenu>
                    </Menu>
                  }
                  position="br"
                  trigger="click"
                >
                  <Button type="text" icon={<IconSettings />} title={lexicon.term(LexiconTerm.Settings)} />
                </Dropdown>
              </div>
            </Header>

            <Content style={{
              padding: isFullCanvasMode ? 0 : (screenWidth < 768 ? 12 : 24),
              background: ThemeColor.FillSubtle,
              overflow: isFullCanvasMode ? 'hidden' : 'auto',
              minWidth: 320, // CRITICAL FIX: Prevent extreme narrowing causing text breaking
              flex: 1, // Take remaining space
              maxWidth: '100%',
            }}>
              {error && (
                <Alert
                  type="error"
                  title="Error"
                  content={error}
                  style={{ marginBottom: 16, maxWidth: contentMaxWidth, margin: '0 auto 16px auto' }}
                  showIcon
                />
              )}

              <div
                key={activeView}
                className={OrnamentClass.ViewPage}
                style={isFullCanvasMode ? { height: '100%' } : { maxWidth: contentMaxWidth, margin: '0 auto' }}
              >
                {isLoading ? (
                  <div style={{ textAlign: 'center', padding: '60px 0' }}>
                    <Spin size={40} />
                    <div style={{ marginTop: 16 }}>
                      <Typography.Text type="secondary">Loading data...</Typography.Text>
                    </div>
                  </div>
                ) : (
                  <>
                    {activeView === ViewType.Tasks && (
                      <ErrorBoundary>
                        <TaskList onAddTask={() => setTaskFormVisible(true)} onOpenTournament={() => setActiveView(ViewType.Ranking)} />
                      </ErrorBoundary>
                    )}

                    {activeView === ViewType.Ranking && (
                      <ErrorBoundary>
                        <RankingView onClose={() => setActiveView(ViewType.Tasks)} />
                      </ErrorBoundary>
                    )}

                    {activeView === ViewType.Matrix && (
                      <ErrorBoundary>
                        <EisenhowerMatrix onAddTask={() => setTaskFormVisible(true)} />
                      </ErrorBoundary>
                    )}

                    {activeView === ViewType.Sprint && (
                      <ErrorBoundary>
                        <SprintBoard />
                      </ErrorBoundary>
                    )}

                    {activeView === ViewType.Endeavors && (
                      <ErrorBoundary>
                        {selectedEndeavorId ? (
                          <EndeavorDetail
                            endeavorId={selectedEndeavorId}
                            onBack={() => setSelectedEndeavorId(null)}
                            onOpenInWhiteboard={handleOpenEndeavorInWhiteboard}
                          />
                        ) : endeavorViewMode === 'graph' ? (
                          <EndeavorGraphView
                            onBackToList={() => setEndeavorViewMode('list')}
                            onSelectEndeavor={(id) => setSelectedEndeavorId(id)}
                            onOpenInWhiteboard={handleOpenEndeavorInWhiteboard}
                          />
                        ) : (
                          <EndeavorList
                            onSelectEndeavor={(id) => setSelectedEndeavorId(id)}
                            onToggleGraph={() => setEndeavorViewMode('graph')}
                            onOpenInWhiteboard={handleOpenEndeavorInWhiteboard}
                          />
                        )}
                      </ErrorBoundary>
                    )}

                    {activeView === ViewType.DeepWork && (
                      <ErrorBoundary>
                        <DeepWorkBoardView />
                      </ErrorBoundary>
                    )}

                    {activeView === ViewType.Timers && (
                      <ErrorBoundary>
                        <TimerTab />
                      </ErrorBoundary>
                    )}

                    {activeView === ViewType.Memory && (
                      <ErrorBoundary>
                        <MemoryPanel />
                      </ErrorBoundary>
                    )}

                    {activeView === ViewType.Decision && (
                      <ErrorBoundary>
                        <DecisionView />
                      </ErrorBoundary>
                    )}

                    {activeView === ViewType.Journal && (
                      <ErrorBoundary>
                        <JournalView />
                      </ErrorBoundary>
                    )}

                    {activeView === ViewType.Calendar && (
                      <ErrorBoundary>
                        <WeeklyCalendar />
                      </ErrorBoundary>
                    )}

                    {activeView === ViewType.Workflows && (
                      <ErrorBoundary>
                        <Space direction="vertical" style={{ width: '100%' }} size="large">
                          {/* Header with Add Button */}
                          <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Typography.Title heading={5}>
                              {sequencedTasks.length > 0 ? `Your Workflows (${sequencedTasks.length})` : 'Workflows'}
                            </Typography.Title>
                            <Space>
                              <Button
                                type="primary"
                                onClick={() => setSequencedTaskFormVisible(true)}
                              >
                                Add Sequenced Task
                              </Button>
                              {process.env.NODE_ENV === 'development' && sequencedTasks.length > 0 && (
                                <Popconfirm
                                  title="Delete All Workflows?"
                                  content="This will permanently delete all workflows and their steps. This action cannot be undone."
                                  onOk={handleDeleteAllSequencedTasks}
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
                                    Delete All Workflows
                                  </Button>
                                </Popconfirm>
                              )}
                            </Space>
                          </div>

                          {/* User's Created Workflows */}
                          {sequencedTasks.length > 0 ? (
                            sequencedTasks
                              .sort((a, b) => {
                                // Sort by priority (importance * urgency) descending
                                const priorityA = a.importance * a.urgency
                                const priorityB = b.importance * b.urgency
                                return priorityB - priorityA
                              })
                              .map(task => (
                                <SequencedTaskView
                                  key={task.id}
                                  task={task}
                                  onUpdateStep={handleUpdateStep}
                                  onStartWorkflow={() => handleStartWorkflow(task.id)}
                                  onPauseWorkflow={() => handlePauseWorkflow(task.id)}
                                  onResetWorkflow={() => handleResetWorkflow(task.id)}
                                  onDelete={() => handleDeleteSequencedTask(task.id)}
                                />
                              ))
                          ) : (
                            <div style={{
                              textAlign: 'center',
                              padding: '60px 20px',
                              color: ThemeColor.TextTertiary,
                            }}>
                              <Typography.Text>
                                No workflows yet. Click &quot;Add Sequenced Task&quot; to create your first workflow.
                              </Typography.Text>
                            </div>
                          )}
                        </Space>
                      </ErrorBoundary>
                    )}

                    {activeView === ViewType.Timeline && (
                      <ErrorBoundary>
                        <GanttChart
                          tasks={tasks}
                          sequencedTasks={sequencedTasks}
                        />
                      </ErrorBoundary>
                    )}

                    {activeView === ViewType.Schedule && (
                      <ErrorBoundary>
                        <MultiDayScheduleEditor
                          visible={true}
                          onClose={() => setActiveView(ViewType.Timeline)}
                          onSave={() => {
                            // Work patterns update reactively via storeConnector - no need to reload tasks
                            // initializeData() wipes tasks and causes timeline to blank out
                            setActiveView(ViewType.Timeline)
                          }}
                        />
                      </ErrorBoundary>
                    )}
                  </>
                )}
              </div>
            </Content>
          </Layout>

          <TaskForm
            visible={taskFormVisible}
            onClose={() => setTaskFormVisible(false)}
          />

          <SequencedTaskForm
            visible={sequencedTaskFormVisible}
            onClose={() => setSequencedTaskFormVisible(false)}
            onSubmit={async (taskData) => {
              // Task successfully created and added to store
              await addSequencedTask(taskData)
            }}
          />

          {/* Chat Sidebar */}
          <ChatSidebar onNavigateToView={setActiveView} />

          {/* Floating Chat Button - hidden when sidebar is open */}
          <FloatingChatButton onClick={toggleSidebar} visible={!sidebarOpen} />

          <TaskCreationFlow
            visible={taskCreationFlowVisible}
            onClose={handleTaskCreationComplete}
            extractedTasks={extractedTasks}
          />

          <WorkScheduleModal
            visible={showWorkSchedule}
            onClose={() => setShowWorkSchedule(false)}
            onSave={(): void => {
              // Refresh any data if needed
              setShowWorkSchedule(false)
            }}
          />

          <WorkLoggerDual
            visible={showWorkLoggerDual}
            onClose={() => setShowWorkLoggerDual(false)}
          />

          <SessionManager
            visible={showSessionManager}
            onClose={() => setShowSessionManager(false)}
            onSessionChange={async (): Promise<void> => {
              // Reload scheduling preferences for new session
              try {
                const db = getDatabase()
                const session = await db.getCurrentSession()
                if (session) {
                  const prefs = await db.getSchedulingPreferences(session.id)
                  if (prefs) {
                    useSchedulerStore.getState().setInputs({
                      schedulingPreferences: {
                        taskSplittingEnabled: prefs.taskSplittingEnabled,
                        minimumSplitMinutes: prefs.minimumSplitMinutes,
                      },
                    })
                  }
                }
              } catch { /* preferences will use defaults */ }
              // Reload data when session changes
              initializeData()
            }}
          />

          {/* Settings Modal */}
          <Modal
            title="Settings"
            visible={showTaskTypeManager}
            onCancel={() => setShowTaskTypeManager(false)}
            footer={null}
            style={{ width: 700 }}
          >
            <Tabs defaultActiveTab="taskTypes">
              <Tabs.TabPane key="taskTypes" title="Task Types">
                <TaskTypeManager embedded onTypesChange={() => {
                  // Types update reactively via store - no need to reload
                }} />
              </Tabs.TabPane>
              <Tabs.TabPane key="timeSinks" title="Time Sinks">
                <TimeSinkManager />
              </Tabs.TabPane>
              <Tabs.TabPane key="scheduling" title="Scheduling">
                <SchedulingSettings />
              </Tabs.TabPane>
            </Tabs>
          </Modal>
          <DevTools
            visible={showDevTools}
            onClose={() => setShowDevTools(false)}
          />

          {/* Task Creation Forms */}
          <TaskForm
            visible={taskFormVisible}
            onClose={() => setTaskFormVisible(false)}
          />

        </Layout>
    </ConfigProvider>
  )
}

// App wrapper that provides ResponsiveProvider context
function App() {
  return (
    <ResponsiveProvider>
      <AppContent />
    </ResponsiveProvider>
  )
}

export default App
