import { ViewType } from '@shared/enums'

/**
 * A skin's vocabulary. Wording switches WITH the visual skin (never independently), so the
 * "Adventurer's Ledger" reads like a story-game menu while Default keeps plain labels.
 * Add a term = one enum value + one entry per lexicon (the Record types enforce completeness).
 */
export enum LexiconTerm {
  LogWork = 'logWork',
  Settings = 'settings',
  Sessions = 'sessions',
  Appearance = 'appearance',
  SoundEffects = 'soundEffects',
  Backlog = 'backlog',
  InSprint = 'inSprint',
  Completed = 'completed',
}

export interface Lexicon {
  /** Navigation / page names, one per view. */
  views: Record<ViewType, string>
  /** Shell chrome wording. */
  terms: Record<LexiconTerm, string>
}

export const DEFAULT_LEXICON: Lexicon = {
  views: {
    [ViewType.Timeline]: 'Timeline',
    [ViewType.Schedule]: 'Schedule',
    [ViewType.Workflows]: 'Workflows',
    [ViewType.Tasks]: 'Tasks',
    [ViewType.Sprint]: 'Sprint',
    [ViewType.Endeavors]: 'Endeavors',
    [ViewType.DeepWork]: 'Deep Work',
    [ViewType.Timers]: 'Timers',
    [ViewType.Memory]: 'Memory',
    [ViewType.Decision]: 'Decide',
    [ViewType.Journal]: 'Journal',
    [ViewType.Calendar]: 'Calendar',
    [ViewType.Matrix]: 'Matrix',
    [ViewType.Ranking]: 'Ranking',
  },
  terms: {
    [LexiconTerm.LogWork]: 'Log Work',
    [LexiconTerm.Settings]: 'Settings',
    [LexiconTerm.Sessions]: 'Sessions',
    [LexiconTerm.Appearance]: 'Appearance',
    [LexiconTerm.SoundEffects]: 'Sound effects',
    [LexiconTerm.Backlog]: 'Backlog',
    [LexiconTerm.InSprint]: 'Sprint',
    [LexiconTerm.Completed]: 'Completed',
  },
}

export const LEDGER_LEXICON: Lexicon = {
  views: {
    [ViewType.Timeline]: 'Itinerary',
    [ViewType.Schedule]: 'Almanac',
    [ViewType.Workflows]: 'Questlines',
    [ViewType.Tasks]: 'Quest Log',
    [ViewType.Sprint]: 'Chapter',
    [ViewType.Endeavors]: 'Campaigns',
    [ViewType.DeepWork]: 'War Table',
    [ViewType.Timers]: 'Hourglass',
    [ViewType.Memory]: 'Codex',
    [ViewType.Decision]: 'Crossroads',
    [ViewType.Journal]: 'Journal',
    [ViewType.Calendar]: 'Calendar',
    [ViewType.Matrix]: 'Compass',
    [ViewType.Ranking]: 'Tourney',
  },
  terms: {
    [LexiconTerm.LogWork]: 'Chronicle Time',
    [LexiconTerm.Settings]: 'Settings',
    [LexiconTerm.Sessions]: 'Save Slots',
    [LexiconTerm.Appearance]: 'Binding',
    [LexiconTerm.SoundEffects]: 'Sounds of the Tome',
    [LexiconTerm.Backlog]: 'Inventory',
    [LexiconTerm.InSprint]: 'Current Chapter',
    [LexiconTerm.Completed]: 'Deeds Done',
  },
}
