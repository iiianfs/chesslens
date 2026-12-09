import { Chess } from 'chess.js'
import type { EnginePool } from './engine'
import type { Color, Eval, Game, GameAnalysis, MoveClass, MoveInfo, Phase } from './types'

export interface ReplayedPly {
  san: string
  uci: string
  piece: string
  color: Color
  fenBefore: string
  fenAfter: string
}

/** Replays SAN moves and returns FEN before/after each ply. Stops at the first illegal move. */
export function replay(sans: string[]): { fens: string[]; plies: ReplayedPly[] } {
  const chess = new Chess()
  const fens = [chess.fen()]
  const plies: ReplayedPly[] = []
  for (const san of sans) {
    const before = chess.fen()
    let mv
    try {
      mv = chess.move(san)
    } catch {
      break
    }
    const after = chess.fen()
    fens.push(after)
    plies.push({
      san: mv.san,
      uci: mv.from + mv.to + (mv.promotion ?? ''),
      piece: mv.piece,
      color: mv.color === 'w' ? 'white' : 'black',
      fenBefore: before,
      fenAfter: after,
    })
  }
  return { fens, plies }
}

/** Lichess win-chance formula: 0..100 for the given cp (mover's perspective). */
export function winChance(cp: number): number {
  const c = Math.max(-1000, Math.min(1000, cp))
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * c)) - 1)
}

export function moveAccuracy(wcLoss: number): number {
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * wcLoss) - 3.1669))
}

function countMajorsMinors(fen: string): { mm: number; pieces: Record<string, number> } {
  const board = fen.split(' ')[0]
  const pieces: Record<string, number> = {}
  let mm = 0
  for (const ch of board) {
    if (/[nbrqNBRQ]/.test(ch)) mm++
    if (/[pnbrqPNBRQ]/.test(ch)) pieces[ch.toLowerCase()] = (pieces[ch.toLowerCase()] ?? 0) + 1
  }
  return { mm, pieces }
}

export function phaseOf(fen: string, ply: number): Phase {
  const { mm } = countMajorsMinors(fen)
  if (mm <= 6) return 'endgame'
  if (ply < 24 && mm > 10) return 'opening'
  return 'middlegame'
}

export function endgameType(fen: string): string {
  const { pieces } = countMajorsMinors(fen)
  const q = pieces.q ?? 0
  const r = pieces.r ?? 0
  const minor = (pieces.n ?? 0) + (pieces.b ?? 0)
  if (!q && !r && !minor) return 'Pawns'
  if (q && !r && !minor) return 'Queens'
  if (r && !q && !minor) return 'Rooks'
  if (minor && !q && !r) return 'Minor pieces'
  if (r && minor && !q) return 'Rook + minor'
  return 'Mixed'
}

export interface ClassifyCtx {
  isBook: boolean
  isBest: boolean
  /** mover's win chance before and after the move (0..100) */
  wcBefore: number
  wcAfter: number
  sacrifice: boolean
}

/**
 * chess.com-style move classes. "Brilliant" is a sound sacrifice that is (near) best and keeps the
 * position at least balanced; "great" is the best move right after the opponent erred, i.e. the
 * move that punishes a mistake (the mirror of a "miss").
 */
export function classify(wcLoss: number, prevOppLoss: number, ctx: ClassifyCtx): MoveClass {
  if (wcLoss >= 30) return 'blunder'
  if (prevOppLoss >= 20 && wcLoss >= 10) return 'miss'
  if (wcLoss >= 20) return 'mistake'
  if (wcLoss >= 10) return 'inaccuracy'
  if (ctx.isBook && wcLoss < 5) return 'book'
  const top = ctx.isBest || wcLoss <= 1
  if (top && ctx.sacrifice && wcLoss <= 2 && ctx.wcAfter >= 50 && ctx.wcBefore < 97) return 'brilliant'
  if (top && prevOppLoss >= 15 && ctx.wcAfter >= 55) return 'great'
  if (top) return 'best'
  if (wcLoss <= 3) return 'excellent'
  return 'good'
}

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

/** Pieces of `side` worth 3+ that the opponent can win: attacked and undefended, or attacked by something cheaper. */
function hangingPieces(chess: Chess, side: 'w' | 'b'): Map<string, number> {
  const out = new Map<string, number>()
  const opp = side === 'w' ? 'b' : 'w'
  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq || sq.color !== side || VALUE[sq.type] < 3) continue
      const attackers = chess.attackers(sq.square, opp)
      if (!attackers.length) continue
      const cheapest = Math.min(...attackers.map((a) => VALUE[chess.get(a)!.type] || 100))
      const defended = chess.attackers(sq.square, side).length > 0
      const loss = defended ? VALUE[sq.type] - cheapest : VALUE[sq.type]
      if (loss >= 2) out.set(sq.square, loss)
    }
  }
  return out
}

/** True when the move leaves material en prise that was not already hanging, beyond what it captured. */
export function isSacrifice(fenBefore: string, uci: string): boolean {
  try {
    const chess = new Chess(fenBefore)
    const side = chess.turn()
    const before = hangingPieces(chess, side)
    const mv = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    if (mv.promotion) return false
    if (chess.isCheckmate()) return false
    const gained = mv.captured ? VALUE[mv.captured] : 0
    const after = hangingPieces(chess, side)
    let worst = 0
    for (const [sq, loss] of after) {
      const fresh = sq === mv.to || !before.has(sq)
      if (fresh) worst = Math.max(worst, loss)
    }
    return worst - gained >= 2
  } catch {
    return false
  }
}

function gameAccuracy(accs: number[]): number {
  if (!accs.length) return 0
  const mean = accs.reduce((a, b) => a + b, 0) / accs.length
  const harmonic = accs.length / accs.reduce((a, b) => a + 1 / Math.max(b, 1), 0)
  return (mean + harmonic) / 2
}

/** Evaluates all positions of a game (using lichess evals when present). */
export async function evaluateGame(
  game: Game,
  engine: EnginePool,
  depth: number,
): Promise<Eval[]> {
  const { fens } = replay(game.sans)
  const provided = game.providedEvals
  if (provided && provided.length >= fens.length - 2) {
    const evals: Eval[] = [{ cp: 20 }]
    for (let i = 1; i < fens.length; i++) {
      const p = provided[i - 1]
      if (p) evals.push(p)
      else evals.push(await engine.evaluate(fens[i], depth))
    }
    return evals
  }
  return Promise.all(fens.map((f) => engine.evaluate(f, depth).then((r) => ({ cp: r.cp, mate: r.mate, best: r.best }))))
}

export function buildAnalysis(game: Game, evals: Eval[]): GameAnalysis {
  const { plies } = replay(game.sans)
  const moves: MoveInfo[] = []
  const accs: Record<Color, number[]> = { white: [], black: [] }
  let prevLoss = 0
  let reachedEndgame = false
  let endgameStartCp: number | undefined
  let egType: string | undefined
  const us = game.userColor === 'white' ? 1 : -1

  plies.forEach((p, i) => {
    const s = p.color === 'white' ? 1 : -1
    const before = evals[i]
    const after = evals[i + 1] ?? before
    const wcBefore = winChance(before.cp * s)
    const wcAfter = winChance(after.cp * s)
    const wcLoss = Math.max(0, wcBefore - wcAfter)
    const acc = moveAccuracy(wcLoss)
    const isBook = i < game.opening.ply
    const isBest = before.best === p.uci
    const sacrifice = !isBook && wcLoss <= 2 && isSacrifice(p.fenBefore, p.uci)
    const cls = classify(wcLoss, prevLoss, { isBook, isBest, wcBefore, wcAfter, sacrifice })
    const phase = phaseOf(p.fenBefore, i)

    if (phase === 'endgame' && !reachedEndgame) {
      reachedEndgame = true
      endgameStartCp = before.cp * us
      egType = endgameType(p.fenBefore)
    }

    const mateForMover = before.mate !== undefined && before.mate * s > 0 && Math.abs(before.mate) <= 5
    const stillMate = after.mate !== undefined && after.mate * s > 0
    const missedMate = mateForMover && !stillMate && !p.san.includes('#')

    let clock: number | undefined
    let thinkTime: number | undefined
    if (game.clocks && game.clocks[i] !== undefined) {
      clock = game.clocks[i]
      const prev = i >= 2 ? game.clocks[i - 2] : game.initial
      thinkTime = Math.max(0, prev - clock + (i >= 2 ? game.increment : 0))
    }

    if (!isBook) accs[p.color].push(acc)
    moves.push({
      ply: i,
      san: p.san,
      uci: p.uci,
      color: p.color,
      piece: p.piece,
      fenBefore: p.fenBefore,
      phase,
      wcLoss,
      accuracy: acc,
      cls,
      clock,
      thinkTime,
      missedMate,
      best: before.best,
      sacrifice,
    })
    prevLoss = wcLoss
  })

  const userCps = evals.map((e) => e.cp * us)
  // ignore the final position: a forced mate there means the game simply ended
  const maxUserCp = Math.max(...userCps.slice(0, -1), 0)
  const minUserCp = Math.min(...userCps.slice(0, -1), 0)
  const accuracy = { white: gameAccuracy(accs.white), black: gameAccuracy(accs.black) }

  return {
    gameId: game.id,
    evals,
    moves,
    accuracy,
    userAccuracy: accuracy[game.userColor],
    blownWin: maxUserCp >= 300 && game.result !== 'win',
    comeback: minUserCp <= -300 && game.result === 'win',
    maxUserCp,
    reachedEndgame,
    endgameStartCp,
    endgameType: egType,
  }
}
