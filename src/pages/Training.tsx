import { ArrowLeft, CheckCircle2, CircleAlert, Flame, Lightbulb, Play, RotateCcw, Timer } from 'lucide-react'
import { useMemo, useState } from 'react'
import { MiniBoard } from '../components/Board'
import { ClsBadge, Empty } from '../components/ui'
import { useAnalyzed, useStore } from '../lib/store'
import {
  buildExercises,
  dueCount,
  loadSrs,
  modeById,
  modeStats,
  pickSession,
  recommended,
  recordOutcome,
  type Exercise,
  type Mode,
  type ModeStat,
  type Outcome,
} from '../lib/training'
import { ExercisePlayer } from './Puzzles'

const SESSION = 10

/* ---------------- positions as pictures ---------------- */

/** The position in a set that cost the most, skipping any already shown on this screen. */
function showcase(items: Exercise[], taken: Set<string>): Exercise | undefined {
  let pick: Exercise | undefined
  for (const e of items) if (!taken.has(e.key) && (!pick || e.wcLoss > pick.wcLoss)) pick = e
  pick ??= items[0]
  if (pick) taken.add(pick.key)
  return pick
}

/** A static board of the position, with the move that was played tinted in its class colour. */
function Position({ ex, badge = false }: { ex: Exercise; badge?: boolean }) {
  const from = ex.playedUci.slice(0, 2)
  const to = ex.playedUci.slice(2, 4)
  const tone = `--c-${ex.cls}`
  return (
    <MiniBoard
      fen={ex.fen}
      orientation={ex.color}
      highlights={{ [from]: tone, [to]: tone }}
      badge={badge ? { square: to, cls: ex.cls } : undefined}
      label={`${ex.color === 'white' ? 'White' : 'Black'} to move. You played ${ex.played}.`}
    />
  )
}

const pct = (st: ModeStat) => (st.items.length ? Math.round((st.solved / st.items.length) * 100) : 0)

/* ---------------- hub ---------------- */

export function TrainingHub() {
  const s = useStore()
  const ags = useAnalyzed()
  const analysed = ags.filter((a) => a.analysis).length
  const exercises = useMemo(() => buildExercises(ags), [ags])
  const stats = useMemo(() => modeStats(exercises, analysed), [exercises, analysed])
  const rec = recommended(stats)
  const due = dueCount(exercises)
  const pending = s.status === 'analyzing'
  // the clock is read once, when the hub mounts, so a render never depends on the current time
  const [now] = useState(() => Date.now())
  const dueItems = useMemo(() => {
    const srs = loadSrs()
    return exercises.filter((e) => srs[e.key] && srs[e.key].due <= now)
  }, [exercises, now])

  if (!analysed) {
    return (
      <>
        <PageHead sub="Exercises come from your own analysed games." />
        <div className="panel">
          <Empty>
            {pending
              ? 'Analysing your games. Exercises appear as soon as the first one is done.'
              : 'No analysed games yet.'}
          </Empty>
        </div>
      </>
    )
  }

  // one position per picture: each lead and each mode shows its own costliest position
  const taken = new Set<string>()
  const dueEx = due > 0 ? showcase(dueItems, taken) : undefined
  const recEx = rec ? showcase(rec.items, taken) : undefined
  const listed = stats.filter((st) => st.mode.id !== 'review')
  // the recommendation leads the list; modes with nothing to train sink to the end
  const ordered = [
    ...listed.filter((st) => st === rec),
    ...listed.filter((st) => st !== rec && st.items.length > 0),
    ...listed.filter((st) => st.items.length === 0),
  ]
  const shown = new Map(ordered.map((st) => [st.mode.id, showcase(st.items, taken)]))

  return (
    <>
      <PageHead
        sub={`${exercises.length} positions from ${analysed} analysed games${pending ? ', with more on the way' : ''}.`}
      />

      {(due > 0 || rec) && (
        <div className={`tr-lead ${due > 0 && rec ? 'pair' : ''}`}>
          {due > 0 && (
            <a className="tr-lead-card main" href="#/train/review">
              {dueEx && (
                <span className="tr-lead-board">
                  <Position ex={dueEx} badge />
                </span>
              )}
              <span className="tr-lead-body">
                <span className="tr-lead-figure measure">{due}</span>
                <b>Today’s review</b>
                <span className="muted">Positions you missed that are due again.</span>
                <span className="btn btn-primary">
                  <Play size={14} /> Review
                </span>
              </span>
            </a>
          )}
          {rec && (
            <a className={`tr-lead-card ${due > 0 ? 'side' : 'main'}`} href={`#/train/${rec.mode.id}`}>
              {recEx && (
                <span className="tr-lead-board">
                  <Position ex={recEx} badge={due === 0} />
                </span>
              )}
              <span className="tr-lead-body">
                <span className="tr-lead-figure measure">
                  {rec.costPerGame.toFixed(1)}
                  <small>%</small>
                </span>
                <b>Start with: {rec.mode.title.toLowerCase()}</b>
                <span className="muted">
                  This is where you lose the most: {rec.costPerGame.toFixed(1)}% winning chance per game.
                </span>
                <span className={`btn ${due > 0 ? '' : 'btn-primary'}`}>
                  <Play size={14} /> Start
                </span>
              </span>
            </a>
          )}
        </div>
      )}

      <ul className="tr-modes" aria-label="Exercises">
        {ordered.map((st) => {
          const ex = shown.get(st.mode.id)
          const n = st.items.length
          return (
            <li key={st.mode.id} className={`tr-mode ${n ? '' : 'off'} ${st === rec ? 'rec' : ''}`}>
              <span className="tr-mode-board">{ex ? <Position ex={ex} /> : <span className="tr-board-blank" />}</span>
              <div className="tr-mode-body">
                <h2 className="mode-name">
                  {st.mode.title}
                  {st.mode.timed && (
                    <span className="tr-timed measure">
                      <Timer size={13} aria-hidden="true" />
                      {st.mode.timed}s
                    </span>
                  )}
                </h2>
                <p className="mode-desc">{st.mode.desc}</p>
              </div>
              <div className="tr-mode-foot">
                <dl className="tr-figs">
                  <div>
                    <dt>Positions</dt>
                    <dd className="measure">{n}</dd>
                  </div>
                  <div>
                    <dt>Mastered</dt>
                    <dd className="measure">{n ? `${pct(st)}%` : '—'}</dd>
                  </div>
                  <div>
                    <dt>Cost per game</dt>
                    <dd className="measure">{st.mode.rankable && n ? `${st.costPerGame.toFixed(1)}%` : '—'}</dd>
                  </div>
                </dl>
                <div className="tr-mode-act">
                  {n ? (
                    <a className="btn btn-sm tr-start" href={`#/train/${st.mode.id}`} aria-label={`Start ${st.mode.title}`}>
                      <Play size={13} /> Start
                    </a>
                  ) : (
                    <span className="faint">No positions</span>
                  )}
                </div>
                {n > 0 && (
                  <span className="tr-mastery" aria-hidden="true">
                    <span style={{ transform: `scaleX(${pct(st) / 100})` }} />
                  </span>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <p className="faint footnote">
        Each exercise solved first time comes back later (after 1, 3, 7, 14 and 30 days). One you miss comes back today.
      </p>
    </>
  )
}

function PageHead({ sub }: { sub: string }) {
  return (
    <div className="page-head">
      <div>
        <h1 className="page-title">Training</h1>
        <p className="page-sub">{sub}</p>
      </div>
    </div>
  )
}

/* ---------------- session ---------------- */

export function TrainingSession({ modeId, gameId }: { modeId: string; gameId?: string }) {
  const ags = useAnalyzed()
  const mode = modeById(modeId)
  const [round, setRound] = useState(0)
  const [retryKeys, setRetryKeys] = useState<string[] | null>(null)

  const pool = useMemo(() => {
    if (!mode) return []
    const scope = gameId ? ags.filter((a) => a.game.id === gameId) : ags
    return buildExercises(scope).filter(mode.filter)
  }, [ags, mode, gameId])

  // fixed when the round starts, so new analyses do not reshuffle a session in progress
  const poolEmpty = pool.length === 0
  const list = useMemo(() => {
    if (retryKeys) return pool.filter((e) => retryKeys.includes(e.key))
    return pickSession(pool, SESSION, mode?.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round, mode?.id, gameId, poolEmpty])

  if (!mode) return <Empty>That exercise does not exist.</Empty>

  return (
    <Session
      key={round}
      mode={mode}
      list={list}
      gameId={gameId}
      onAgain={(keys) => {
        setRetryKeys(keys)
        setRound((r) => r + 1)
      }}
    />
  )
}

const OUTCOME_WORD: Record<Outcome, string> = { solved: 'Solved', hint: 'With a hint', failed: 'Missed' }

function Session({
  mode,
  list,
  gameId,
  onAgain,
}: {
  mode: Mode
  list: Exercise[]
  gameId?: string
  onAgain: (retry: string[] | null) => void
}) {
  const [idx, setIdx] = useState(0)
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({})
  const [streak, setStreak] = useState(0)
  const back = gameId ? `#/game/${gameId}` : '#/train'

  const head = (
    <div className="page-head tr-session-head">
      <div>
        <a href={back} className="back-link">
          <ArrowLeft size={14} /> {gameId ? 'Back to the game' : 'Training'}
        </a>
        <h1 className="page-title">{mode.title}</h1>
        <p className="page-sub">{mode.desc}</p>
      </div>
      {list.length > 0 && idx < list.length && (
        <div className="tr-session-meta">
          {streak >= 2 && (
            <span className="streak" key={streak} aria-label={`${streak} solved in a row`}>
              <Flame size={15} /> {streak} in a row
            </span>
          )}
          <div className="session-count measure" aria-label="Session progress">
            {idx + 1}
            <span className="faint">/{list.length}</span>
          </div>
        </div>
      )}
    </div>
  )

  if (!list.length) {
    return (
      <>
        {head}
        <div className="panel">
          <Empty>No positions for this exercise yet.</Empty>
        </div>
      </>
    )
  }

  if (idx >= list.length) {
    const vals = list.map((e) => outcomes[e.key] ?? 'failed')
    const n = (o: Outcome) => vals.filter((v) => v === o).length
    const missed = list.filter((e) => outcomes[e.key] !== 'solved').map((e) => e.key)
    return (
      <>
        {head}
        <div className="figures tr-tally">
          <div className="solved">
            <span className="figure-value measure">{n('solved')}</span>
            <span className="figure-label">
              <CheckCircle2 size={14} /> First time
            </span>
          </div>
          <div className="hint">
            <span className="figure-value measure">{n('hint')}</span>
            <span className="figure-label">
              <Lightbulb size={14} /> With a hint
            </span>
          </div>
          <div className="failed">
            <span className="figure-value measure">{n('failed')}</span>
            <span className="figure-label">
              <CircleAlert size={14} /> Missed
            </span>
          </div>
        </div>
        <div className="row actions tr-again">
          {missed.length > 0 && (
            <button type="button" className="btn btn-primary" onClick={() => onAgain(missed)}>
              <RotateCcw size={15} /> Redo the {missed.length} unsolved
            </button>
          )}
          {!gameId && (
            <button type="button" className={`btn ${missed.length ? '' : 'btn-primary'}`} onClick={() => onAgain(null)}>
              <Play size={15} /> Another round
            </button>
          )}
          <a className="btn btn-ghost" href={back}>
            {gameId ? 'Back to the game' : 'Pick another exercise'}
          </a>
        </div>
        <ul className="tr-results">
          {list.map((e) => {
            const o = outcomes[e.key] ?? 'failed'
            return (
              <li key={e.key} className={o}>
                <span className="tr-result-board">
                  <Position ex={e} />
                </span>
                <span className="tr-result-move row">
                  <ClsBadge cls={e.cls} /> You played {e.played}
                </span>
                <span className="tr-result-opening muted">{e.opening}</span>
                <span className={`outcome ${o}`}>{OUTCOME_WORD[o]}</span>
                <a className="btn btn-sm btn-ghost tr-result-link" href={`#/game/${e.gameId}?ply=${e.ply}`}>
                  View in the game
                </a>
              </li>
            )
          })}
        </ul>
      </>
    )
  }

  const ex = list[idx]
  return (
    <>
      {head}
      <div className="session-bar" aria-hidden="true">
        {list.map((e, i) => (
          <span key={e.key} className={`seg-step ${i === idx ? 'now' : ''} ${outcomes[e.key] ?? ''}`} />
        ))}
      </div>
      <ExercisePlayer
        key={ex.key}
        ex={ex}
        goal={mode.goal(ex)}
        convertMoves={mode.convertMoves}
        timed={mode.timed}
        onDone={(o) => {
          recordOutcome(ex.key, o)
          setOutcomes((prev) => ({ ...prev, [ex.key]: o }))
          setStreak((n) => (o === 'solved' ? n + 1 : 0))
        }}
        onNext={() => setIdx((i) => i + 1)}
        nextLabel={idx === list.length - 1 ? 'See results' : 'Next'}
      />
    </>
  )
}

/* ---------------- overview strip ---------------- */

/** The training options, ranked by what they cost, shown right after analysis on the overview. */
export function TrainingStrip() {
  const ags = useAnalyzed()
  const analysed = ags.filter((a) => a.analysis).length
  const exercises = useMemo(() => buildExercises(ags), [ags])
  const stats = useMemo(() => modeStats(exercises, analysed), [exercises, analysed])
  if (!analysed || !exercises.length) return null
  const due = dueCount(exercises)
  const top = stats
    .filter((st) => st.mode.rankable && st.items.length > 0)
    .sort((a, b) => b.costPerGame - a.costPerGame)
    .slice(0, 4)
  const taken = new Set<string>()

  return (
    <section className="strip" aria-labelledby="train-strip-title">
      <div className="strip-head">
        <h2 id="train-strip-title" className="panel-title">
          Train your mistakes
        </h2>
        <a className="btn btn-sm btn-ghost" href="#/train">
          See all exercises
        </a>
      </div>
      <div className="strip-grid">
        {due > 0 && (
          <a className="strip-item" href="#/train/review">
            <span className="strip-text">
              <span className="strip-figure measure">{due}</span>
              <b>Today’s review</b>
              <span className="muted">Positions that are due again.</span>
            </span>
          </a>
        )}
        {top.slice(0, due > 0 ? 3 : 4).map((st, i) => {
          const ex = showcase(st.items, taken)
          return (
            <a key={st.mode.id} className={`strip-item ${i === 0 ? 'first' : ''}`} href={`#/train/${st.mode.id}`}>
              {ex && (
                <span className="strip-board">
                  <Position ex={ex} />
                </span>
              )}
              <span className="strip-text">
                <span className="strip-figure measure">{st.items.length}</span>
                <b>{st.mode.title}</b>
                <span className="muted">−{st.costPerGame.toFixed(1)}% per game</span>
              </span>
            </a>
          )
        })}
      </div>
    </section>
  )
}
