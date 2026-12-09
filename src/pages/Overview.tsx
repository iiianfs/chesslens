import { Lightbulb } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Area, AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, ChartTip, CLASS_META, Empty, fmtDate, fmtPct, Seg, Stat, tok, WDLBar } from '../components/ui'
import { buildInsights, type Insight } from '../lib/insights'
import { groupBy, mainSpeed, mean, ratingSeries, SPEED_LABEL, userMoves, wdl } from '../lib/stats'
import { useAnalyzed, useStore } from '../lib/store'
import type { MoveClass, Speed } from '../lib/types'
import { TrainingStrip } from './Training'

export function Overview() {
  const s = useStore()
  const ags = useAnalyzed()
  const games = useMemo(() => ags.map((a) => a.game), [ags])
  const analyzed = useMemo(() => ags.filter((a) => a.analysis), [ags])
  const total = wdl(games)
  const insights = useMemo(() => buildInsights(ags), [ags])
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

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Overview</h1>
          <p className="page-sub">
            {games.length} games, from {fmtDate(games[games.length - 1].playedAt)} to {fmtDate(games[0].playedAt)}
            {analyzed.length < games.length && `. ${analyzed.length} analysed so far.`}
          </p>
        </div>
      </div>

      <div className="grid g4" style={{ marginBottom: 16 }}>
        <Stat
          label="Score"
          value={fmtPct(total.score)}
          sub={`${total.wins} wins, ${total.draws} draws, ${total.losses} losses`}
        />
        <Stat
          label="Average accuracy"
          value={analyzed.length ? fmtPct(acc, 1) : '…'}
          sub={analyzed.length ? `in ${analyzed.length} analysed games` : 'Analysing…'}
        />
        <Stat
          label="Blunders per game"
          value={analyzed.length ? perGame('blunder').toFixed(2) : '…'}
          sub={analyzed.length ? `${(perGame('mistake') + perGame('miss')).toFixed(2)} mistakes and ${perGame('inaccuracy').toFixed(2)} inaccuracies` : ''}
        />
        <Stat
          label={`${speed ? SPEED_LABEL[speed] : ''} rating`}
          value={current || '—'}
          sub={
            <>
              <span className={current >= startR ? 'delta-up' : 'delta-down'}>
                {current >= startR ? '+' : ''}
                {current - startR}
              </span>{' '}
              over the period, peak {peak}
            </>
          }
        />
      </div>

      <TrainingStrip />

      <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1.25fr) minmax(0,1fr)', marginBottom: 16 }}>
        <Card title="What is costing you most" hint="ranked by impact">
          {insights.length ? (
            <div className="stack" style={{ gap: 10 }}>
              {insights.slice(0, 6).map((i) => (
                <InsightCard key={i.id} insight={i} />
              ))}
            </div>
          ) : (
            <Empty>
              {s.status === 'analyzing'
                ? 'Working out weaknesses as games are analysed…'
                : 'Not enough data yet. Try with more games.'}
            </Empty>
          )}
        </Card>

        <div className="stack">
          <Card
            title="Rating over time"
            action={
              speeds.length > 1 && (
                <Seg
                  value={speed ?? speeds[0]}
                  onChange={setSpeed}
                  options={speeds.map((sp) => ({ value: sp, label: SPEED_LABEL[sp] }))}
                />
              )
            }
          >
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
                <Area type="monotone" dataKey="rating" stroke={tok('--color-accent')} strokeWidth={1.5} fill={tok('--color-accent')} fillOpacity={0.08} />
              </AreaChart>
            </ResponsiveContainer>
          </Card>

          <Card title="Accuracy" hint="moving average">
            {accTrend.length > 2 ? (
              <ResponsiveContainer width="100%" height={150}>
                <LineChart data={accTrend} margin={{ top: 6, right: 4, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke={tok('--color-rule-2')} vertical={false} />
                  <XAxis dataKey="i" hide />
                  <YAxis domain={[40, 100]} tickLine={false} axisLine={false} />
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
          </Card>
        </div>
      </div>

      <div className="grid g3">
        <Card title="By colour">
          {(['white', 'black'] as const).map((c) => {
            const w = wdl(games.filter((g) => g.userColor === c))
            const a = mean(analyzed.filter((x) => x.game.userColor === c).map((x) => x.analysis!.userAccuracy))
            return (
              <div key={c} style={{ marginBottom: 14 }}>
                <div className="row" style={{ marginBottom: 6, fontSize: 14 }}>
                  <span className={`piece-dot ${c}`} />
                  <b style={{ fontWeight: 550 }}>{c === 'white' ? 'White' : 'Black'}</b>
                  <span className="faint">{w.games}</span>
                  <span className="spacer" />
                  <span className="num">{fmtPct(w.score)}</span>
                  <span className="faint num" style={{ width: 70, textAlign: 'right' }}>
                    {a ? `${a.toFixed(1)}%` : ''}
                  </span>
                </div>
                <WDLBar w={w} />
              </div>
            )
          })}
        </Card>

        <Card title="By speed">
          {speeds.map((sp) => {
            const w = wdl(games.filter((g) => g.speed === sp))
            return (
              <div key={sp} style={{ marginBottom: 14 }}>
                <div className="row" style={{ marginBottom: 6, fontSize: 14 }}>
                  <b style={{ fontWeight: 550 }}>{SPEED_LABEL[sp]}</b>
                  <span className="faint">{w.games}</span>
                  <span className="spacer" />
                  <span className="num">{fmtPct(w.score)}</span>
                </div>
                <WDLBar w={w} />
              </div>
            )
          })}
        </Card>

        <Card title="Quality of your moves">
          {classTotal ? (
            <>
              <div className="wdl" style={{ height: 12, marginBottom: 14 }}>
                {classDist.map((c) => (
                  <div key={c.cls} style={{ width: `${(c.n / classTotal) * 100}%`, background: CLASS_META[c.cls].color }} />
                ))}
              </div>
              <div className="grid g2" style={{ gap: '6px 16px', fontSize: 13 }}>
                {classDist.map((c) => (
                  <div key={c.cls} className="row" style={{ gap: 8 }}>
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
        </Card>
      </div>
    </>
  )
}

export function InsightCard({ insight: i }: { insight: Insight }) {
  const body = (
    <>
      <span className="bar" />
      <div>
        <div className="row" style={{ gap: 8 }}>
          <h4>{i.title}</h4>
          <span className="spacer" />
          <span className="chip">{i.area}</span>
        </div>
        <p>{i.detail}</p>
        <div className="tip">
          <Lightbulb size={14} />
          <span>{i.tip}</span>
        </div>
      </div>
    </>
  )
  return i.link ? (
    <a className={`insight ${i.tone}`} href={i.link}>
      {body}
    </a>
  ) : (
    <div className={`insight ${i.tone}`}>{body}</div>
  )
}
