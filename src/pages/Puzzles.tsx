import { Chess } from 'chess.js'
import { CheckCircle2, Eye, Lightbulb, RotateCcw, Timer, XCircle } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Board, type BoardArrow } from '../components/Board'
import { ClsBadge } from '../components/ui'
import { winChance } from '../lib/analysis'
import { getInteractiveEngine, type EngineResult } from '../lib/engine'
import { PHASE_LABEL } from '../lib/stats'
import type { Exercise, Goal, Outcome } from '../lib/training'
import { CLASS_META, fmtDate, squareHighlight, uciToSan } from '../components/helpers'

type Status = 'thinking' | 'idle' | 'checking' | 'reply' | 'wrong' | 'done' | 'revealed' | 'timeout'

interface Step {
  uci: string
  san: string
  by: 'you' | 'engine'
}

/**
 * Plays one exercise. "best" asks for one move; "mate" asks for every move of the mate against
 * the engine's defence; "convert" asks for N moves that each keep the advantage.
 */
export function ExercisePlayer({
  ex,
  goal,
  convertMoves = 3,
  timed,
  onDone,
  onNext,
  nextLabel = 'Next',
}: {
  ex: Exercise
  goal: Goal
  convertMoves?: number
  timed?: number
  onDone: (outcome: Outcome) => void
  onNext?: () => void
  nextLabel?: string
}) {
  const sign = ex.color === 'white' ? 1 : -1
  const [fen, setFen] = useState(ex.fen)
  const [stepFen, setStepFen] = useState(ex.fen)
  const [line, setLine] = useState<Step[]>([])
  const [status, setStatus] = useState<Status>('thinking')
  const [solution, setSolution] = useState<EngineResult | null>(null)
  const [tried, setTried] = useState<string | null>(null)
  const [hint, setHint] = useState(0)
  const [message, setMessage] = useState('')
  const [left, setLeft] = useState(timed ?? 0)
  const [hadError, setHadError] = useState(false)
  const failed = useRef(false)
  const markFailed = () => {
    failed.current = true
    setHadError(true)
  }
  const reported = useRef(false)

  const report = (o: Outcome) => {
    if (reported.current) return
    reported.current = true
    onDone(o)
  }

  // the engine's answer for the current step; a new step drops the previous answer first
  const [solutionFor, setSolutionFor] = useState(stepFen)
  if (solutionFor !== stepFen) {
    setSolutionFor(stepFen)
    setSolution(null)
  }
  useEffect(() => {
    let alive = true
    getInteractiveEngine()
      .evaluate(stepFen, 16)
      .then((r) => {
        if (!alive) return
        setSolution(r)
        setStatus((s) => (s === 'thinking' || s === 'reply' ? 'idle' : s))
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [stepFen])

  // countdown
  const ticking = !!timed && status !== 'done' && status !== 'revealed' && status !== 'timeout' && status !== 'thinking'
  useEffect(() => {
    if (!ticking) return
    const t = setTimeout(() => {
      if (left <= 1) {
        markFailed()
        setLeft(0)
        setStatus('timeout')
        report('failed')
      } else setLeft(left - 1)
    }, 1000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticking, left])

  const userMovesMade = line.filter((s) => s.by === 'you').length

  const finish = () => {
    setStatus('done')
    report(failed.current ? 'failed' : hint > 0 ? 'hint' : 'solved')
  }

  const engineReply = (afterFen: string) => {
    setStatus('reply')
    getInteractiveEngine()
      .evaluate(afterFen, 14)
      .then((r) => {
        if (!r.best) return finish()
        const c = new Chess(afterFen)
        const mv = c.move({ from: r.best.slice(0, 2), to: r.best.slice(2, 4), promotion: r.best[4] })
        setLine((l) => [...l, { uci: r.best!, san: mv.san, by: 'engine' }])
        setTimeout(() => {
          setFen(c.fen())
          setStepFen(c.fen())
          setTried(null)
          setHint(0)
          setMessage('')
        }, 350)
      })
      .catch(() => finish())
  }

  const accept = (afterFen: string, mateNow: boolean) => {
    const made = userMovesMade + 1
    if (goal === 'best' || mateNow) return finish()
    if (goal === 'convert' && made >= convertMoves) return finish()
    if (goal === 'mate' && made >= 8) return finish()
    engineReply(afterFen)
  }

  const onMove = (from: string, to: string): boolean => {
    if (!solution || status !== 'idle') return false
    const c = new Chess(stepFen)
    let mv
    try {
      mv = c.move({ from, to, promotion: 'q' })
    } catch {
      return false
    }
    const uci = mv.from + mv.to + (mv.promotion ?? '')
    const after = c.fen()
    setFen(after)
    setTried(uci)
    setLine((l) => [...l, { uci, san: mv.san, by: 'you' }])
    if (c.isCheckmate()) {
      accept(after, true)
      return true
    }
    if (uci === solution.best) {
      accept(after, false)
      return true
    }
    setStatus('checking')
    getInteractiveEngine()
      .evaluate(after, 13)
      .then((r) => {
        const wcBest = winChance(solution.cp * sign)
        const wcNow = winChance(r.cp * sign)
        const loss = wcBest - wcNow
        let ok: boolean
        if (goal === 'mate') ok = r.mate !== undefined && r.mate * sign > 0
        else if (goal === 'convert') ok = wcNow >= 70 && loss < 10
        else ok = loss < 4
        if (ok) {
          setStatus('idle')
          accept(after, false)
        } else {
          markFailed()
          setMessage(
            goal === 'mate' && !(r.mate !== undefined && r.mate * sign > 0)
              ? 'This move lets the mate slip away.'
              : `It loses ${Math.max(1, Math.round(loss))}% winning chance.`,
          )
          setStatus('wrong')
        }
      })
      .catch(() => setStatus('wrong'))
    return true
  }

  const retry = () => {
    setFen(stepFen)
    setTried(null)
    setLine((l) => l.slice(0, -1))
    setMessage('')
    setStatus('idle')
  }

  const reveal = () => {
    markFailed()
    setFen(stepFen)
    setTried(null)
    setStatus('revealed')
    report('failed')
  }

  const arrows: BoardArrow[] = []
  const highlights: Record<string, CSSProperties> = {}
  const showSolution = (status === 'revealed' || status === 'timeout') && solution?.best
  if (showSolution) arrows.push({ from: solution!.best!.slice(0, 2), to: solution!.best!.slice(2, 4), color: '--arrow-green' })
  if (line.length === 0 && (status === 'idle' || status === 'thinking' || showSolution)) {
    arrows.push({ from: ex.playedUci.slice(0, 2), to: ex.playedUci.slice(2, 4), color: '--arrow-red' })
  }
  if (hint >= 1 && solution?.best && status === 'idle') highlights[solution.best.slice(0, 2)] = squareHighlight('--color-accent')
  if (hint >= 2 && solution?.best && status === 'idle')
    arrows.push({ from: solution.best.slice(0, 2), to: solution.best.slice(2, 4), color: '--arrow-yellow' })
  if (tried) {
    const tone = status === 'wrong' ? '--c-blunder' : '--c-best'
    highlights[tried.slice(0, 2)] = squareHighlight(tone)
    highlights[tried.slice(2, 4)] = squareHighlight(tone)
  }

  const solSan = solution?.best ? uciToSan(stepFen, solution.best) : undefined
  const pvSan = useMemo(() => {
    if (!solution?.pv?.length) return ''
    const c = new Chess(stepFen)
    const out: string[] = []
    for (const u of solution.pv.slice(0, 6)) {
      try {
        out.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san)
      } catch {
        break
      }
    }
    return out.join(' ')
  }, [solution, stepFen])

  const task =
    goal === 'mate'
      ? 'You had a forced mate. Play the whole mate.'
      : goal === 'convert'
        ? `You were winning. Make ${convertMoves} moves without losing the advantage.`
        : ex.cls === 'miss'
          ? 'Your opponent just slipped. Find how to punish it.'
          : 'Find the best move.'

  const moveNo = `${Math.floor(ex.ply / 2) + 1}${ex.color === 'white' ? '.' : '...'}`
  const ended = status === 'done' || status === 'revealed' || status === 'timeout'

  return (
    <div className={`trainer is-${status}`}>
      <div className="trainer-head">
        <div className="trainer-turn-row">
          <span className={`piece-dot ${ex.color}`} />
          <h2 className="trainer-turn">{ex.color === 'white' ? 'White' : 'Black'} to move</h2>
          <span className="spacer" />
          {timed && (
            <span className={`measure timer ${left <= 5 && !ended ? 'low' : ''}`}>
              <Timer size={14} /> {left}s
            </span>
          )}
        </div>
        <p className="muted trainer-task">{task}</p>
      </div>

      <div
        className={`trainer-board ${status === 'done' && !hadError ? 'solved' : ''} ${status === 'done' && hadError ? 'settled' : ''} ${status === 'wrong' || status === 'timeout' ? 'missed' : ''}`}
      >
        <Board
          fen={fen}
          orientation={ex.color}
          onMove={onMove}
          arrows={arrows}
          highlights={highlights}
          lastMove={tried ?? line[line.length - 1]?.uci}
          id="exercise"
        />
      </div>

      <div className="trainer-play">
        {goal !== 'best' && (
          <div className="trainer-progress" aria-label="Progress">
            {line.map((s, i) => (
              <span key={i} className={`step ${s.by}`}>
                {s.san}
              </span>
            ))}
            {goal === 'convert' && <span className="faint measure">{userMovesMade}/{convertMoves}</span>}
          </div>
        )}

        <div className="status-line" role="status">
          {status === 'thinking' && <span className="muted">Working out the solution</span>}
          {status === 'idle' && line.length === 0 && (
            <span className="muted">
              The red arrow is what you played: <b className="ink">{ex.played}</b>. Drag or click a piece.
            </span>
          )}
          {status === 'idle' && line.length > 0 && <span className="muted">Good. Keep going.</span>}
          {status === 'checking' && <span className="muted">Checking your move</span>}
          {status === 'reply' && <span className="muted">Your opponent replies</span>}
          {status === 'done' && (
            <span className="ok">
              <CheckCircle2 size={18} />
              {hadError ? 'Solved, with misses. It will come back in review.' : hint ? 'Solved with a hint.' : 'Solved first time.'}
            </span>
          )}
          {status === 'wrong' && (
            <span className="bad">
              <XCircle size={18} /> Not the move. {message}
            </span>
          )}
          {status === 'timeout' && (
            <span className="bad">
              <Timer size={18} /> Time is up. The solution was <b>{solSan}</b>.
            </span>
          )}
          {status === 'revealed' && (
            <span className="shown">
              <Eye size={16} /> Solution: <b className="best">{solSan}</b> <span className="faint">{pvSan}</span>
            </span>
          )}
        </div>

        <div className="row actions">
          {status === 'wrong' && (
            <button type="button" className="btn" onClick={retry}>
              <RotateCcw size={15} /> Retry
            </button>
          )}
          {status === 'idle' && (
            <button type="button" className="btn" onClick={() => setHint((h) => Math.min(2, h + 1))} disabled={hint >= 2}>
              <Lightbulb size={15} /> {hint === 0 ? 'Hint' : 'Another hint'}
            </button>
          )}
          {(status === 'idle' || status === 'wrong') && (
            <button type="button" className="btn btn-ghost" onClick={reveal}>
              <Eye size={15} /> Show solution
            </button>
          )}
          {ended && onNext && (
            <button type="button" className="btn btn-primary" onClick={onNext}>
              {nextLabel}
            </button>
          )}
        </div>
      </div>

      <div className="trainer-more">
        <dl className="facts">
          <dt>You played</dt>
          <dd className="row">
            <ClsBadge cls={ex.cls} /> {moveNo} {ex.played}
            <span className="faint">{CLASS_META[ex.cls].label.toLowerCase()}</span>
          </dd>
          <dt>Cost</dt>
          <dd className="measure">−{ex.wcLoss.toFixed(0)}%</dd>
          <dt>Phase</dt>
          <dd>{PHASE_LABEL[ex.phase]}</dd>
          <dt>Opening</dt>
          <dd>{ex.opening}</dd>
          <dt>Date</dt>
          <dd>{fmtDate(ex.playedAt)}</dd>
        </dl>
        <a className="btn btn-sm" href={`#/game/${ex.gameId}?ply=${ex.ply}`}>
          View in the game
        </a>
      </div>
    </div>
  )
}
