import { Chess } from 'chess.js'
import { useMemo, useState } from 'react'
import { Area, AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { MiniBoard } from '../components/Board'
import { ChartTip, Empty, Seg, WDLBar } from '../components/ui'
import { buildInsights, type Insight } from '../lib/insights'
import {
  groupBy,
  mainSpeed,
  mean,
  openingTable,
  PHASE_LABEL,
  PIECE_LABEL,
  ratingSeries,
  SPEED_LABEL,
  userMoves,
  wdl,
} from '../lib/stats'
import { useAnalyzed, useStore } from '../lib/store'
import type { AnalyzedGame, Color, MoveClass, MoveInfo, Phase, Speed } from '../lib/types'
import '../styles/overview.css'
import { TrainingStrip } from './Training'
import { CLASS_META, accColor, fmtDate, fmtPct, tok } from '../components/helpers'

export function Overview() {
  const s = useStore()
  const ags = useAnalyzed()
  const games = useMemo(() => ags.map((a) => a.game), [ags])
  const analyzed = useMemo(() => ags.filter((a) => a.analysis), [ags])
  const total = wdl(games)
  const insights = useMemo(() => buildInsights(ags), [ags])
  const spots = useMemo(() => {
    const used = new Set<string>()
    return insights.slice(0, 6).map((i) => insightSpot(i, ags, used))
  }, [insights, ags])
  const [speed, setSpeed] = useState<Speed | undefined>(() => mainSpeed(games))
  const speeds = useMemo(() => [...groupBy(games, (g) => g.speed).keys()] as Speed[], [games])

  const series = useMemo(() => ratingSeries(games.filter((g) => g.speed === speed)), [games, speed])
  const current = series[series.length - 1]?.rating ?? 0
  const startR = series[0]?.rating ?? 0
  const peak = Math.max(0, ...series.map((p) => p.rating))

  const acc = mean(analyzed.map((a) => a.analysis!.userAccuracy))
  const moves = analyzed.flatMap(userMoves)
  const perGame = (c: MoveClass) =>
    analyzed.length ? moves.filter((m) => m.cls === c).length / analyzed.length : 0

  const accTrend = useMemo(() => {
    const sorted = [...analyzed].sort((a, b) => a.game.playedAt - b.game.playedAt)
    const win = Math.max(5, Math.round(sorted.length / 12))
    return sorted.map((a, i) => {
      const slice = sorted.slice(Math.max(0, i - win + 1), i + 1)
      return {
        i,
        date: a.game.playedAt,
        acc: a.analysis!.userAccuracy,
        avg: mean(slice.map((x) => x.analysis!.userAccuracy)),
      }
    })
  }, [analyzed])

  const classDist = (['brilliant', 'great', 'best', 'excellent', 'good', 'inaccuracy', 'mistake', 'miss', 'blunder'] as MoveClass[]).map(
    (c) => ({ cls: c, n: moves.filter((m) => m.cls === c).length }),
  )
  const classTotal = classDist.reduce((a, b) => a + b.n, 0)
  const delta = current - startR

  return (
    <div className="ov">
      <div className="page-head">
        <div>
          <h1 className="page-title">Overview</h1>
          <p className="page-sub">
            {games.length} games, from {fmtDate(games[games.length - 1].playedAt)} to {fmtDate(games[0].playedAt)}
            {analyzed.length < games.length && `. ${analyzed.length} analysed so far.`}
          </p>
        </div>
      </div>

      <section className="ov-figures" aria-label="Your figures">
        <div className="ov-fig ov-fig-score">
          <span className="ov-fig-label">Score</span>
          <span className="ov-fig-value">{fmtPct(total.score)}</span>
          <div className="ov-fig-sub">
            <WDLBar w={total} height={6} />
            <span>
              <b className="ov-w">{total.wins} wins</b>, <b className="ov-d">{total.draws} draws</b>,{' '}
              <b className="ov-l">{total.losses} losses</b>
            </span>
          </div>
        </div>
        <div className="ov-fig">
          <span className="ov-fig-label">Average accuracy</span>
          <span className="ov-fig-value" style={analyzed.length ? { color: accColor(acc) } : undefined}>
            {analyzed.length ? fmtPct(acc, 1) : '…'}
          </span>
          <span className="ov-fig-sub">{analyzed.length ? `in ${analyzed.length} analysed games` : 'Analysing…'}</span>
        </div>
        <div className="ov-fig">
          <span className="ov-fig-label">Blunders per game</span>
          <span className="ov-fig-value">{analyzed.length ? perGame('blunder').toFixed(2) : '…'}</span>
          <span className="ov-fig-sub">
            {analyzed.length
              ? `${(perGame('mistake') + perGame('miss')).toFixed(2)} mistakes and ${perGame('inaccuracy').toFixed(2)} inaccuracies`
              : ''}
          </span>
        </div>
        <div className="ov-fig">
          <span className="ov-fig-label">{`${speed ? SPEED_LABEL[speed] : ''} rating`}</span>
          <span className="ov-fig-value">{current || '—'}</span>
          <span className="ov-fig-sub">
            <span className={delta >= 0 ? 'delta-up' : 'delta-down'}>
              {delta >= 0 ? '+' : ''}
              {delta}
            </span>{' '}
            over the period, peak {peak}
          </span>
        </div>
      </section>

      <TrainingStrip />

      <div className="ov-main">
        <section className="ov-costs" aria-labelledby="ov-costs-title">
          <h2 id="ov-costs-title" className="ov-h">
            What is costing you most
          </h2>
          {insights.length ? (
            <ol className="ov-list">
              {insights.slice(0, 6).map((i, n) => (
                <InsightCard key={i.id} insight={i} rank={n + 1} spot={spots[n]} />
              ))}
            </ol>
          ) : (
            <Empty>
              {s.status === 'analyzing'
                ? 'Working out weaknesses as games are analysed…'
                : 'Not enough data yet. Try with more games.'}
            </Empty>
          )}
        </section>

        <div className="ov-side">
          <section className="ov-block" aria-labelledby="ov-rating-title">
            <div className="ov-block-head">
              <h2 id="ov-rating-title" className="ov-h">
                Rating over time
              </h2>
              {speeds.length > 1 && (
                <Seg
                  value={speed ?? speeds[0]}
                  onChange={setSpeed}
                  options={speeds.map((sp) => ({ value: sp, label: SPEED_LABEL[sp] }))}
                />
              )}
            </div>
            <ResponsiveContainer width="100%" height={180}>
              <AreaChart data={series} margin={{ top: 6, right: 4, left: -18, bottom: 0 }}>
                <CartesianGrid stroke={tok('--color-rule-2')} vertical={false} />
                <XAxis dataKey="i" hide />
                <YAxis domain={['dataMin - 20', 'dataMax + 20']} tickLine={false} axisLine={false} />
                <Tooltip
                  content={({ active, payload }) => (
                    <ChartTip
                      active={active}
                      label={payload?.[0] ? fmtDate(payload[0].payload.date) : ''}
                      rows={[{ name: 'Rating', value: payload?.[0]?.payload.rating }]}
                    />
                  )}
                />
                <Area type="monotone" dataKey="rating" stroke={tok('--color-accent')} strokeWidth={1.5} fill={tok('--color-accent')} fillOpacity={0.08} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </section>

          <section className="ov-block" aria-labelledby="ov-acc-title">
            <div className="ov-block-head">
              <h2 id="ov-acc-title" className="ov-h">
                Accuracy
              </h2>
            </div>
            {accTrend.length > 2 ? (
              <ResponsiveContainer width="100%" height={150}>
                <LineChart data={accTrend} margin={{ top: 6, right: 4, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke={tok('--color-rule-2')} vertical={false} />
                  <XAxis dataKey="i" hide />
                  <YAxis domain={[40, 100]} ticks={[40, 60, 80, 100]} tickLine={false} axisLine={false} />
                  <Tooltip
                    content={({ active, payload }) => (
                      <ChartTip
                        active={active}
                        label={payload?.[0] ? fmtDate(payload[0].payload.date) : ''}
                        rows={[
                          { name: 'Game', value: fmtPct(payload?.[0]?.payload.acc ?? 0, 1) },
                          { name: 'Average', value: fmtPct(payload?.[0]?.payload.avg ?? 0, 1) },
                        ]}
                      />
                    )}
                  />
                  <Line dataKey="acc" stroke={tok('--color-muted-2')} strokeWidth={0} dot={{ r: 1.6, fill: tok('--color-muted-2') }} isAnimationActive={false} />
                  <Line dataKey="avg" stroke={tok('--color-accent-2')} strokeWidth={2} dot={false} type="monotone" isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <Empty>Waiting for analysed games…</Empty>
            )}
          </section>
        </div>
      </div>

      <div className="ov-splits">
        <section className="ov-block" aria-labelledby="ov-colour-title">
          <h2 id="ov-colour-title" className="ov-h">
            By colour
          </h2>
          {(['white', 'black'] as const).map((c) => {
            const w = wdl(games.filter((g) => g.userColor === c))
            const a = mean(analyzed.filter((x) => x.game.userColor === c).map((x) => x.analysis!.userAccuracy))
            return (
              <div key={c} className="ov-split">
                <div className="ov-split-row">
                  <span className={`piece-dot ${c}`} />
                  <b>{c === 'white' ? 'White' : 'Black'}</b>
                  <span className="ov-split-n">{w.games}</span>
                  <span className="spacer" />
                  <span className="ov-split-score">{fmtPct(w.score)}</span>
                  <span className="ov-split-acc" style={a ? { color: accColor(a) } : undefined}>
                    {a ? `${a.toFixed(1)}%` : ''}
                  </span>
                </div>
                <WDLBar w={w} />
              </div>
            )
          })}
        </section>

        <section className="ov-block" aria-labelledby="ov-speed-title">
          <h2 id="ov-speed-title" className="ov-h">
            By speed
          </h2>
          {speeds.map((sp) => {
            const w = wdl(games.filter((g) => g.speed === sp))
            return (
              <div key={sp} className="ov-split">
                <div className="ov-split-row">
                  <b>{SPEED_LABEL[sp]}</b>
                  <span className="ov-split-n">{w.games}</span>
                  <span className="spacer" />
                  <span className="ov-split-score">{fmtPct(w.score)}</span>
                </div>
                <WDLBar w={w} />
              </div>
            )
          })}
        </section>

        <section className="ov-block" aria-labelledby="ov-quality-title">
          <h2 id="ov-quality-title" className="ov-h">
            Quality of your moves
          </h2>
          {classTotal ? (
            <>
              <div className="wdl ov-quality-bar">
                {classDist.map((c) => (
                  <div key={c.cls} style={{ width: `${(c.n / classTotal) * 100}%`, background: CLASS_META[c.cls].color }} />
                ))}
              </div>
              <div className="ov-quality-legend">
                {classDist.map((c) => (
                  <div key={c.cls} className="ov-quality-item">
                    <span className="swatch" style={{ background: CLASS_META[c.cls].color }} />
                    <span className="muted">{CLASS_META[c.cls].label}</span>
                    <span className="spacer" />
                    <span className="num">{fmtPct((c.n / classTotal) * 100, 1)}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <Empty>Waiting for analysis…</Empty>
          )}
        </section>
      </div>
    </div>
  )
}

/* ---------------- one ranked cost, shown on a real position ---------------- */

const ERRORS: MoveClass[] = ['blunder', 'mistake', 'miss']

interface Spot {
  fen: string
  orientation: Color
  caption: string
  label: string
  move?: { from: string; to: string; cls: MoveClass }
}

/** The worst move (largest win-chance loss) among candidates, as a position just after it was played. */
function worstMove(all: { a: AnalyzedGame; m: MoveInfo }[], used: Set<string>): Spot | undefined {
  const key = (c: { a: AnalyzedGame; m: MoveInfo }) => `${c.a.game.id}:${c.m.ply}`
  const cands = all.filter((c) => !used.has(key(c)))
  if (!cands.length) return undefined
  const pick = cands.reduce((best, c) => (c.m.wcLoss > best.m.wcLoss ? c : best))
  used.add(key(pick))
  const { a, m } = pick
  const from = m.uci.slice(0, 2)
  const to = m.uci.slice(2, 4)
  let fen = m.fenBefore
  try {
    const ch = new Chess(m.fenBefore)
    ch.move({ from, to, promotion: m.uci[4] ?? 'q' })
    fen = ch.fen()
  } catch {
    /* keep the position before the move */
  }
  const no = Math.floor(m.ply / 2) + 1
  const caption = `${no}${m.color === 'white' ? '.' : '…'} ${m.san}`
  return {
    fen,
    orientation: a.game.userColor,
    caption,
    label: `Position after ${caption}, against ${a.game.userColor === 'white' ? a.game.black.name : a.game.white.name}`,
    move: { from, to, cls: m.cls },
  }
}

/** One position per insight; `used` keeps two insights from showing the same move. */
function insightSpot(i: Insight, ags: AnalyzedGame[], used: Set<string>): Spot | undefined {
  const analyzed = ags.filter((a) => a.analysis)
  const each = (test: (a: AnalyzedGame, m: MoveInfo) => boolean, games = analyzed) =>
    games.flatMap((a) => userMoves(a).filter((m) => test(a, m)).map((m) => ({ a, m })))
  const isErr = (m: MoveInfo) => ERRORS.includes(m.cls)

  switch (i.id) {
    case 'worst-opening':
    case 'best-opening': {
      const rows = openingTable(ags, 'family').filter((o) => o.games >= 5)
      const row = [...rows].sort((a, b) => (i.id === 'worst-opening' ? a.score - b.score : b.score - a.score))[0]
      const g = row && ags.find((a) => a.game.opening.family === row.name && a.game.userColor === row.color)?.game
      if (!g) return undefined
      try {
        const ch = new Chess()
        for (const san of g.sans.slice(0, Math.max(1, Math.min(g.opening.ply || 8, g.sans.length)))) ch.move(san)
        return { fen: ch.fen(), orientation: g.userColor, caption: g.opening.eco, label: `${g.opening.name}, ${g.opening.eco}` }
      } catch {
        return undefined
      }
    }
    case 'weak-phase': {
      const phase = (Object.keys(PHASE_LABEL) as Phase[]).find((p) => i.title.includes(PHASE_LABEL[p].toLowerCase()))
      return worstMove(each((_, m) => m.phase === phase && isErr(m)), used)
    }
    case 'time-trouble':
      return worstMove(each((a, m) => !!a.game.initial && m.clock !== undefined && m.clock / a.game.initial <= 0.1 && isErr(m)), used)
    case 'impulsive':
      return worstMove(each((_, m) => m.thinkTime !== undefined && m.thinkTime < 2 && isErr(m)), used)
    case 'blown-wins':
      return worstMove(each((_, m) => isErr(m), analyzed.filter((a) => a.analysis!.blownWin)), used)
    case 'missed-mates':
      return worstMove(each((_, m) => !!m.missedMate), used)
    case 'piece': {
      const piece = Object.keys(PIECE_LABEL).find((p) => i.title.includes(PIECE_LABEL[p].toLowerCase()))
      return worstMove(each((_, m) => m.piece === piece && isErr(m)), used)
    }
    case 'conversion':
      return worstMove(
        each(
          (_, m) => m.phase === 'endgame' && isErr(m),
          analyzed.filter((a) => a.analysis!.reachedEndgame && (a.analysis!.endgameStartCp ?? 0) >= 200 && a.game.result !== 'win'),
        ),
        used,
      )
    default:
      return undefined
  }
}

/** The insight's own headline figure: the first percentage it states, or the count that leads its title. */
function insightFigure(i: Insight): string | undefined {
  return i.detail.match(/\d+%/)?.[0] ?? i.title.match(/^\d+/)?.[0]
}

export function InsightCard({ insight: i, rank, spot }: { insight: Insight; rank: number; spot?: Spot }) {
  const figure = insightFigure(i)
  // the weak-phase figure is that phase's accuracy: colour it as an accuracy, not as the insight's tone
  const figureStyle = i.id === 'weak-phase' && figure ? { color: accColor(parseFloat(figure)) } : undefined
  const body = (
    <>
      <span className="ov-rank" aria-hidden="true">
        {rank}
      </span>
      <div className="ov-item-object">
        {spot ? (
          <figure className="ov-pos">
            <MiniBoard
              fen={spot.fen}
              orientation={spot.orientation}
              lastMove={spot.move ? { from: spot.move.from, to: spot.move.to } : undefined}
              badge={spot.move ? { square: spot.move.to, cls: spot.move.cls } : undefined}
              label={spot.label}
            />
            <figcaption>{spot.caption}</figcaption>
          </figure>
        ) : (
          figure && (
            <span className="ov-item-figure ov-item-figure-solo" style={figureStyle}>
              {figure}
            </span>
          )
        )}
      </div>
      <div className="ov-item-text">
        <div className="ov-item-head">
          <h3>{i.title}</h3>
          {spot && figure && (
            <span className="ov-item-figure" style={figureStyle}>
              {figure}
            </span>
          )}
        </div>
        <p>{i.detail}</p>
        <p className="ov-item-tip">{i.tip}</p>
      </div>
    </>
  )
  return (
    <li className={`ov-item ${i.tone}`}>
      {i.link ? (
        <a className="ov-item-in" href={i.link}>
          {body}
        </a>
      ) : (
        <div className="ov-item-in">{body}</div>
      )}
    </li>
  )
}
