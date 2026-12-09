import { ArrowLeft, CheckCircle2, CircleAlert, Flame, Lightbulb, Play, RotateCcw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ClsBadge, Empty } from '../components/ui'
import { useAnalyzed, useStore } from '../lib/store'
import {
  buildExercises,
  dueCount,
  modeById,
  modeStats,
  pickSession,
  recommended,
  recordOutcome,
  type Exercise,
  type Mode,
  type Outcome,
} from '../lib/training'
import { ExercisePlayer } from './Puzzles'

const SESSION = 10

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

  return (
    <>
      <PageHead
        sub={`${exercises.length} positions from ${analysed} analysed games${pending ? ', with more on the way' : ''}.`}
      />

      <div className="train-lead">
        {due > 0 && (
          <a className="panel lead-card" href="#/train/review">
            <span className="lead-figure measure">{due}</span>
            <span>
              <b>Today’s review</b>
              <span className="muted">Positions you missed that are due again.</span>
            </span>
            <span className="btn btn-primary">
              <Play size={14} /> Review
            </span>
          </a>
        )}
        {rec && (
          <a className="panel lead-card" href={`#/train/${rec.mode.id}`}>
            <span className="lead-figure measure">
              {rec.costPerGame.toFixed(1)}
              <small>%</small>
            </span>
            <span>
              <b>Start with: {rec.mode.title.toLowerCase()}</b>
              <span className="muted">
                This is where you lose the most: {rec.costPerGame.toFixed(1)}% winning chance per game.
              </span>
            </span>
            <span className={`btn ${due > 0 ? '' : 'btn-primary'}`}>
              <Play size={14} /> Start
            </span>
          </a>
        )}
      </div>

      <div className="panel flush">
        <table className="table modes">
          <thead>
            <tr>
              <th>Exercise</th>
              <th className="r">Positions</th>
              <th className="r">Mastered</th>
              <th className="r">Cost per game</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {stats
              .filter((st) => st.mode.id !== 'review')
              .map((st) => (
                <tr key={st.mode.id} className={st.items.length ? '' : 'off'}>
                  <td>
                    <div className="mode-name">
                      {st.mode.title}
                      {rec?.mode.id === st.mode.id && <span className="chip">Recommended</span>}
                      {st.mode.timed && <span className="chip">{st.mode.timed}s</span>}
                    </div>
                    <div className="mode-desc">{st.mode.desc}</div>
                  </td>
                  <td className="r measure">{st.items.length}</td>
                  <td className="r measure">
                    {st.items.length ? `${Math.round((st.solved / st.items.length) * 100)}%` : '—'}
                  </td>
                  <td className="r measure">{st.mode.rankable && st.items.length ? `${st.costPerGame.toFixed(1)}%` : '—'}</td>
                  <td className="r">
                    {st.items.length ? (
                      <a className="btn btn-sm" href={`#/train/${st.mode.id}`} aria-label={`Start ${st.mode.title}`}>
                        <Play size={13} /> Start
                      </a>
                    ) : (
                      <span className="faint">No positions</span>
                    )}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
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
  const list = useMemo(() => {
    if (retryKeys) return pool.filter((e) => retryKeys.includes(e.key))
    return pickSession(pool, SESSION, mode?.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round, mode?.id, gameId, pool.length === 0])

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
    <div className="page-head">
      <div>
        <a href={back} className="back-link">
          <ArrowLeft size={14} /> {gameId ? 'Back to the game' : 'Training'}
        </a>
        <h1 className="page-title">{mode.title}</h1>
        <p className="page-sub">{mode.desc}</p>
      </div>
      {list.length > 0 && idx < list.length && (
        <div className="row">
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
        <div className="panel">
          <div className="figures">
            <div>
              <span className="figure-value measure">{n('solved')}</span>
              <span className="figure-label">
                <CheckCircle2 size={14} /> First time
              </span>
            </div>
            <div>
              <span className="figure-value measure">{n('hint')}</span>
              <span className="figure-label">
                <Lightbulb size={14} /> With a hint
              </span>
            </div>
            <div>
              <span className="figure-value measure">{n('failed')}</span>
              <span className="figure-label">
                <CircleAlert size={14} /> Missed
              </span>
            </div>
          </div>
          <table className="table">
            <tbody>
              {list.map((e) => (
                <tr key={e.key}>
                  <td className="row">
                    <ClsBadge cls={e.cls} /> You played {e.played}
                  </td>
                  <td>{e.opening}</td>
                  <td className="r">
                    <span className={`outcome ${outcomes[e.key] ?? 'failed'}`}>
                      {outcomes[e.key] === 'solved' ? 'Solved' : outcomes[e.key] === 'hint' ? 'With a hint' : 'Missed'}
                    </span>
                  </td>
                  <td className="r">
                    <a className="btn btn-sm btn-ghost" href={`#/game/${e.gameId}?ply=${e.ply}`}>
                      View in the game
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="row actions">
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
        </div>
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

  return (
    <section className="panel flush strip" aria-labelledby="train-strip-title">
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
            <span className="strip-figure measure">{due}</span>
            <b>Today’s review</b>
            <span className="muted">Positions that are due again.</span>
          </a>
        )}
        {top.slice(0, due > 0 ? 3 : 4).map((st, i) => (
          <a key={st.mode.id} className="strip-item" href={`#/train/${st.mode.id}`}>
            <span className="strip-figure measure">{st.items.length}</span>
            <b>
              {st.mode.title}
              {i === 0 && <span className="chip">Recommended</span>}
            </b>
            <span className="muted">−{st.costPerGame.toFixed(1)}% per game</span>
          </a>
        ))}
      </div>
    </section>
  )
}
