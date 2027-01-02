import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'fs'
import { join, relative } from 'path'

/**
 * Ratchet guard for the theme-token migration (.claude/rules/theme-tokens.md).
 * UI-chrome colors must come from `ThemeColor`; only DATA colors (user-chosen, persisted
 * palettes and values fed into hex math) may be hex, and only in the files listed below.
 * If you legitimately add a data palette, add the file here with its exact count.
 */

const RENDERER_ROOT = join(process.cwd(), 'src/renderer')
const THEME_DIR = join(RENDERER_ROOT, 'theme')
const HEX_COLOR = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g
/** Arco only defines palette steps as bare triplets (`--primary-6`), never `--color-primary-6`. */
const NONEXISTENT_ARCO_VAR =
  /var\(--color-(primary|success|warning|danger|link|orangered|orange|gold|yellow|lime|green|cyan|blue|arcoblue|purple|pinkpurple|magenta|red|gray)-\d+\)/g
const RAW_COLOR_VAR = /var\(--color-[a-z0-9-]+\)/g
/** Literal translucent colors/shadows — elevation and overlays are theme variables now. */
const RGBA_LITERAL = /rgba\(\s*\d/g

/** Data-color files → exact number of hex literals allowed (keep in sync when palettes change). */
const DATA_COLOR_ALLOWLIST: Record<string, number> = {
  // Preset palettes users pick persisted colors from (+ new-type default)
  'components/settings/TaskTypeManager.tsx': 13,
  'components/time-sinks/TimeSinkManager.tsx': 10,
  'components/endeavors/EndeavorForm.tsx': 8,
  // Fallbacks for a persisted user color that feed JS hex math (RadarChart averaging) or <Tag>
  'components/status/RadarChart.tsx': 1,
  'components/sprint/SprintTaskCard.tsx': 1,
  'components/timeline/ScheduleMetricsPanel.tsx': 1,
  // Type-color fallback (1) + the sleep block's night-sky gradient (2) — skin decision, Phase 1
  'components/timeline/GanttChart.tsx': 3,
  // Example JSON shown to the AI, and a doc-comment example
  'prompts/brainstorm-chat-system.ts': 1,
  'theme/theme-tokens.ts': 1,
}

function sourceFiles(dir: string, extensions: string[]): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) {
      return entry === '__tests__' ? [] : sourceFiles(path, extensions)
    }
    const isTest = /\.test\.tsx?$/.test(entry)
    return !isTest && extensions.some((ext) => entry.endsWith(ext)) ? [path] : []
  })
}

function countMatches(path: string, pattern: RegExp): number {
  return readFileSync(path, 'utf8').match(pattern)?.length ?? 0
}

const scriptFiles = sourceFiles(RENDERER_ROOT, ['.ts', '.tsx'])
const allFiles = sourceFiles(RENDERER_ROOT, ['.ts', '.tsx', '.css'])

describe('renderer color hygiene', () => {
  it('has no hex color literals outside the data-color allowlist', () => {
    const offenders = scriptFiles
      .map((path) => ({ file: relative(RENDERER_ROOT, path), count: countMatches(path, HEX_COLOR) }))
      .filter(({ file, count }) => count > (DATA_COLOR_ALLOWLIST[file] ?? 0))
    expect(offenders).toEqual([])
  })

  it('keeps the allowlist tight (no stale entries)', () => {
    const stale = Object.entries(DATA_COLOR_ALLOWLIST)
      .filter(([file, allowed]) => countMatches(join(RENDERER_ROOT, file), HEX_COLOR) < allowed)
      .map(([file]) => file)
    expect(stale).toEqual([])
  })

  it('has no hex colors in stylesheets outside theme/ (skins are where values are defined)', () => {
    const offenders = sourceFiles(RENDERER_ROOT, ['.css'])
      .filter((path) => !path.startsWith(THEME_DIR) && countMatches(path, HEX_COLOR) > 0)
      .map((path) => relative(RENDERER_ROOT, path))
    expect(offenders).toEqual([])
  })

  it('never references Arco variables that do not exist', () => {
    // theme/ is excluded: its doc comments name the bad form as a warning, and the tokens
    // themselves are verified against arco.css in theme-tokens.test.ts.
    const offenders = allFiles
      .filter((path) => !path.startsWith(THEME_DIR) && countMatches(path, NONEXISTENT_ARCO_VAR) > 0)
      .map((path) => relative(RENDERER_ROOT, path))
    expect(offenders).toEqual([])
  })

  it('has no rgba() literals outside theme/ (use ThemeShadow / withAlpha / theme variables)', () => {
    const offenders = allFiles
      .filter((path) => !path.startsWith(THEME_DIR) && countMatches(path, RGBA_LITERAL) > 0)
      .map((path) => relative(RENDERER_ROOT, path))
    expect(offenders).toEqual([])
  })

  it('uses ThemeColor instead of raw var(--color-*) strings in TypeScript', () => {
    const offenders = scriptFiles
      .filter((path) => !path.startsWith(THEME_DIR) && countMatches(path, RAW_COLOR_VAR) > 0)
      .map((path) => relative(RENDERER_ROOT, path))
    expect(offenders).toEqual([])
  })
})
