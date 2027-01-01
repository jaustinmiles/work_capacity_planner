/**
 * Centralized enums for the application
 * Using enums provides type safety and enables exhaustive checking
 *
 * CRITICAL: These enums SHOULD be used throughout the codebase instead of hardcoded strings!
 * If ESLint reports these as unused, it means we have architectural issues to fix.
 */

// Task and workflow overall status
export enum TaskStatus {
  NotStarted = 'not_started',
  InProgress = 'in_progress',
  Waiting = 'waiting',
  Completed = 'completed',
}

// Step-specific status (includes additional 'skipped' state)
export enum StepStatus {
  Pending = 'pending',
  InProgress = 'in_progress',
  Waiting = 'waiting',
  Completed = 'completed',
  Skipped = 'skipped',
}

// User task type kind (for distinguishing system vs user-created types)
export enum UserTaskTypeKind {
  System = 'system',
  User = 'user',
}

// Gantt chart item types
export enum GanttItemType {
  Task = 'task',
  WorkflowStep = 'workflow-step',
  Meeting = 'meeting',
  BlockedTime = 'blocked-time',
  AsyncWait = 'async-wait',
}

// Unified schedule item types
export enum UnifiedScheduleItemType {
  Task = 'task',
  WorkflowStep = 'workflow-step',
  AsyncWait = 'async-wait',
  Meeting = 'meeting',
  Break = 'break',
  BlockedTime = 'blocked-time',
}

// Next scheduled item types (for UI display)
export enum NextScheduledItemType {
  Task = 'task',
  Step = 'step',
}

// Work block types for scheduling - non-work time only
// Task types are now user-defined, not hardcoded
export enum WorkBlockType {
  Blocked = 'blocked',
  Sleep = 'sleep',
}

// Block configuration kinds - how a work block handles task types
export enum BlockConfigKind {
  Single = 'single',  // Block accepts only one specific task type
  Combo = 'combo',    // Block accepts multiple types with ratio-based capacity allocation
  Any = 'any',        // Block accepts any task type — scheduled by priority/metrics only
  System = 'system',  // Non-working block (blocked or sleep)
}

// Amendment types for voice amendments and brainstorm chat
export enum AmendmentType {
  StatusUpdate = 'status_update',
  TimeLog = 'time_log',
  NoteAddition = 'note_addition',
  DurationChange = 'duration_change',
  StepAddition = 'step_addition',
  StepRemoval = 'step_removal',
  DependencyChange = 'dependency_change',
  TaskCreation = 'task_creation',
  WorkflowCreation = 'workflow_creation',
  DeadlineChange = 'deadline_change',
  PriorityChange = 'priority_change',
  TypeChange = 'type_change',
  WorkPatternModification = 'work_pattern_modification',
  WorkSessionEdit = 'work_session_edit',
  ArchiveToggle = 'archive_toggle',
  QueryResponse = 'query_response',
  TaskTypeCreation = 'task_type_creation',
  SprintManagement = 'sprint_management',
  EndeavorManagement = 'endeavor_management',
}

// Work pattern modification operations
export enum WorkPatternOperation {
  AddBlock = 'add_block',
  RemoveBlock = 'remove_block',
  ModifyBlock = 'modify_block',
  AddMeeting = 'add_meeting',
  RemoveMeeting = 'remove_meeting',
  ModifyMeeting = 'modify_meeting',
}

// Work session edit operations
export enum WorkSessionOperation {
  Create = 'create',
  Update = 'update',
  Delete = 'delete',
  Split = 'split',
}

// Split cursor mode for work session editing
export enum SplitMode {
  Inactive = 'inactive',
  Hovering = 'hovering',
  Frozen = 'frozen',
}

// Work Logger layout modes for ultra-wide screens
/**
 * Visual skins for the desktop/web renderer (see src/renderer/theme/skins.ts).
 * A skin bundles colors, fonts, elevation and wording — they always switch together.
 */
export enum SkinId {
  Default = 'default',
  Dark = 'dark',
  Ledger = 'ledger',
}

/** Arco Design's built-in color mode, toggled via `body[arco-theme]`. */
export enum ArcoThemeMode {
  Light = 'light',
  Dark = 'dark',
}

export enum WorkLoggerLayoutMode {
  Stacked = 'stacked',           // Default: components stacked vertically
  SideBySide = 'side-by-side',   // Clock + LinearTimeline horizontal
  ClockSidebar = 'clock-sidebar', // Clock as sticky sidebar, timelines get full width
}

// Chat message roles for brainstorm chat
export enum ChatMessageRole {
  User = 'user',
  Assistant = 'assistant',
  System = 'system',
}

// Agent chat modes: Full is the conversational brainstorm agent with write
// approval; Quick is the one-shot fast-model command mode — writes auto-apply
// and ambiguity gets "didn't understand", never a clarifying back-and-forth.
export enum AgentChatMode {
  Full = 'full',
  Quick = 'quick',
}

// Recurring pattern types for meetings and work blocks
export enum RecurringPattern {
  None = 'none',
  Daily = 'daily',
  Weekly = 'weekly',
  Custom = 'custom',
}

// Amendment status tracking (for processing outcomes)
export enum AmendmentStatus {
  Pending = 'pending',
  Applied = 'applied',
  Rejected = 'rejected',
  Error = 'error',
}

// Amendment card status (for UI card states)
export enum AmendmentCardStatus {
  Pending = 'pending',
  Applied = 'applied',
  Skipped = 'skipped',
}

// Agent proposed action status (for ProposedActionCard states)
export enum ProposedActionStatus {
  Pending = 'pending',
  Applying = 'applying',
  Applied = 'applied',
  Rejected = 'rejected',
  Error = 'error',
  Timeout = 'timeout',
}

// Agent memory category — what kind of fact the agent learned
export enum MemoryCategory {
  Preference = 'preference',     // User work style, scheduling preferences
  Correction = 'correction',     // Things the user told the agent not to do
  Pattern = 'pattern',           // Observed behavioral patterns
  Fact = 'fact',                 // Time-sensitive facts (deadlines, blockers)
}

// Agent memory source — how the memory was created
export enum MemorySource {
  AgentObserved = 'agent_observed',           // Agent noticed a pattern
  UserStated = 'user_stated',                 // User explicitly told the agent
  ConversationSummary = 'conversation_summary', // Extracted from conversation summary
}

// Timer status — lifecycle of a countdown timer
export enum TimerStatus {
  Active = 'active',
  Paused = 'paused',
  Expired = 'expired',
  Dismissed = 'dismissed',
  Cancelled = 'cancelled',
}

// Agent approval decision (user response to a write tool proposal)
export enum ApprovalDecision {
  Approved = 'approved',
  Rejected = 'rejected',
  Timeout = 'timeout',
}

// Agent tool execution status (SSE event status for read tools)
export enum ToolExecutionStatus {
  Executing = 'executing',
  Completed = 'completed',
  Error = 'error',
}

// Agent action result status (SSE event status after write tool resolution)
export enum ActionResultStatus {
  Applied = 'applied',
  Rejected = 'rejected',
  Error = 'error',
  Timeout = 'timeout',
}

// Entity types for amendments
export enum EntityType {
  Task = 'task',
  Workflow = 'workflow',
  Step = 'step',
}

// Deadline types
export enum DeadlineType {
  Hard = 'hard',
  Soft = 'soft',
}

// Notification types for UI alerts and messages
export enum NotificationType {
  Success = 'success',
  Error = 'error',
  Info = 'info',
  Warning = 'warning',
}

// Meeting/event types for work schedule (recurring events in daily patterns)
export enum MeetingType {
  Meeting = 'meeting',
  Break = 'break',
  Personal = 'personal',
  Blocked = 'blocked',
}

// Days of the week
export enum DayOfWeek {
  Sunday = 0,
  Monday = 1,
  Tuesday = 2,
  Wednesday = 3,
  Thursday = 4,
  Friday = 5,
  Saturday = 6,
}

// Task priority levels (derived from importance × urgency)
export enum PriorityLevel {
  Critical = 'critical',  // High importance, high urgency
//   High = 'high',          // High importance or urgency // Removed unused import
//   Medium = 'medium',      // Medium importance and urgency // Removed unused import
//   Low = 'low',            // Low importance or urgency // Removed unused import
}

// View types for the application
export enum ViewType {
  Tasks = 'tasks',
  Matrix = 'matrix',
  Calendar = 'calendar',
  Workflows = 'workflows',
  Timeline = 'timeline',
  Schedule = 'schedule',
  Sprint = 'sprint',
  Endeavors = 'endeavors',
  DeepWork = 'deepWork',
  Timers = 'timers',
  Memory = 'memory',
  Decision = 'decision',
  Ranking = 'ranking',
  Journal = 'journal',
}

// Decision tree node types
export enum TreeNodeType {
  Option = 'option',
  Factor = 'factor',
  Question = 'question',
  Insight = 'insight',
  Risk = 'risk',
  Milestone = 'milestone',
}

// Decision thinking sentiment
export enum ThinkingSentiment {
  Exploring = 'exploring',
  Uncertain = 'uncertain',
  Energized = 'energized',
  Conflicted = 'conflicted',
  Clarifying = 'clarifying',
}

// TTS voice options (OpenAI)
export enum TTSVoice {
  Nova = 'nova',
  Onyx = 'onyx',
  Echo = 'echo',
  Shimmer = 'shimmer',
}

// Sprint filter modes for task list views
export enum SprintFilterMode {
  All = 'all', // Show all tasks (default)
  SprintOnly = 'sprint', // Show only inActiveSprint=true
  BacklogOnly = 'backlog', // Show only inActiveSprint=false
}

// Endeavor status - tracks lifecycle of higher-level goals
export enum EndeavorStatus {
  Active = 'active',       // Currently being worked on
  Completed = 'completed', // All tasks/workflows complete
  Paused = 'paused',       // Temporarily on hold
  Archived = 'archived',   // No longer active, kept for history
}

// AI Processing modes for brainstorming
export enum AIProcessingMode {
  Tasks = 'tasks',
  Workflows = 'workflows',
}

// Preview display modes for amendment components
export enum PreviewMode {
  Compact = 'compact',    // Truncated view for modals
  Detailed = 'detailed',  // Full view with all steps and dependencies
}

// JSON Schema primitive types (for schema generation/validation)
export enum JsonSchemaType {
  String = 'string',
  Number = 'number',
  Boolean = 'boolean',
  Object = 'object',
  Array = 'array',
  Integer = 'integer',
  Null = 'null',
}

// Scroll behavior for chat and UI scrolling
export enum ScrollBehavior {
  Smooth = 'smooth',
  Instant = 'instant',
  Auto = 'auto',
}

// Animation playback state for radar chart time-lapse
export enum AnimationPlayState {
  Stopped = 'stopped',
  Playing = 'playing',
  Paused = 'paused',
}

// Animation direction for bounce (ping-pong) mode
export enum AnimationDirection {
  Forward = 'forward',
  Backward = 'backward',
}

// Animation speed presets (frames per second multiplier)
// Base interval is 1000ms, so Normal = 1 frame/second
export enum AnimationSpeed {
  Slow = 0.5,      // 2 seconds per frame
  Normal = 1,      // 1 second per frame
  Fast = 2,        // 0.5 seconds per frame
  VeryFast = 4,    // 0.25 seconds per frame
}

// Graph node ID prefixes (used to construct/parse ReactFlow node IDs)
export enum GraphNodePrefix {
  Endeavor = 'endeavor',
  Step = 'step',
  Task = 'task',
  Goal = 'goal',
  DeepWorkTask = 'dwt',
  DeepWorkStep = 'dws',
}

// Graph edge ID prefixes
export enum GraphEdgePrefix {
  Internal = 'edge',
  Dependency = 'dep',
}

// ReactFlow custom node type identifiers
export enum GraphNodeType {
  EndeavorRegion = 'endeavorRegion',
  TaskStep = 'taskStep',
  Goal = 'goal',
  DeepWorkTask = 'deepWorkTask',
  DeepWorkStep = 'deepWorkStep',
  MindMapConcept = 'mindMapConcept',
}

// ReactFlow edge type identifiers
export enum GraphEdgeType {
  SmoothStep = 'smoothstep',
  Dependency = 'dependency',
  DeepWorkDependency = 'deepWorkDependency',
}

// Pomodoro cycle phases - tracks where in the work/break cycle the user is
export enum PomodoroPhase {
  Work = 'work',
  ShortBreak = 'short_break',
  LongBreak = 'long_break',
  Paused = 'paused',
  Completed = 'completed',
}

// Pomodoro prompt types - what the UI should prompt the user for
export enum PomodoroPromptType {
  BreakActivity = 'break_activity',
  NextTask = 'next_task',
  TaskComplete = 'task_complete',
}

// Spatial (visionOS) scene entity kinds — what a placed, movable entity represents.
// A SpatialEntity is a pure placement/visibility projection; canonical data lives
// in Task / TaskStep / UserTaskType. Edges are derived, never stored as entities.
export enum SpatialEntityKind {
  TaskNode = 'taskNode',
  StepNode = 'stepNode',
  TypePanel = 'typePanel',
  WorkflowVolume = 'workflowVolume',
  Note = 'note',
}

// Mind-map node kinds — the CLOSED set of concept categories the journal-processing
// AI may produce. The AI cannot invent new kinds; output is validated against this
// set server-side (see src/shared/mindmap-extraction.ts). Color + default symbol per
// kind live in MIND_MAP_NODE_KIND_CONFIG (src/shared/mindmap-types.ts).
export enum MindMapNodeKind {
  Theme = 'theme',       // recurring topic / subject running through entries
  Concept = 'concept',   // an idea, insight, or realization
  Todo = 'todo',         // an actionable item (may link to a canonical Task)
  Question = 'question', // an open question / uncertainty
  Feeling = 'feeling',   // an emotion / mood expressed
  Person = 'person',     // a person mentioned
}

// Mind-map relationship kinds — the CLOSED set of relationships the AI may draw
// between nodes. Which (sourceKind → targetKind) pairs are legal per type is
// codified in the relationship matrix (isRelationshipAllowed); edges violating it
// are dropped server-side. This is the "AI cannot hallucinate relationships outside
// the codified set" guarantee.
export enum MindMapRelationshipType {
  RelatesTo = 'relates_to',     // general association (any → any)
  LeadsTo = 'leads_to',         // causal / temporal progression (any → any)
  PartOf = 'part_of',           // hierarchical: source is part of target (→ theme/concept)
  Blocks = 'blocks',            // actionable dependency (todo → todo)
  Contradicts = 'contradicts',  // tension between ideas/feelings
  Elaborates = 'elaborates',    // source expands/details target
}

// Journal tab view modes: the calendar/list of entries vs the mind-map scene.
export enum JournalViewMode {
  Calendar = 'calendar',
  Scene = 'scene',
}

// Re-export enum utility functions from enum-utils.ts for backwards compatibility
// These functions are now defined in enum-utils.ts to keep enums.ts focused on definitions
export { assertNever, isValidEnumValue, parseEnum } from './enum-utils'
