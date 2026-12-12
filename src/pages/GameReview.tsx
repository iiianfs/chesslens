import { Chess } from 'chess.js'
import {
  ArrowLeft,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Dumbbell,
  ExternalLink,
  Eye,
  FlipVertical2,
  RotateCcw,
  Undo2,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Area, AreaChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Board, MiniBoard, type BoardArrow } from '../components/Board'
import { ClsBadge, Empty, Res, Seg } from '../components/ui'
import { buildAnalysis, classify, evaluateGame, isSacrifice, replay, winChance } from '../lib/analysis'
import { getInteractiveEngine, getLiveEngine, type EngineResult } from '../lib/engine'
import { SPEED_LABEL } from '../lib/stats'
import { useStore } from '../lib/store'
import { buildExercises, GAME_MODE } from '../lib/training'
import type { Color, Game, GameAnalysis, MoveClass } from '../lib/types'
import { CLASS_META, CLASS_ORDER, accColor, fmtDate, fmtEval, squareHighlight, tok, uciToSan } from '../components/helpers'

interface VarMove {
  uci: string
  san: string
  fen: string
  color: Color
  cls?: MoveClass
  loss?: number
}

interface Variation {
  base: number
  moves: VarMove[]
}

type RetryState = { i: number; status: 'idle' | 'checking' | 'correct' | 'wrong'; tried?: string; fen: string }

/** The live lines keep deepening up to here; each finished depth is drawn as it arrives. */
const LIVE_DEPTH = 22
/** depth at which the engine's arrow reaches full strength */
const LIVE_FIRM_DEPTH = 18
/** a second or third engine line gets its own arrow when it is this close to the best, in centipawns */
const ALT_WITHIN_CP = 40
const notable = (c: MoveClass) => !['best', 'excellent', 'good', 'book'].includes(c)

export function GameReview({ id, ply }: { id: string; ply: string | null }) {
  const s = useStore()
  const game = s.games.find((g) => g.id === id)
  if (!game) return <Empty>Game not found.</Empty>
  return <ReviewBoard game={game} initialPly={ply} back={{ href: '#/games', label: 'Games' }} />
}

/**
 * The analysis board for one game: classified moves, live engine, variations, retry and summary.
 * Works for a loaded player's games (bulk analysis is reused) and for imported ones (analysed here).
 */
export function ReviewBoard({
  game,
  initialPly,
  back,
  heading,
}: {
  game: Game
  initialPly?: string | null
  back?: { href: string; label: string }
  /** replaces the page head, for pages that bring their own */
  heading?: 'none'
}) {
  const s = useStore()
  const inStore = s.games.some((g) => g.id === game.id)
  const stored = inStore ? s.analyses[game.id] : undefined
  const [local, setLocal] = useState<GameAnalysis | undefined>()
  const analysis = stored ?? local
  const { fens, plies } = useMemo(() => replay(game?.sans ?? []), [game])
  const [ply, setPly] = useState(() => (initialPly ? Math.min(Number(initialPly), fens.length - 1) : 0))
  const [orientation, setOrientation] = useState<Color>(game?.userColor ?? 'white')
  const [variation, setVariation] = useState<Variation | null>(null)
  const [varIdx, setVarIdx] = useState(0)
  const [retry, setRetry] = useState<RetryState | null>(null)
  const [engineOn, setEngineOn] = useState(true)
  const [live, setLive] = useState<{ fen: string; r: EngineResult } | null>(null)
  const [showBest, setShowBest] = useState(false)
  const [tab, setTab] = useState<'moves' | 'summary'>('moves')

  // analyse on demand if bulk analysis hasn't reached this game yet
  useEffect(() => {
    if (stored) return
    let alive = true
    evaluateGame(game, getInteractiveEngine(), s.depth)
      .then((ev) => alive && setLocal(buildAnalysis(game, ev)))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [game, stored, s.depth])

  const fen = retry ? retry.fen : variation ? (varIdx === 0 ? fens[variation.base] : variation.moves[varIdx - 1].fen) : fens[ply]

  // live multi-line engine for whatever is on the board: shows a move within moments, then refines it depth by depth;
  // leaving the position stops its search so the next one starts at once
  useEffect(() => {
    if (!engineOn || !fen) return
    let alive = true
    let stop = () => {}
    const t = setTimeout(() => {
      const a = getLiveEngine().analyse(fen, LIVE_DEPTH, 3, (r) => alive && setLive({ fen, r }))
      a.result.catch(() => {})
      stop = a.stop
    }, 60)
    return () => {
      alive = false
      clearTimeout(t)
      stop()
    }
  }, [fen, engineOn])

  const [bestFor, setBestFor] = useState(ply)
  if (bestFor !== ply) {
    setBestFor(ply)
    setShowBest(false)
  }

  const exitVariation = () => {
    if (variation) setPly(variation.base)
    setVariation(null)
    setVarIdx(0)
  }

  const step = (d: number) => {
    if (retry) return
    if (variation) {
      const n = varIdx + d
      if (n < 0) exitVariation()
      else setVarIdx(Math.min(variation.moves.length, n))
      return
    }
    setPly((p) => Math.max(0, Math.min(fens.length - 1, p + d)))
  }

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'ArrowRight') step(1)
      else if (e.key === 'ArrowLeft') step(-1)
      else if (e.key === 'Home') {
        if (variation) setVarIdx(0)
        else setPly(0)
      } else if (e.key === 'End') {
        if (variation) setVarIdx(variation.moves.length)
        else setPly(fens.length - 1)
      }
      else if (e.key === 'Escape') {
        setRetry(null)
        exitVariation()
      } else return
      e.preventDefault()
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  })

  /* ---------- moves on the board ---------- */

  const classifyVarMove = async (before: string, mv: VarMove) => {
    const eng = getInteractiveEngine()
    try {
      const [a, b] = await Promise.all([eng.evaluate(before, 12), eng.evaluate(mv.fen, 12)])
      const sgn = mv.color === 'white' ? 1 : -1
      const wcBefore = winChance(a.cp * sgn)
      const wcAfter = winChance(b.cp * sgn)
      const loss = Math.max(0, wcBefore - wcAfter)
      const cls = classify(loss, 0, {
        isBook: false,
        isBest: a.best === mv.uci,
        wcBefore,
        wcAfter,
        sacrifice: loss <= 2 && isSacrifice(before, mv.uci),
      })
      setVariation((v) =>
        v ? { ...v, moves: v.moves.map((m) => (m.fen === mv.fen && m.uci === mv.uci ? { ...m, cls, loss } : m)) } : v,
      )
    } catch {
      /* cancelled */
    }
  }

  const playUcis = (startFen: string, ucis: string[]) => {
    const c = new Chess(startFen)
    const out: VarMove[] = []
    for (const u of ucis) {
      try {
        const before = c.fen()
        const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
        out.push({ uci: u, san: m.san, fen: c.fen(), color: before.split(' ')[1] === 'w' ? 'white' : 'black' })
      } catch {
        break
      }
    }
    return out
  }

  /** Adds moves from the current position as a variation (or follows the game if they match it). */
  const pushMoves = (ucis: string[]) => {
    if (!variation && ucis.length === 1 && plies[ply]?.uci === ucis[0]) {
      setPly(ply + 1)
      return
    }
    const added = playUcis(fen, ucis)
    if (!added.length) return
    const base = variation ? variation : { base: ply, moves: [] }
    const kept = base.moves.slice(0, variation ? varIdx : 0)
    const next = { base: base.base, moves: [...kept, ...added] }
    setVariation(next)
    setVarIdx(next.moves.length)
    let before = fen
    for (const m of added) {
      void classifyVarMove(before, m)
      before = m.fen
    }
  }

  const onRetryMove = (uci: string, after: string) => {
    if (!retry || !analysis) return
    const i = retry.i
    const best = analysis.evals[i]?.best
    setRetry({ ...retry, fen: after, tried: uci, status: 'checking' })
    const sgn = plies[i].color === 'white' ? 1 : -1
    const done = (ok: boolean) => setRetry((r) => (r ? { ...r, status: ok ? 'correct' : 'wrong' } : r))
    if (uci === best || new Chess(after).isCheckmate()) return done(true)
    getInteractiveEngine()
      .evaluate(after, 13)
      .then((r) => done(winChance(analysis.evals[i].cp * sgn) - winChance(r.cp * sgn) < 4))
      .catch(() => done(false))
  }

  const onMove = (from: string, to: string): boolean => {
    const c = new Chess(fen)
    let mv
    try {
      mv = c.move({ from, to, promotion: 'q' })
    } catch {
      return false
    }
    const uci = mv.from + mv.to + (mv.promotion ?? '')
    if (retry) {
      if (retry.status !== 'idle' && retry.status !== 'wrong') return false
      onRetryMove(uci, c.fen())
      return true
    }
    pushMoves([uci])
    return true
  }

  const startRetry = (i: number) => {
    setVariation(null)
    setVarIdx(0)
    setRetry({ i, fen: fens[i], status: 'idle' })
  }

  /* ---------- what to draw ---------- */

  const mainMove = !variation && !retry && ply > 0 ? plies[ply - 1] : undefined
  const mainInfo = mainMove ? analysis?.moves[ply - 1] : undefined
  const varMove = variation && varIdx > 0 ? variation.moves[varIdx - 1] : undefined
  const liveHere = live && live.fen === fen ? live.r : null

  const highlights: Record<string, CSSProperties> = {}
  let badge: { square: string; cls: MoveClass } | undefined
  // the last move takes Lichess's highlight; its class shows as the badge on the square
  const lastMove = retry ? retry.tried : (varMove?.uci ?? mainMove?.uci)
  if (mainMove && mainInfo) badge = { square: mainMove.uci.slice(2, 4), cls: mainInfo.cls }
  if (varMove?.cls) badge = { square: varMove.uci.slice(2, 4), cls: varMove.cls }
  if (retry?.tried && retry.status !== 'idle' && retry.status !== 'checking') {
    const tone = retry.status === 'wrong' ? '--c-blunder' : '--c-best'
    highlights[retry.tried.slice(2, 4)] = squareHighlight(tone)
  }

  const arrows: BoardArrow[] = []
  const prevBest = mainInfo?.best && mainInfo.best !== mainMove?.uci ? mainInfo.best : undefined
  if (engineOn && liveHere?.best && !retry) {
    // the engine's arrow firms up as the search deepens; close alternatives show thinner and fainter
    const firm = Math.min(1, liveHere.depth / LIVE_FIRM_DEPTH)
    const top = liveHere.lines[0]
    liveHere.lines.slice(1).forEach((l, i) => {
      const u = l.pv[0]
      if (!u || !top || Math.abs(l.cp - top.cp) > ALT_WITHIN_CP || u === liveHere.best) return
      arrows.push({ from: u.slice(0, 2), to: u.slice(2, 4), color: '--arrow-engine', weight: 0.68, opacity: (0.42 - i * 0.12) * firm })
    })
    arrows.push({ from: liveHere.best.slice(0, 2), to: liveHere.best.slice(2, 4), color: '--arrow-engine', opacity: 0.45 + 0.45 * firm })
  }
  if (showBest && prevBest) arrows.push({ from: prevBest.slice(0, 2), to: prevBest.slice(2, 4), color: '--arrow-best' })

  const shownEval = liveHere ?? (!variation && !retry ? analysis?.evals[ply] : undefined)

  const top = orientation === 'white' ? game.black : game.white
  const bottom = orientation === 'white' ? game.white : game.black
  const topColor: Color = orientation === 'white' ? 'black' : 'white'
  const clockAt = (c: Color) => {
    if (!game.clocks) return undefined
    for (let j = Math.min(ply, plies.length) - 1; j >= 0; j--) if (plies[j].color === c) return game.clocks[j]
    return game.initial
  }

  const exerciseCount = analysis && inStore ? buildExercises([{ game, analysis }]).filter(GAME_MODE.filter).length : 0
  const toMove: Color = fen?.split(' ')[1] === 'b' ? 'black' : 'white'

  // the verdict panel takes the colour of the move it judges
  const verdictCls: MoveClass | undefined = retry
    ? retry.status === 'wrong'
      ? 'blunder'
      : retry.status === 'correct'
        ? 'best'
        : undefined
    : variation
      ? varMove?.cls
      : mainInfo?.cls
  const verdictStyle = verdictCls ? ({ '--rv-tone': CLASS_META[verdictCls].color } as CSSProperties) : undefined

  // keep the current move in view inside the move list, without scrolling the page
  const listRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const list = listRef.current
    const el = list?.querySelector<HTMLElement>('.mv.on')
    if (!list || !el) return
    const top = el.offsetTop
    const bottom = top + el.offsetHeight
    if (top >= list.scrollTop && bottom <= list.scrollTop + list.clientHeight) return
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    list.scrollTo({ top: Math.max(0, top - list.clientHeight / 2 + el.offsetHeight / 2), behavior: smooth ? 'smooth' : 'auto' })
  }, [ply, tab, variation, retry])

  const pickPly = (p: number) => {
    setRetry(null)
    setVariation(null)
    setVarIdx(0)
    setPly(p)
  }

  return (
    <>
      <div className={`page-head rv-head ${heading === 'none' ? 'compact' : ''}`}>
        <div className="rv-head-text">
          {back && (
            <a href={back.href} className="back-link">
              <ArrowLeft size={14} /> {back.label}
            </a>
          )}
          <h1 className={heading === 'none' ? 'review-title' : 'page-title'}>
            {game.white.name} vs {game.black.name}
          </h1>
          <div className="meta rv-meta">
            <Res r={game.result} />
            <span>
              {game.opening.eco} {game.opening.name}
            </span>
            <span>{SPEED_LABEL[game.speed]}</span>
            <span>{fmtDate(game.playedAt)}</span>
          </div>
        </div>
        <div className="row wrap rv-head-actions">
          {exerciseCount > 0 && (
            <a className="btn" href={`#/train/game?game=${encodeURIComponent(game.id)}`}>
              <Dumbbell size={15} /> Train its {exerciseCount} mistakes
            </a>
          )}
          {game.url && (
            <a className="btn btn-ghost" href={game.url} target="_blank" rel="noreferrer">
              <ExternalLink size={14} /> View on {game.platform === 'lichess' ? 'Lichess' : 'Chess.com'}
            </a>
          )}
        </div>
      </div>

      <div className="rv-frame">
        <div className="analysis rv">
          <div className="rv-left">
            <div className="board-col rv-board">
              <PlayerStrip
                name={top.name}
                rating={top.rating}
                color={topColor}
                acc={analysis?.accuracy[topColor]}
                clock={clockAt(topColor)}
                toMove={toMove === topColor}
              />
              <div className="board-row">
                <EvalBar cp={shownEval?.cp ?? 0} mate={shownEval?.mate} orientation={orientation} />
                <Board
                  fen={fen}
                  orientation={orientation}
                  arrows={arrows}
                  highlights={highlights}
                  lastMove={lastMove}
                  badge={badge}
                  onMove={onMove}
                  id="analysis"
                />
              </div>
              <PlayerStrip
                name={bottom.name}
                rating={bottom.rating}
                color={orientation}
                acc={analysis?.accuracy[orientation]}
                clock={clockAt(orientation)}
                toMove={toMove === orientation}
              />
              <div className="board-controls">
                <button type="button" className="btn btn-icon rv-step" onClick={() => (variation ? setVarIdx(0) : setPly(0))} aria-label="Start" title="Start">
                  <ChevronFirst size={18} />
                </button>
                <button type="button" className="btn btn-icon rv-step" onClick={() => step(-1)} aria-label="Previous" title="Previous (left arrow)">
                  <ChevronLeft size={20} />
                </button>
                <button type="button" className="btn btn-icon rv-step" onClick={() => step(1)} aria-label="Next" title="Next (right arrow)">
                  <ChevronRight size={20} />
                </button>
                <button
                  type="button"
                  className="btn btn-icon rv-step"
                  onClick={() => (variation ? setVarIdx(variation.moves.length) : setPly(fens.length - 1))}
                  aria-label="End"
                  title="End"
                >
                  <ChevronLast size={18} />
                </button>
                <span className="spacer" />
                <button
                  type="button"
                  className={`btn btn-icon ${engineOn ? 'on' : ''}`}
                  onClick={() => setEngineOn((v) => !v)}
                  aria-pressed={engineOn}
                  aria-label="Engine"
                  title={engineOn ? 'Turn engine off' : 'Turn engine on'}
                >
                  <Cpu size={17} />
                </button>
                <button
                  type="button"
                  className="btn btn-icon"
                  onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
                  aria-label="Flip board"
                  title="Flip board"
                >
                  <FlipVertical2 size={17} />
                </button>
              </div>
            </div>

            {analysis && (
              <EvalGraph
                analysis={analysis}
                ply={variation ? variation.base : ply}
                onPick={(p) => {
                  setVariation(null)
                  setRetry(null)
                  setPly(p)
                }}
              />
            )}
          </div>

          <div className="rv-right">
            <section
              className={`panel move-card rv-verdict ${verdictCls ? 'toned' : ''}`}
              style={verdictStyle}
              aria-live="polite"
              key={retry ? `r${retry.i}` : variation ? `v${varIdx}` : `m${ply}`}
            >
              {retry ? (
                <RetryCard
                  retry={retry}
                  san={plies[retry.i].san}
                  bestSan={analysis?.evals[retry.i]?.best ? uciToSan(fens[retry.i], analysis.evals[retry.i].best!) : undefined}
                  onAgain={() => setRetry({ i: retry.i, fen: fens[retry.i], status: 'idle' })}
                  onReveal={() => {
                    setRetry(null)
                    setPly(retry.i + 1)
                    setTimeout(() => setShowBest(true), 0)
                  }}
                  onExit={() => setRetry(null)}
                />
              ) : variation ? (
                <div>
                  <div className="rv-verdict-head">
                    {varMove?.cls && <ClsBadge cls={varMove.cls} size={36} />}
                    <div className="move-head">
                      {varMove ? (
                        <>
                          {varMove.san}{' '}
                          {varMove.cls ? (
                            <span style={{ color: CLASS_META[varMove.cls].color }}>{CLASS_META[varMove.cls].label.toLowerCase()}</span>
                          ) : (
                            <span className="faint">evaluating</span>
                          )}
                        </>
                      ) : (
                        'Variation'
                      )}
                    </div>
                    <span className="measure eval-num">{shownEval ? fmtEval(shownEval.cp, shownEval.mate) : ''}</span>
                  </div>
                  <p className="muted move-explain">
                    You are exploring a variation from move {Math.floor(variation.base / 2) + 1}. Move pieces to keep trying ideas.
                  </p>
                  <div className="row actions">
                    <button type="button" className="btn btn-sm" onClick={exitVariation}>
                      <Undo2 size={14} /> Back to the game
                    </button>
                  </div>
                </div>
              ) : mainMove && mainInfo ? (
                <div>
                  <div className="rv-verdict-head">
                    <ClsBadge cls={mainInfo.cls} size={36} />
                    <div className="move-head">
                      <span className="measure rv-move-no">
                        {Math.floor((ply - 1) / 2) + 1}
                        {mainMove.color === 'white' ? '.' : '...'}
                      </span>{' '}
                      {mainMove.san}{' '}
                      <span style={{ color: CLASS_META[mainInfo.cls].color }}>is {articleFor(mainInfo.cls)}{CLASS_META[mainInfo.cls].label.toLowerCase()}</span>
                    </div>
                    <span className="measure eval-num">{shownEval ? fmtEval(shownEval.cp, shownEval.mate) : ''}</span>
                  </div>
                  <p className="muted move-explain">
                    {describeMove(mainInfo.cls, mainInfo.wcLoss, mainInfo.missedMate)}
                    {mainInfo.thinkTime !== undefined && ` You thought for ${mainInfo.thinkTime.toFixed(1)} s.`}
                  </p>
                  {prevBest && mainInfo.wcLoss >= 3 && (
                    <>
                      <p className="move-explain rv-best-line">
                        Best was <b className="best measure">{uciToSan(fens[ply - 1], prevBest)}</b>
                      </p>
                      <div className="row actions">
                        <button type="button" className={`btn btn-sm ${showBest ? 'on' : ''}`} onClick={() => setShowBest((v) => !v)} aria-pressed={showBest}>
                          <Eye size={14} /> {showBest ? 'Hide' : 'Show'} best
                        </button>
                        {mainInfo.wcLoss >= 10 && (
                          <button type="button" className="btn btn-sm" onClick={() => startRetry(ply - 1)}>
                            <RotateCcw size={14} /> Retry
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => {
                            setPly(ply - 1)
                            setVariation({ base: ply - 1, moves: playUcis(fens[ply - 1], [prevBest]) })
                            setVarIdx(1)
                          }}
                        >
                          Explore best
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <p className="muted rv-idle">
                  {analysis
                    ? 'Use the arrow keys to step through the game, or move a piece to explore.'
                    : 'Analysing this game.'}
                </p>
              )}
            </section>

            {engineOn && (
              <EngineLines fen={fen} result={liveHere} onPlay={(ucis) => !retry && pushMoves(ucis)} />
            )}

            <section className="panel flush rv-moves" aria-label="Moves and summary">
              <div className="rv-tabs">
                <Seg
                  value={tab}
                  onChange={setTab}
                  options={[
                    { value: 'moves', label: 'Moves' },
                    { value: 'summary', label: 'Summary' },
                  ]}
                />
              </div>

              {tab === 'moves' ? (
                <>
                  <div className="movelist" ref={listRef}>
                    {Array.from({ length: Math.ceil(plies.length / 2) }, (_, i) => (
                      <MoveRow
                        key={i}
                        i={i}
                        sans={plies.map((p) => p.san)}
                        analysis={analysis}
                        ply={variation || retry ? -1 : ply}
                        onPick={pickPly}
                      />
                    ))}
                  </div>
                  {variation && (
                    <div className="var-line">
                      <span className="faint">Variation</span>
                      {variation.moves.map((m, i) => (
                        <button
                          type="button"
                          key={i}
                          className={`var-mv ${varIdx === i + 1 ? 'on' : ''}`}
                          onClick={() => setVarIdx(i + 1)}
                        >
                          {m.san}
                          {m.cls && notable(m.cls) && <ClsBadge cls={m.cls} size={16} />}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ) : analysis ? (
                <Summary
                  analysis={analysis}
                  white={game.white.name}
                  black={game.black.name}
                  sans={plies.map((p) => p.san)}
                  fens={fens}
                  orientation={orientation}
                  onPick={(p) => {
                    setTab('moves')
                    setVariation(null)
                    setRetry(null)
                    setPly(p)
                  }}
                />
              ) : (
                <p className="muted rv-pad">Analysing this game.</p>
              )}
            </section>
          </div>
        </div>
      </div>
    </>
  )
}

/* ---------------- pieces ---------------- */

function RetryCard({
  retry,
  san,
  bestSan,
  onAgain,
  onReveal,
  onExit,
}: {
  retry: RetryState
  san: string
  bestSan?: string
  onAgain: () => void
  onReveal: () => void
  onExit: () => void
}) {
  return (
    <div>
      <div className="rv-verdict-head">
        <RotateCcw size={22} aria-hidden="true" className="rv-retry-icon" />
        <div className="move-head">Retry the move</div>
      </div>
      <p className="muted move-explain">
        In the game you played <b className="ink">{san}</b>. Find something better on the board.
      </p>
      <div className="status-line" role="status">
        {retry.status === 'checking' && <span className="muted">Checking</span>}
        {retry.status === 'correct' && <span className="ok">Correct. {bestSan && `The engine would play ${bestSan}.`}</span>}
        {retry.status === 'wrong' && <span className="bad">Not that either. Try another.</span>}
      </div>
      <div className="row actions">
        {retry.status === 'wrong' && (
          <button type="button" className="btn btn-sm" onClick={onAgain}>
            <RotateCcw size={14} /> Again
          </button>
        )}
        {retry.status !== 'correct' && (
          <button type="button" className="btn btn-sm" onClick={onReveal}>
            <Eye size={14} /> Show best
          </button>
        )}
        <button type="button" className="btn btn-sm btn-ghost" onClick={onExit}>
          Exit
        </button>
      </div>
    </div>
  )
}

function EngineLines({ fen, result, onPlay }: { fen: string; result: EngineResult | null; onPlay: (ucis: string[]) => void }) {
  const lines = useMemo(() => {
    if (!result) return []
    return result.lines.map((l) => {
      const c = new Chess(fen)
      const sans: { san: string; uci: string }[] = []
      for (const u of l.pv.slice(0, 10)) {
        try {
          sans.push({ san: c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san, uci: u })
        } catch {
          break
        }
      }
      return { ...l, sans }
    })
  }, [result, fen])

  return (
    <section className="panel flush engine rv-engine" aria-label="Engine lines">
      <div className="engine-head">
        <span>Stockfish 19</span>
        <span className="faint measure">{result ? `depth ${result.depth}` : 'thinking'}</span>
      </div>
      {lines.length === 0 && <div className="engine-line skeleton" aria-hidden="true" />}
      {lines.map((l, i) => (
        <div key={i} className="engine-line">
          <span className={`eval-chip measure ${l.cp >= 0 ? 'w' : 'b'}`}>{fmtEval(l.cp, l.mate)}</span>
          <span className="pv">
            {l.sans.map((m, j) => (
              <button type="button" key={j} className="pv-mv" onClick={() => onPlay(l.pv.slice(0, j + 1))}>
                {m.san}
              </button>
            ))}
          </span>
        </div>
      ))}
    </section>
  )
}

function MoveRow({
  i,
  sans,
  analysis,
  ply,
  onPick,
}: {
  i: number
  sans: string[]
  analysis?: GameAnalysis
  ply: number
  onPick: (p: number) => void
}) {
  const cell = (idx: number) => {
    if (idx >= sans.length) return <span className="mv empty" />
    const m = analysis?.moves[idx]
    const show = m && notable(m.cls)
    const on = ply === idx + 1
    return (
      <button
        type="button"
        className={`mv ${on ? 'on' : ''}`}
        aria-current={on ? 'step' : undefined}
        onClick={() => onPick(idx + 1)}
        style={show ? ({ '--mv-tone': CLASS_META[m.cls].color } as CSSProperties) : undefined}
      >
        <span className="mv-san">{sans[idx]}</span>
        {m && show && <ClsBadge cls={m.cls} size={16} />}
      </button>
    )
  }
  return (
    <div className="mv-pair">
      <span className="no measure">{i + 1}</span>
      {cell(i * 2)}
      {cell(i * 2 + 1)}
    </div>
  )
}

const fmtClock = (sec: number) => {
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}

function PlayerStrip({
  name,
  rating,
  color,
  acc,
  clock,
  toMove,
}: {
  name: string
  rating: number
  color: Color
  acc?: number
  clock?: number
  toMove?: boolean
}) {
  return (
    <div className="player-strip">
      <span className={`piece-dot ${color}`} />
      <span className="player-name">{name}</span>
      <span className="faint measure">{rating}</span>
      <span className="spacer" />
      {acc !== undefined && acc > 0 && (
        <span className="measure rv-acc-small" style={{ color: accColor(acc) }} title="Accuracy">
          {acc.toFixed(1)}%
        </span>
      )}
      {clock !== undefined && <span className={`clock measure ${color} ${toMove ? 'to-move' : ''}`}>{fmtClock(clock)}</span>}
    </div>
  )
}

function EvalBar({ cp, mate, orientation }: { cp: number; mate?: number; orientation: Color }) {
  const wc = winChance(cp)
  const whiteBottom = orientation === 'white'
  const label = fmtEval(cp, mate).replace('+', '')
  const whiteAhead = mate !== undefined ? mate > 0 : cp >= 0
  return (
    <div className="evalbar" aria-label={`Evaluation ${fmtEval(cp, mate)}`} role="img">
      <div className="white-part" style={{ transform: `scaleY(${wc / 100})`, transformOrigin: whiteBottom ? 'bottom' : 'top' }} />
      <div className={`label ${whiteAhead ? 'on-white' : 'on-black'}`} style={{ [whiteAhead === whiteBottom ? 'bottom' : 'top']: 6 }}>
        {label}
      </div>
    </div>
  )
}

const MARKED: MoveClass[] = ['brilliant', 'great', 'inaccuracy', 'mistake', 'miss', 'blunder']

function EvalGraph({ analysis, ply, onPick }: { analysis: GameAnalysis; ply: number; onPick: (p: number) => void }) {
  const data = analysis.evals.map((e, i) => ({
    i,
    v: Math.max(-8, Math.min(8, e.cp / 100)),
    cp: e.cp,
    mate: e.mate,
    cls: i > 0 ? analysis.moves[i - 1]?.cls : undefined,
  }))
  const marks = data.filter((d) => d.cls && MARKED.includes(d.cls))
  const ink = tok('--piece-white')
  const here = data[Math.min(ply, data.length - 1)]
  return (
    <div className="panel flush graph rv-graph" role="img" aria-label="Evaluation over the game">
      <ResponsiveContainer width="100%" height={112}>
        <AreaChart
          data={data}
          margin={{ top: 8, right: 4, left: 4, bottom: 8 }}
          onClick={(st) => {
            const idx = st?.activeTooltipIndex
            if (idx !== undefined && idx !== null) onPick(Number(idx))
          }}
          style={{ cursor: 'pointer' }}
        >
          <XAxis dataKey="i" hide />
          <YAxis domain={[-8, 8]} hide />
          <ReferenceLine y={0} stroke={tok('--color-muted-2')} strokeDasharray="3 3" />
          <ReferenceLine x={ply} stroke={tok('--color-accent')} strokeWidth={1.5} />
          <Tooltip
            content={({ active, payload }) =>
              active && payload?.[0] ? <div className="tt measure">{fmtEval(payload[0].payload.cp, payload[0].payload.mate)}</div> : null
            }
          />
          <Area type="monotone" dataKey="v" stroke={ink} strokeWidth={1} fill={ink} fillOpacity={0.88} baseValue={-8} isAnimationActive={false} />
          {marks.map((m) => (
            <ReferenceDot key={m.i} x={m.i} y={m.v} r={m.cls === 'inaccuracy' ? 3 : 4} fill={tok(`--c-${m.cls}`)} stroke={tok('--piece-black')} strokeWidth={1.5} />
          ))}
          {here && <ReferenceDot x={here.i} y={here.v} r={4.5} fill={tok('--color-accent')} stroke={tok('--piece-black')} strokeWidth={2} />}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

function Summary({
  analysis,
  white,
  black,
  sans,
  fens,
  orientation,
  onPick,
}: {
  analysis: GameAnalysis
  white: string
  black: string
  sans: string[]
  fens: string[]
  orientation: Color
  onPick: (p: number) => void
}) {
  const count = (c: Color, cls: MoveClass) => analysis.moves.filter((m) => m.color === c && m.cls === cls).length
  const moments = analysis.moves.filter((m) => ['brilliant', 'great', 'blunder', 'mistake', 'miss'].includes(m.cls))
  const sides: { c: Color; name: string }[] = [
    { c: 'white', name: white },
    { c: 'black', name: black },
  ]
  return (
    <div className="rv-summary">
      <div className="rv-acc">
        {sides.map(({ c, name }) => (
          <div className="rv-acc-side" key={c}>
            <span className="rv-acc-name">
              <span className={`piece-dot ${c}`} />
              <span className="rv-acc-who">{name}</span>
            </span>
            <span className="rv-acc-value measure" style={{ color: accColor(analysis.accuracy[c]) }}>
              {analysis.accuracy[c].toFixed(1)}
            </span>
            <span className="rv-acc-label">Accuracy</span>
          </div>
        ))}
      </div>
      {moments.length > 0 && (
        <div className="rv-moments">
          <h2 className="panel-title">Key moments</h2>
          <div className="rv-moment-grid">
            {moments.map((m) => {
              const from = m.uci.slice(0, 2)
              const to = m.uci.slice(2, 4)
              return (
                <button type="button" key={m.ply} className="moment rv-moment" onClick={() => onPick(m.ply + 1)}>
                  <MiniBoard
                    fen={fens[m.ply + 1] ?? m.fenBefore}
                    orientation={orientation}
                    lastMove={{ from, to }}
                    badge={{ square: to, cls: m.cls }}
                    label={`Position after ${sans[m.ply]}`}
                  />
                  <span className="rv-moment-line">
                    <span className="measure faint">
                      {Math.floor(m.ply / 2) + 1}
                      {m.color === 'white' ? '.' : '...'}
                    </span>
                    <span className="ink">{sans[m.ply]}</span>
                    <span className="spacer" />
                    {m.wcLoss >= 1 && <span className="measure faint">−{m.wcLoss.toFixed(0)}%</span>}
                  </span>
                  <span className="rv-moment-cls" style={{ color: CLASS_META[m.cls].color }}>
                    {CLASS_META[m.cls].label.toLowerCase()}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}
      <table className="table summary rv-counts">
        <thead>
          <tr>
            <th />
            <th className="r">{white}</th>
            <th className="r">{black}</th>
          </tr>
        </thead>
        <tbody>
          {CLASS_ORDER.map((c) => (
            <tr key={c}>
              <td>
                <span className="row">
                  <ClsBadge cls={c} size={18} /> {CLASS_META[c].label}
                </span>
              </td>
              <td className={`r measure ${count('white', c) ? '' : 'zero'}`} style={{ color: count('white', c) ? CLASS_META[c].color : undefined }}>
                {count('white', c)}
              </td>
              <td className={`r measure ${count('black', c) ? '' : 'zero'}`} style={{ color: count('black', c) ? CLASS_META[c].color : undefined }}>
                {count('black', c)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Adjectives read "is brilliant", "is good"; nouns read "is a blunder", "is an inaccuracy". */
function articleFor(cls: MoveClass): string {
  if (cls === 'inaccuracy') return 'an '
  if (cls === 'mistake' || cls === 'miss' || cls === 'blunder') return 'a '
  return ''
}

function describeMove(cls: MoveClass, loss: number, missedMate?: boolean): string {
  if (missedMate) return 'You had a forced mate and let it slip.'
  switch (cls) {
    case 'brilliant':
      return 'A sacrifice that works: you give up material and the position stays good.'
    case 'great':
      return 'Punishes your opponent’s mistake straight away.'
    case 'book':
      return 'A known opening move.'
    case 'best':
      return 'The engine’s move.'
    case 'excellent':
      return 'Almost as good as the best.'
    case 'good':
      return 'A solid move, though there was something better.'
    case 'miss':
      return `Your opponent slipped and you did not take advantage: you lose ${loss.toFixed(0)}% winning chance.`
    default:
      return `You lose ${loss.toFixed(0)}% winning chance.`
  }
}
