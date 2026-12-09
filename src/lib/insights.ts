import {
  afterResult,
  bySessionIndex,
  clockBuckets,
  endgameProfile,
  openingTable,
  phaseTable,
  pieceErrors,
  thinkTimeBuckets,
  userMoves,
  wdl,
  byHourBlock,
} from './stats'
import type { AnalyzedGame } from './types'

export type InsightTone = 'bad' | 'warn' | 'good'

export interface Insight {
  id: string
  title: string
  detail: string
  tip: string
  tone: InsightTone
  severity: number // higher = more important
  area: 'Openings' | 'Phases' | 'Time' | 'Mindset' | 'Tactics' | 'Endgames'
  link?: string
}

const pct = (x: number) => `${Math.round(x)}%`

export function buildInsights(ags: AnalyzedGame[]): Insight[] {
  const out: Insight[] = []
  const games = ags.map((a) => a.game)
  const analyzed = ags.filter((a) => a.analysis)
  const total = wdl(games)
  if (games.length < 5) return out

  // ---------- Openings ----------
  const openings = openingTable(ags, 'family').filter((o) => o.games >= 5)
  const worst = [...openings].sort((a, b) => a.score - b.score)[0]
  if (worst && worst.score < total.score - 10) {
    out.push({
      id: 'worst-opening',
      area: 'Openings',
      tone: 'bad',
      severity: (total.score - worst.score) * Math.sqrt(worst.games) * 0.6,
      title: `${worst.name} as ${worst.color} is costing you points`,
      detail: `You score ${pct(worst.score)} in ${worst.games} games, against your average of ${pct(total.score)}.`,
      tip: 'Use the opening tree to find the move where these games go wrong, and prepare a concrete line.',
      link: '#/openings',
    })
  }
  const best = [...openings].sort((a, b) => b.score - a.score)[0]
  if (best && best.score > total.score + 10 && best !== worst) {
    out.push({
      id: 'best-opening',
      area: 'Openings',
      tone: 'good',
      severity: 4,
      title: `Your weapon: ${best.name} (${best.color})`,
      detail: `You score ${pct(best.score)} in ${best.games} games.`,
      tip: 'Steer your games toward these structures whenever you can.',
      link: '#/openings',
    })
  }

  if (analyzed.length >= 5) {
    // ---------- Phases ----------
    const phases = phaseTable(analyzed).filter((p) => p.moves >= 30)
    if (phases.length >= 2) {
      const sorted = [...phases].sort((a, b) => b.avgLoss - a.avgLoss)
      const [w, ...rest] = sorted
      const others = rest.reduce((a, p) => a + p.avgLoss, 0) / rest.length
      if (w.avgLoss > others * 1.3) {
        out.push({
          id: 'weak-phase',
          area: 'Phases',
          tone: 'bad',
          severity: (w.avgLoss / Math.max(others, 0.5)) * 8,
          title: `Your weak spot is the ${w.label.toLowerCase()}`,
          detail: `Average accuracy ${pct(w.accuracy)} and ${w.blundersPer100.toFixed(1)} blunders per 100 moves in this phase.`,
          tip:
            w.phase === 'endgame'
              ? 'Spend short sessions on technical endgames: rook and pawns, active king, opposition.'
              : w.phase === 'opening'
                ? 'Study the typical plans of your openings, not just the moves.'
                : 'Before every move, ask: what is my opponent threatening? Which pieces are left undefended?',
          link: '#/phases',
        })
      }
    }

    // ---------- Time trouble ----------
    const clocks = clockBuckets(analyzed)
    const calm = clocks[0]
    const panic = clocks[3]
    if (panic.moves >= 20 && calm.moves >= 50 && panic.errorRate > calm.errorRate * 1.8) {
      out.push({
        id: 'time-trouble',
        area: 'Time',
        tone: 'bad',
        severity: (panic.errorRate / Math.max(calm.errorRate, 0.5)) * 4,
        title: 'You fall apart when short on time',
        detail: `With under 10% of your clock left, ${pct(panic.errorRate)} of your moves are errors (${pct(calm.errorRate)} with plenty of time).`,
        tip: 'Spend less time on the opening and obvious moves; save your clock for critical moments.',
        link: '#/phases',
      })
    }
    const think = thinkTimeBuckets(analyzed)
    const fast = think[0]
    const mid = think[2]
    if (fast.moves >= 40 && mid.moves >= 30 && fast.errorRate > mid.errorRate * 1.5) {
      out.push({
        id: 'impulsive',
        area: 'Time',
        tone: 'warn',
        severity: (fast.errorRate / Math.max(mid.errorRate, 0.5)) * 3,
        title: 'You move too fast at key moments',
        detail: `Moves made in under 2 s are errors ${pct(fast.errorRate)} of the time, against ${pct(mid.errorRate)} when you think for 5 to 15 s.`,
        tip: 'Before moving, do a 3-second blunder check: checks, captures and threats.',
        link: '#/phases',
      })
    }

    // ---------- Blown wins ----------
    const blown = analyzed.filter((a) => a.analysis!.blownWin)
    const hadWinning = analyzed.filter((a) => a.analysis!.maxUserCp >= 300)
    if (blown.length >= 3 && hadWinning.length) {
      const rate = (blown.length / hadWinning.length) * 100
      out.push({
        id: 'blown-wins',
        area: 'Mindset',
        tone: rate > 25 ? 'bad' : 'warn',
        severity: rate * 0.35 + blown.length,
        title: `You let winning positions slip`,
        detail: `${blown.length} of the ${hadWinning.length} games where you were clearly winning (+3) did not end in a win (${pct(rate)}).`,
        tip: 'When you are winning, simplify: trade pieces, kill counterplay and skip the prettiest finish.',
        link: '#/games?filter=blown',
      })
    }

    // ---------- Missed mates ----------
    const missed = analyzed.flatMap((a) => userMoves(a).filter((m) => m.missedMate))
    if (missed.length >= 2) {
      out.push({
        id: 'missed-mates',
        area: 'Tactics',
        tone: 'warn',
        severity: missed.length * 1.5,
        title: `${missed.length} missed mates`,
        detail: 'You had a forced mate in 5 moves or fewer and did not find it.',
        tip: 'Train these exact positions: mating patterns stick through repetition.',
        link: '#/train/mates',
      })
    }

    // ---------- Pieces ----------
    const pieces = pieceErrors(analyzed).filter((p) => p.moves >= 40)
    const avgRate = pieces.reduce((a, p) => a + p.errors, 0) / Math.max(1, pieces.reduce((a, p) => a + p.moves, 0)) * 100
    const worstPiece = [...pieces].sort((a, b) => b.rate - a.rate)[0]
    if (worstPiece && worstPiece.errors >= 5 && worstPiece.rate >= 4 && worstPiece.rate > avgRate * 1.5) {
      out.push({
        id: 'piece',
        area: 'Tactics',
        tone: 'warn',
        severity: (worstPiece.rate / Math.max(avgRate, 0.5)) * 3,
        title: `Your errors cluster on the ${worstPiece.label.toLowerCase()}`,
        detail: `${pct(worstPiece.rate)} of your ${worstPiece.label.toLowerCase()} moves are errors (average: ${pct(avgRate)}).`,
        tip: `Before moving the ${worstPiece.label.toLowerCase()}, check which squares it stops defending.`,
      })
    }

    // ---------- Endgames ----------
    const eg = endgameProfile(analyzed)
    if (eg.winningCount >= 4 && eg.conversion < 75) {
      out.push({
        id: 'conversion',
        area: 'Endgames',
        tone: 'bad',
        severity: (75 - eg.conversion) * 0.4 + eg.winningCount * 0.3,
        title: 'You struggle to convert won endgames',
        detail: `You win only ${pct(eg.conversion)} of the endgames you reach with a clear advantage (${eg.winningCount} games).`,
        tip: 'Practise the technique: activate the king, create a passed pawn and push it with support.',
        link: '#/phases',
      })
    }
  }

  // ---------- Tilt ----------
  const ar = afterResult(games)
  if (ar.afterLoss.games >= 8 && ar.afterWin.games >= 8 && ar.afterLoss.score < ar.afterWin.score - 10) {
    out.push({
      id: 'tilt',
      area: 'Mindset',
      tone: 'bad',
      severity: (ar.afterWin.score - ar.afterLoss.score) * 0.5,
      title: 'Losses get to you (tilt)',
      detail: `After a loss you score ${pct(ar.afterLoss.score)}; after a win, ${pct(ar.afterWin.score)}.`,
      tip: 'Simple rule: after two losses in a row, take 15 minutes off before the next game.',
      link: '#/activity',
    })
  }

  const si = bySessionIndex(games)
  const first = si[0]
  const late = si[4]
  if (late.games >= 8 && first.games >= 8 && late.score < first.score - 10) {
    out.push({
      id: 'fatigue',
      area: 'Mindset',
      tone: 'warn',
      severity: (first.score - late.score) * 0.4,
      title: 'You play worse in long sessions',
      detail: `From the 6th game in a row you score ${pct(late.score)}, against ${pct(first.score)} in the first.`,
      tip: 'Keep sessions to 4 or 5 games, or take breaks between blocks.',
      link: '#/activity',
    })
  }

  const hours = byHourBlock(games).filter((h) => h.games >= 8)
  const worstHour = [...hours].sort((a, b) => a.score - b.score)[0]
  if (worstHour && worstHour.score < total.score - 10) {
    out.push({
      id: 'hour',
      area: 'Mindset',
      tone: 'warn',
      severity: (total.score - worstHour.score) * 0.3,
      title: `You play worse in the ${worstHour.label.toLowerCase()} (${worstHour.sub})`,
      detail: `You score ${pct(worstHour.score)} in ${worstHour.games} games in that window.`,
      tip: 'If you can, save important games for your best time of day.',
      link: '#/activity',
    })
  }

  const white = wdl(games.filter((g) => g.userColor === 'white'))
  const black = wdl(games.filter((g) => g.userColor === 'black'))
  if (white.games >= 8 && black.games >= 8 && Math.abs(white.score - black.score) > 12) {
    const weak = white.score < black.score ? 'white' : 'black'
    out.push({
      id: 'color',
      area: 'Openings',
      tone: 'warn',
      severity: Math.abs(white.score - black.score) * 0.3,
      title: `Big performance gap with ${weak}`,
      detail: `With white ${pct(white.score)}, with black ${pct(black.score)}.`,
      tip: `Review your repertoire with ${weak}: you probably leave the opening in worse positions.`,
      link: '#/openings',
    })
  }

  return out.sort((a, b) => {
    if ((a.tone === 'good') !== (b.tone === 'good')) return a.tone === 'good' ? 1 : -1
    return b.severity - a.severity
  })
}
