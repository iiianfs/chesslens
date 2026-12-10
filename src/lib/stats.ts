import type { AnalyzedGame, Color, Game, MoveClass, MoveInfo, Phase, Result, Speed } from './types'

export const scoreOf = (r: Result) => (r === 'win' ? 1 : r === 'draw' ? 0.5 : 0)

export interface WDL {
  games: number
  wins: number
  draws: number
  losses: number
  score: number // 0..100
}

export function wdl(games: Game[]): WDL {
  let w = 0
  let d = 0
  let l = 0
  for (const g of games) {
    if (g.result === 'win') w++
    else if (g.result === 'draw') d++
    else l++
  }
  const n = games.length
  return { games: n, wins: w, draws: d, losses: l, score: n ? ((w + d / 2) / n) * 100 : 0 }
}

export const userMoves = (ag: AnalyzedGame): MoveInfo[] =>
  ag.analysis ? ag.analysis.moves.filter((m) => m.color === ag.game.userColor) : []

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)

export function groupBy<T>(xs: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>()
  for (const x of xs) {
    const k = key(x)
    const arr = m.get(k)
    if (arr) arr.push(x)
    else m.set(k, [x])
  }
  return m
}

export const oppRating = (g: Game) => (g.userColor === 'white' ? g.black.rating : g.white.rating)
export const userRating = (g: Game) => (g.userColor === 'white' ? g.white.rating : g.black.rating)
export const opponent = (g: Game) => (g.userColor === 'white' ? g.black : g.white)

/* ---------------- Openings ---------------- */

export interface OpeningRow extends WDL {
  name: string
  color: Color
  accuracy: number
  openingLoss: number
  analyzed: number
}

export function openingTable(ags: AnalyzedGame[], by: 'family' | 'name'): OpeningRow[] {
  const groups = groupBy(ags, (a) => `${a.game.userColor}|${a.game.opening[by]}`)
  const rows: OpeningRow[] = []
  for (const [k, list] of groups) {
    const [color, name] = k.split('|') as [Color, string]
    const analyzed = list.filter((a) => a.analysis)
    const openingMoves = analyzed.flatMap((a) => userMoves(a).filter((m) => m.phase === 'opening'))
    rows.push({
      name,
      color,
      ...wdl(list.map((a) => a.game)),
      accuracy: mean(analyzed.map((a) => a.analysis!.userAccuracy)),
      openingLoss: mean(openingMoves.map((m) => m.wcLoss)),
      analyzed: analyzed.length,
    })
  }
  return rows.sort((a, b) => b.games - a.games)
}

export interface TreeNode {
  san: string
  path: string[]
  games: number
  wins: number
  draws: number
  losses: number
  children: Map<string, TreeNode>
}

export function openingTree(games: Game[], color: Color, maxPly = 16): TreeNode {
  const root: TreeNode = { san: '', path: [], games: 0, wins: 0, draws: 0, losses: 0, children: new Map() }
  for (const g of games) {
    if (g.userColor !== color) continue
    let node = root
    const bump = (n: TreeNode) => {
      n.games++
      if (g.result === 'win') n.wins++
      else if (g.result === 'draw') n.draws++
      else n.losses++
    }
    bump(root)
    for (let i = 0; i < Math.min(maxPly, g.sans.length); i++) {
      const san = g.sans[i]
      let child = node.children.get(san)
      if (!child) {
        child = { san, path: [...node.path, san], games: 0, wins: 0, draws: 0, losses: 0, children: new Map() }
        node.children.set(san, child)
      }
      bump(child)
      node = child
    }
  }
  return root
}

/* ---------------- Phases & time ---------------- */

export interface PhaseRow {
  phase: Phase
  label: string
  moves: number
  avgLoss: number
  accuracy: number
  blundersPer100: number
  mistakesPer100: number
  inaccPer100: number
}

export const PHASE_LABEL: Record<Phase, string> = {
  opening: 'Opening',
  middlegame: 'Middlegame',
  endgame: 'Endgame',
}

export function phaseTable(ags: AnalyzedGame[]): PhaseRow[] {
  const moves = ags.flatMap(userMoves)
  return (['opening', 'middlegame', 'endgame'] as Phase[]).map((phase) => {
    const ms = moves.filter((m) => m.phase === phase && m.cls !== 'book')
    const per100 = (c: MoveClass[]) => (ms.length ? (ms.filter((m) => c.includes(m.cls)).length / ms.length) * 100 : 0)
    return {
      phase,
      label: PHASE_LABEL[phase],
      moves: ms.length,
      avgLoss: mean(ms.map((m) => m.wcLoss)),
      accuracy: mean(ms.map((m) => m.accuracy)),
      blundersPer100: per100(['blunder']),
      mistakesPer100: per100(['mistake', 'miss']),
      inaccPer100: per100(['inaccuracy']),
    }
  })
}

export interface ClockBucket {
  label: string
  moves: number
  blunderRate: number
  errorRate: number
  avgLoss: number
}

export function clockBuckets(ags: AnalyzedGame[]): ClockBucket[] {
  const buckets = [
    { label: '> 50%', test: (f: number) => f > 0.5 },
    { label: '25–50%', test: (f: number) => f > 0.25 && f <= 0.5 },
    { label: '10–25%', test: (f: number) => f > 0.1 && f <= 0.25 },
    { label: '< 10%', test: (f: number) => f <= 0.1 },
  ]
  const data = buckets.map((b) => ({ ...b, ms: [] as MoveInfo[] }))
  for (const ag of ags) {
    if (!ag.game.initial) continue
    for (const m of userMoves(ag)) {
      if (m.clock === undefined || m.cls === 'book') continue
      const f = m.clock / ag.game.initial
      data.find((b) => b.test(f))?.ms.push(m)
    }
  }
  return data.map((b) => ({
    label: b.label,
    moves: b.ms.length,
    blunderRate: b.ms.length ? (b.ms.filter((m) => m.cls === 'blunder').length / b.ms.length) * 100 : 0,
    errorRate: b.ms.length
      ? (b.ms.filter((m) => ['blunder', 'mistake', 'miss'].includes(m.cls)).length / b.ms.length) * 100
      : 0,
    avgLoss: mean(b.ms.map((m) => m.wcLoss)),
  }))
}

export function thinkTimeBuckets(ags: AnalyzedGame[]) {
  const edges = [
    { label: '< 2 s', lo: 0, hi: 2 },
    { label: '2–5 s', lo: 2, hi: 5 },
    { label: '5–15 s', lo: 5, hi: 15 },
    { label: '15–45 s', lo: 15, hi: 45 },
    { label: '> 45 s', lo: 45, hi: Infinity },
  ]
  const moves = ags.flatMap(userMoves).filter((m) => m.thinkTime !== undefined && m.cls !== 'book')
  return edges.map((e) => {
    const ms = moves.filter((m) => m.thinkTime! >= e.lo && m.thinkTime! < e.hi)
    return {
      label: e.label,
      moves: ms.length,
      errorRate: ms.length ? (ms.filter((m) => ['blunder', 'mistake', 'miss'].includes(m.cls)).length / ms.length) * 100 : 0,
    }
  })
}

export function endgameProfile(ags: AnalyzedGame[]) {
  const eg = ags.filter((a) => a.analysis?.reachedEndgame)
  const winning = eg.filter((a) => (a.analysis!.endgameStartCp ?? 0) >= 200)
  const equal = eg.filter((a) => Math.abs(a.analysis!.endgameStartCp ?? 0) < 200)
  const losing = eg.filter((a) => (a.analysis!.endgameStartCp ?? 0) <= -200)
  const byType = [...groupBy(eg, (a) => a.analysis!.endgameType ?? 'Mixed')].map(([type, list]) => ({
    type,
    ...wdl(list.map((a) => a.game)),
    accuracy: mean(
      list.flatMap((a) => userMoves(a).filter((m) => m.phase === 'endgame')).map((m) => m.accuracy),
    ),
  }))
  return {
    reached: eg.length,
    reachedPct: ags.filter((a) => a.analysis).length ? (eg.length / ags.filter((a) => a.analysis).length) * 100 : 0,
    conversion: winning.length ? (winning.filter((a) => a.game.result === 'win').length / winning.length) * 100 : NaN,
    winningCount: winning.length,
    holdRate: losing.length ? (losing.filter((a) => a.game.result !== 'loss').length / losing.length) * 100 : NaN,
    losingCount: losing.length,
    equalScore: wdl(equal.map((a) => a.game)).score,
    equalCount: equal.length,
    byType: byType.sort((a, b) => b.games - a.games),
  }
}

export const PIECE_LABEL: Record<string, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
}

export function pieceErrors(ags: AnalyzedGame[]) {
  const moves = ags.flatMap(userMoves).filter((m) => m.cls !== 'book')
  return Object.keys(PIECE_LABEL).map((p) => {
    const ms = moves.filter((m) => m.piece === p)
    const errs = ms.filter((m) => ['blunder', 'mistake', 'miss'].includes(m.cls)).length
    return { piece: p, label: PIECE_LABEL[p], moves: ms.length, errors: errs, rate: ms.length ? (errs / ms.length) * 100 : 0 }
  })
}

/* ---------------- Activity ---------------- */

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function activityGrid(games: Game[]) {
  const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ games: 0, points: 0 })))
  for (const g of games) {
    const d = new Date(g.playedAt)
    const wd = (d.getDay() + 6) % 7
    grid[wd][d.getHours()].games++
    grid[wd][d.getHours()].points += scoreOf(g.result)
  }
  return grid
}

export function byHourBlock(games: Game[]) {
  const blocks = [
    { label: 'Night', sub: '0–6h', from: 0, to: 6 },
    { label: 'Morning', sub: '6–12h', from: 6, to: 12 },
    { label: 'Afternoon', sub: '12–18h', from: 12, to: 18 },
    { label: 'Evening', sub: '18–24h', from: 18, to: 24 },
  ]
  return blocks.map((b) => {
    const gs = games.filter((g) => {
      const h = new Date(g.playedAt).getHours()
      return h >= b.from && h < b.to
    })
    return { ...b, ...wdl(gs) }
  })
}

/** Splits games into sessions (gap > 45 min) and returns chronological sessions. */
export function sessions(games: Game[]): Game[][] {
  const sorted = [...games].sort((a, b) => a.playedAt - b.playedAt)
  const out: Game[][] = []
  for (const g of sorted) {
    const cur = out[out.length - 1]
    if (cur && g.playedAt - cur[cur.length - 1].playedAt < 45 * 60 * 1000) cur.push(g)
    else out.push([g])
  }
  return out
}

export function afterResult(games: Game[]) {
  const res: Record<Result, Game[]> = { win: [], draw: [], loss: [] }
  for (const s of sessions(games)) {
    for (let i = 1; i < s.length; i++) res[s[i - 1].result].push(s[i])
  }
  return {
    afterWin: wdl(res.win),
    afterDraw: wdl(res.draw),
    afterLoss: wdl(res.loss),
    afterTwoLosses: wdl(
      sessions(games).flatMap((s) => s.filter((_, i) => i >= 2 && s[i - 1].result === 'loss' && s[i - 2].result === 'loss')),
    ),
  }
}

export function bySessionIndex(games: Game[]) {
  const rows = [
    { label: '1st', test: (i: number) => i === 0 },
    { label: '2nd', test: (i: number) => i === 1 },
    { label: '3rd', test: (i: number) => i === 2 },
    { label: '4th–5th', test: (i: number) => i >= 3 && i <= 4 },
    { label: '6th+', test: (i: number) => i >= 5 },
  ]
  const ss = sessions(games)
  return rows.map((r) => ({ label: r.label, ...wdl(ss.flatMap((s) => s.filter((_, i) => r.test(i)))) }))
}

export const SPEED_LABEL: Record<Speed, string> = {
  bullet: 'Bullet',
  blitz: 'Blitz',
  rapid: 'Rapid',
  classical: 'Classical',
  daily: 'Daily',
}

export function ratingSeries(games: Game[]) {
  const sorted = [...games].sort((a, b) => a.playedAt - b.playedAt)
  return sorted.map((g, i) => ({
    i,
    date: g.playedAt,
    speed: g.speed,
    rating: userRating(g),
  }))
}

export function mainSpeed(games: Game[]): Speed | undefined {
  const counts = groupBy(games, (g) => g.speed)
  let best: Speed | undefined
  let n = 0
  for (const [k, v] of counts) {
    if (v.length > n) {
      best = k as Speed
      n = v.length
    }
  }
  return best
}
