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
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Area, AreaChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Board, squareHighlight, type BoardArrow } from '../components/Board'
import { accColor, ClsBadge, CLASS_META, CLASS_ORDER, Empty, fmtDate, fmtEval, Res, Seg, tok } from '../components/ui'
import { buildAnalysis, classify, evaluateGame, isSacrifice, replay, winChance } from '../lib/analysis'
import { getInteractiveEngine, type EngineResult } from '../lib/engine'
import { SPEED_LABEL } from '../lib/stats'
import { useStore } from '../lib/store'
import { buildExercises, GAME_MODE } from '../lib/training'
import type { Color, Game, GameAnalysis, MoveClass } from '../lib/types'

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

const LIVE_DEPTH = 16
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

  // live multi-line engine for whatever is on the board
  useEffect(() => {
    if (!engineOn || !fen) return
    let alive = true
    const t = setTimeout(() => {
      getInteractiveEngine()
        .evaluate(fen, LIVE_DEPTH, 3)
        .then((r) => alive && setLive({ fen, r }))
        .catch(() => {})
    }, 150)
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [fen, engineOn])

  useEffect(() => setShowBest(false), [ply])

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
  if (engineOn && liveHere?.best && !retry) arrows.push({ from: liveHere.best.slice(0, 2), to: liveHere.best.slice(2, 4), color: '--arrow-pale-blue' })
  const prevBest = mainInfo?.best && mainInfo.best !== mainMove?.uci ? mainInfo.best : undefined
  if (showBest && prevBest) arrows.push({ from: prevBest.slice(0, 2), to: prevBest.slice(2, 4), color: '--arrow-green' })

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

  return (
    <>
      <div className={`page-head ${heading === 'none' ? 'compact' : ''}`}>
        <div>
          {back && (
            <a href={back.href} className="back-link">
              <ArrowLeft size={14} /> {back.label}
            </a>
          )}
          <h1 className={heading === 'none' ? 'review-title' : 'page-title'}>
            {game.white.name} vs {game.black.name}
          </h1>
          <div className="meta">
            <Res r={game.result} />
            <span>
              {game.opening.eco} {game.opening.name}
            </span>
            <span>{SPEED_LABEL[game.speed]}</span>
            <span>{fmtDate(game.playedAt)}</span>
          </div>
        </div>
        <div className="row">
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

      <div className="analysis">
        <div className="board-col">
          <PlayerStrip
            name={top.name}
            rating={top.rating}
            color={topColor}
            acc={analysis?.accuracy[topColor]}
            clock={clockAt(topColor)}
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
          />
          <div className="board-controls">
            <button type="button" className="btn btn-icon" onClick={() => (variation ? setVarIdx(0) : setPly(0))} aria-label="Start" title="Start">
              <ChevronFirst size={18} />
            </button>
            <button type="button" className="btn btn-icon" onClick={() => step(-1)} aria-label="Previous" title="Previous (left arrow)">
              <ChevronLeft size={18} />
            </button>
            <button type="button" className="btn btn-icon" onClick={() => step(1)} aria-label="Next" title="Next (right arrow)">
              <ChevronRight size={18} />
            </button>
            <button
              type="button"
              className="btn btn-icon"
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

        <div className="side">
          <div className="panel move-card" key={retry ? `r${retry.i}` : variation ? `v${varIdx}` : `m${ply}`}>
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
                <div className="row">
                  {varMove?.cls && <ClsBadge cls={varMove.cls} size={28} />}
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
                  <span className="spacer" />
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
                <div className="row">
                  <ClsBadge cls={mainInfo.cls} size={28} />
                  <div className="move-head">
                    {Math.floor((ply - 1) / 2) + 1}
                    {mainMove.color === 'white' ? '.' : '...'} {mainMove.san}{' '}
                    <span style={{ color: CLASS_META[mainInfo.cls].color }}>is {articleFor(mainInfo.cls)}{CLASS_META[mainInfo.cls].label.toLowerCase()}</span>
                  </div>
                  <span className="spacer" />
                  <span className="measure eval-num">{shownEval ? fmtEval(shownEval.cp, shownEval.mate) : ''}</span>
                </div>
                <p className="muted move-explain">
                  {describeMove(mainInfo.cls, mainInfo.wcLoss, mainInfo.missedMate)}
                  {mainInfo.thinkTime !== undefined && ` You thought for ${mainInfo.thinkTime.toFixed(1)} s.`}
                </p>
                {prevBest && mainInfo.wcLoss >= 3 && (
                  <>
                    <p className="move-explain">
                      Best was <b className="best">{uciToSan(fens[ply - 1], prevBest)}</b>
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
              <p className="muted">
                {analysis
                  ? 'Use the arrow keys to step through the game, or move a piece to explore.'
                  : 'Analysing this game.'}
              </p>
            )}
          </div>

          {engineOn && (
            <EngineLines fen={fen} result={liveHere} onPlay={(ucis) => !retry && pushMoves(ucis)} />
          )}

          <Seg
            value={tab}
            onChange={setTab}
            options={[
              { value: 'moves', label: 'Moves' },
              { value: 'summary', label: 'Summary' },
            ]}
          />

          {tab === 'moves' ? (
            <>
              <div className="panel flush">
                <div className="movelist">
                  {Array.from({ length: Math.ceil(plies.length / 2) }, (_, i) => (
                    <MoveRow
                      key={i}
                      i={i}
                      sans={plies.map((p) => p.san)}
                      analysis={analysis}
                      ply={variation || retry ? -1 : ply}
                      onPick={(p) => {
                        setRetry(null)
                        setVariation(null)
                        setVarIdx(0)
                        setPly(p)
                      }}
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
              </div>
              {analysis && <EvalGraph analysis={analysis} ply={variation ? variation.base : ply} onPick={(p) => { setVariation(null); setRetry(null); setPly(p) }} />}
            </>
          ) : analysis ? (
            <Summary
              analysis={analysis}
              white={game.white.name}
              black={game.black.name}
              sans={plies.map((p) => p.san)}
              onPick={(p) => {
                setTab('moves')
                setVariation(null)
                setRetry(null)
                setPly(p)
              }}
            />
          ) : (
            <div className="panel">
              <p className="muted">Analysing this game.</p>
            </div>
          )}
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
      <div className="move-head">Retry the move</div>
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
    <div className="panel flush engine">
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
    </div>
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
    if (idx >= sans.length) return <div className="mv" />
    const m = analysis?.moves[idx]
    const show = m && notable(m.cls)
    return (
      <button type="button" className={`mv ${ply === idx + 1 ? 'on' : ''}`} onClick={() => onPick(idx + 1)}>
        {m && show ? <ClsBadge cls={m.cls} size={20} /> : <span className="cls-slot" aria-hidden="true" />}
        <span style={show ? { color: CLASS_META[m.cls].color } : undefined}>{sans[idx]}</span>
      </button>
    )
  }
  return (
    <>
      <div className="no measure">{i + 1}</div>
      {cell(i * 2)}
      {cell(i * 2 + 1)}
    </>
  )
}

const fmtClock = (sec: number) => {
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}

function PlayerStrip({ name, rating, color, acc, clock }: { name: string; rating: number; color: Color; acc?: number; clock?: number }) {
  return (
    <div className="player-strip">
      <span className={`piece-dot ${color}`} />
      <span className="player-name">{name}</span>
      <span className="faint measure">{rating}</span>
      <span className="spacer" />
      {acc !== undefined && acc > 0 && (
        <span className="measure" style={{ color: accColor(acc) }} title="Accuracy">
          {acc.toFixed(1)}%
        </span>
      )}
      {clock !== undefined && <span className="clock measure">{fmtClock(clock)}</span>}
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

function EvalGraph({ analysis, ply, onPick }: { analysis: GameAnalysis; ply: number; onPick: (p: number) => void }) {
  const data = analysis.evals.map((e, i) => ({
    i,
    v: Math.max(-8, Math.min(8, e.cp / 100)),
    cp: e.cp,
    mate: e.mate,
    cls: i > 0 ? analysis.moves[i - 1]?.cls : undefined,
  }))
  const marks = data.filter((d) => d.cls && ['brilliant', 'great', 'blunder', 'mistake', 'miss'].includes(d.cls))
  const ink = tok('--color-ink-2')
  return (
    <div className="panel flush graph">
      <ResponsiveContainer width="100%" height={120}>
        <AreaChart
          data={data}
          margin={{ top: 6, right: 0, left: 0, bottom: 6 }}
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
          <Area type="monotone" dataKey="v" stroke={ink} strokeWidth={1} fill={ink} fillOpacity={0.85} baseValue={-8} isAnimationActive={false} />
          {marks.map((m) => (
            <ReferenceDot key={m.i} x={m.i} y={m.v} r={3.5} fill={tok(`--c-${m.cls}`)} stroke={tok('--color-paper')} strokeWidth={1} />
          ))}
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
  onPick,
}: {
  analysis: GameAnalysis
  white: string
  black: string
  sans: string[]
  onPick: (p: number) => void
}) {
  const count = (c: Color, cls: MoveClass) => analysis.moves.filter((m) => m.color === c && m.cls === cls).length
  const moments = analysis.moves.filter((m) => ['brilliant', 'great', 'blunder', 'mistake', 'miss'].includes(m.cls))
  return (
    <>
      <div className="review-tiles">
        <div className="acc-tile white">
          <span className="acc-name">{white}</span>
          <span className="acc-value">{analysis.accuracy.white.toFixed(1)}</span>
          <span className="acc-label">Accuracy</span>
        </div>
        <div className="acc-tile">
          <span className="acc-name">{black}</span>
          <span className="acc-value">{analysis.accuracy.black.toFixed(1)}</span>
          <span className="acc-label">Accuracy</span>
        </div>
      </div>
      <div className="panel flush">
        <table className="table summary">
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
                    <ClsBadge cls={c} /> {CLASS_META[c].label}
                  </span>
                </td>
                <td className="r measure" style={{ color: count('white', c) ? CLASS_META[c].color : undefined }}>
                  {count('white', c)}
                </td>
                <td className="r measure" style={{ color: count('black', c) ? CLASS_META[c].color : undefined }}>
                  {count('black', c)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {moments.length > 0 && (
        <div className="panel flush">
          <h2 className="panel-title">Key moments</h2>
          {moments.map((m) => (
            <button type="button" key={m.ply} className="moment" onClick={() => onPick(m.ply + 1)}>
              <ClsBadge cls={m.cls} />
              <span className="measure faint">
                {Math.floor(m.ply / 2) + 1}
                {m.color === 'white' ? '.' : '...'}
              </span>
              <span>{sans[m.ply]}</span>
              <span className="faint">{CLASS_META[m.cls].label.toLowerCase()}</span>
              <span className="spacer" />
              {m.wcLoss >= 1 && <span className="measure faint">−{m.wcLoss.toFixed(0)}%</span>}
            </button>
          ))}
        </div>
      )}
    </>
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

export function uciToSan(fen: string, uci: string): string | undefined {
  try {
    const c = new Chess(fen)
    return c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san
  } catch {
    return undefined
  }
}
