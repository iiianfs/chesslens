import { winChance } from './analysis'
import { PIECE_LABEL } from './stats'
import type { AnalyzedGame, Color, MoveClass, Phase } from './types'

/** What the solver has to do from the start position. */
export type Goal = 'best' | 'mate' | 'convert'

export interface Exercise {
  key: string
  gameId: string
  ply: number
  fen: string
  color: Color
  played: string
  playedUci: string
  cls: MoveClass
  phase: Phase
  /** win chance lost by the move played (0..100) */
  wcLoss: number
  /** user's win chance before the mistake (0..100) */
  wcBefore: number
  missedMate: boolean
  clock?: number
  initial: number
  opening: string
  piece: string
  playedAt: number
}

export type ModeId =
  | 'review'
  | 'mix'
  | 'blunders'
  | 'punish'
  | 'mates'
  | 'opening'
  | 'endgame'
  | 'convert'
  | 'clock'
  | 'game'

export interface Mode {
  id: ModeId
  title: string
  /** one line: what you train */
  desc: string
  goal: (e: Exercise) => Goal
  /** user moves required for a goal of "convert" */
  convertMoves?: number
  /** seconds per exercise */
  timed?: number
  /** whether this mode counts toward the recommendation */
  rankable: boolean
  filter: (e: Exercise) => boolean
}

const isError = (e: Exercise) => e.cls === 'blunder' || e.cls === 'mistake' || e.cls === 'miss'

export const MODES: Mode[] = [
  {
    id: 'review',
    title: 'Today’s review',
    desc: 'Positions you missed come back until you solve them first time.',
    goal: (e) => (e.missedMate ? 'mate' : 'best'),
    rankable: false,
    filter: (e) => isDue(e.key),
  },
  {
    id: 'mix',
    title: 'Mix',
    desc: 'Ten random positions from all your mistakes.',
    goal: (e) => (e.missedMate ? 'mate' : 'best'),
    rankable: false,
    filter: (e) => isError(e) || e.missedMate,
  },
  {
    id: 'blunders',
    title: 'Your blunders',
    desc: 'Where you threw the game away in one move. Find what you should have played.',
    goal: () => 'best',
    rankable: true,
    filter: (e) => e.cls === 'blunder' && !e.missedMate,
  },
  {
    id: 'punish',
    title: 'Punish their mistakes',
    desc: 'Your opponent slipped and you let it go. Find the move that punishes it.',
    goal: () => 'best',
    rankable: true,
    filter: (e) => e.cls === 'miss' && !e.missedMate,
  },
  {
    id: 'mates',
    title: 'Mates you missed',
    desc: 'You had a forced mate. Play the whole sequence against the engine.',
    goal: () => 'mate',
    rankable: true,
    filter: (e) => e.missedMate,
  },
  {
    id: 'opening',
    title: 'Opening mistakes',
    desc: 'The early moves where you went wrong. Lock in the right answer.',
    goal: () => 'best',
    rankable: true,
    filter: (e) => e.phase === 'opening' && e.wcLoss >= 10,
  },
  {
    id: 'endgame',
    title: 'Endgame technique',
    desc: 'Endgames that slipped away. Find the precise move.',
    goal: () => 'best',
    rankable: true,
    filter: (e) => e.phase === 'endgame' && isError(e),
  },
  {
    id: 'convert',
    title: 'Convert the advantage',
    desc: 'You were winning and slipped. Play three moves without letting the advantage go.',
    goal: () => 'convert',
    convertMoves: 3,
    rankable: true,
    filter: (e) => e.wcBefore >= 75 && isError(e) && !e.missedMate,
  },
  {
    id: 'clock',
    title: 'Against the clock',
    desc: 'Mistakes made short on time. Solve each in 20 seconds.',
    goal: (e) => (e.missedMate ? 'mate' : 'best'),
    timed: 20,
    rankable: true,
    filter: (e) => isError(e) && e.clock !== undefined && e.clock <= Math.max(20, e.initial * 0.1),
  },
]

export const GAME_MODE: Mode = {
  id: 'game',
  title: 'This game’s mistakes',
  desc: 'The positions in this game where you lost ground.',
  goal: (e) => (e.missedMate ? 'mate' : 'best'),
  rankable: false,
  filter: (e) => isError(e) || e.missedMate || e.wcLoss >= 10,
}

export const modeById = (id: string): Mode | undefined =>
  id === 'game' ? GAME_MODE : MODES.find((m) => m.id === id)

/** Every user move worth training on, across analysed games. */
export function buildExercises(ags: AnalyzedGame[]): Exercise[] {
  const out: Exercise[] = []
  for (const { game, analysis } of ags) {
    if (!analysis) continue
    const us = game.userColor === 'white' ? 1 : -1
    for (const m of analysis.moves) {
      if (m.color !== game.userColor) continue
      const worth = m.missedMate || m.wcLoss >= 10
      if (!worth || m.cls === 'book') continue
      const before = analysis.evals[m.ply]
      out.push({
        key: `${game.id}:${m.ply}`,
        gameId: game.id,
        ply: m.ply,
        fen: m.fenBefore,
        color: m.color,
        played: m.san,
        playedUci: m.uci,
        cls: m.cls,
        phase: m.phase,
        wcLoss: m.wcLoss,
        wcBefore: winChance(before.cp * us),
        missedMate: !!m.missedMate,
        clock: m.clock,
        initial: game.initial,
        opening: game.opening.family,
        piece: PIECE_LABEL[m.piece] ?? m.piece,
        playedAt: game.playedAt,
      })
    }
  }
  return out
}

export interface ModeStat {
  mode: Mode
  items: Exercise[]
  solved: number
  /** summed win chance lost in these positions, per analysed game */
  costPerGame: number
}

export function modeStats(exercises: Exercise[], analysedGames: number): ModeStat[] {
  const srs = loadSrs()
  return MODES.map((mode) => {
    const items = exercises.filter(mode.filter)
    return {
      mode,
      items,
      solved: items.filter((e) => (srs[e.key]?.box ?? 0) > 0).length,
      costPerGame: analysedGames ? items.reduce((a, e) => a + e.wcLoss, 0) / analysedGames : 0,
    }
  })
}

/** The rankable mode whose positions cost the most win chance, if any. */
export function recommended(stats: ModeStat[]): ModeStat | undefined {
  return stats
    .filter((s) => s.mode.rankable && s.items.length >= 3)
    .sort((a, b) => b.costPerGame - a.costPerGame)[0]
}

/** Up to `n` exercises: never-seen and due first, then the rest; shuffled within each group. */
export function pickSession(items: Exercise[], n = 10, mode?: ModeId): Exercise[] {
  const srs = loadSrs()
  const now = Date.now()
  const shuffle = <T,>(xs: T[]) => {
    const a = [...xs]
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }
  if (mode === 'game') return [...items].sort((a, b) => a.ply - b.ply).slice(0, n)
  const fresh = shuffle(items.filter((e) => !srs[e.key]))
  const due = shuffle(items.filter((e) => srs[e.key] && srs[e.key].due <= now))
  const rest = shuffle(items.filter((e) => srs[e.key] && srs[e.key].due > now))
  return [...due, ...fresh, ...rest].slice(0, n)
}

/* ---------------- spaced repetition (Leitner boxes) ---------------- */

export type Outcome = 'solved' | 'hint' | 'failed'

export interface SrsEntry {
  box: number
  due: number
  attempts: number
  last: Outcome
}

const SRS_KEY = 'chesslens:srs'
const SOLVED_KEY = 'chesslens:solved'
const DAY = 86_400_000
const INTERVAL_DAYS = [0, 1, 3, 7, 14, 30]

export function loadSrs(): Record<string, SrsEntry> {
  try {
    return JSON.parse(localStorage.getItem(SRS_KEY) ?? '{}')
  } catch {
    return {}
  }
}

export function isDue(key: string): boolean {
  const e = loadSrs()[key]
  return !!e && e.due <= Date.now()
}

export function recordOutcome(key: string, outcome: Outcome) {
  const srs = loadSrs()
  const prev = srs[key] ?? { box: 0, due: 0, attempts: 0, last: 'failed' as Outcome }
  const box = outcome === 'solved' ? Math.min(5, prev.box + 1) : outcome === 'hint' ? Math.max(1, prev.box) : 0
  const due = outcome === 'failed' ? Date.now() + 10 * 60_000 : Date.now() + INTERVAL_DAYS[box] * DAY
  srs[key] = { box, due, attempts: prev.attempts + 1, last: outcome }
  localStorage.setItem(SRS_KEY, JSON.stringify(srs))
  if (outcome !== 'failed') {
    try {
      const solved = new Set<string>(JSON.parse(localStorage.getItem(SOLVED_KEY) ?? '[]'))
      solved.add(key)
      localStorage.setItem(SOLVED_KEY, JSON.stringify([...solved]))
    } catch {
      /* storage full or blocked: progress just isn't kept */
    }
  }
}

export function dueCount(exercises: Exercise[]): number {
  const srs = loadSrs()
  const now = Date.now()
  return exercises.filter((e) => srs[e.key] && srs[e.key].due <= now).length
}
