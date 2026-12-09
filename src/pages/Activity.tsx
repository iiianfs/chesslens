import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, ChartTip, fmtPct, Seg, Stat, tint, tok, WDLBar } from '../components/ui'
import { activityGrid, afterResult, byHourBlock, bySessionIndex, sessions, WEEKDAYS, wdl } from '../lib/stats'
import { useAnalyzed } from '../lib/store'

const axis = { tickLine: false, axisLine: false } as const
const scoreColor = (s: number) => tok(s >= 55 ? '--win' : s <= 45 ? '--loss' : '--draw')

export function ActivityPage() {
  const ags = useAnalyzed()
  const games = useMemo(() => ags.map((a) => a.game), [ags])
  const [mode, setMode] = useState<'games' | 'score'>('games')
  const grid = useMemo(() => activityGrid(games), [games])
  const blocks = useMemo(() => byHourBlock(games), [games])
  const ar = useMemo(() => afterResult(games), [games])
  const si = useMemo(() => bySessionIndex(games), [games])
  const ss = useMemo(() => sessions(games), [games])
  const maxCell = Math.max(1, ...grid.flat().map((c) => c.games))

  const weekday = WEEKDAYS.map((d, i) => {
    const gs = games.filter((g) => (new Date(g.playedAt).getDay() + 6) % 7 === i)
    return { label: d, ...wdl(gs) }
  })

  const tilt = [
    { label: 'After a win', ...ar.afterWin },
    { label: 'After a draw', ...ar.afterDraw },
    { label: 'After a loss', ...ar.afterLoss },
    { label: 'After 2 losses', ...ar.afterTwoLosses },
  ].filter((t) => t.games > 0)

  const avgSession = ss.length ? games.length / ss.length : 0
  const longest = Math.max(0, ...ss.map((s) => s.length))

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Habits</h1>
          <p className="page-sub">When you play, when you play best, and how results affect you</p>
        </div>
      </div>

      <div className="grid g4" style={{ marginBottom: 16 }}>
        <Stat label="Sessions" value={ss.length} sub="a break of over 45 min starts a new session" />
        <Stat label="Games per session" value={avgSession.toFixed(1)} sub={`longest: ${longest}`} />
        <Stat
          label="Score after a loss"
          value={fmtPct(ar.afterLoss.score)}
          sub={`vs ${fmtPct(ar.afterWin.score)} after a win`}
        />
        <Stat
          label="Best time of day"
          value={[...blocks].filter((b) => b.games >= 5).sort((a, b) => b.score - a.score)[0]?.label ?? '—'}
          sub="with at least 5 games"
        />
      </div>

      <Card
        title="Activity map"
        hint={mode === 'games' ? 'games by day and hour' : 'score by day and hour'}
        action={
          <Seg
            value={mode}
            onChange={setMode}
            options={[
              { value: 'games', label: 'Volume' },
              { value: 'score', label: 'Performance' },
            ]}
          />
        }
      >
        <div className="heat">
          <span />
          {Array.from({ length: 24 }, (_, h) => (
            <span key={h} className="lbl" style={{ justifyContent: 'center' }}>
              {h % 3 === 0 ? h : ''}
            </span>
          ))}
          {grid.map((row, d) => (
            <Row key={d} label={WEEKDAYS[d]} row={row} mode={mode} max={maxCell} />
          ))}
        </div>
      </Card>

      <div className="grid g3" style={{ marginTop: 16 }}>
        <Card title="Effect of the last result" hint="within the same session">
          {tilt.map((t) => (
            <div key={t.label} style={{ marginBottom: 14 }}>
              <div className="row" style={{ fontSize: 14, marginBottom: 6 }}>
                <span>{t.label}</span>
                <span className="faint">{t.games}</span>
                <span className="spacer" />
                <span className="num" style={{ color: scoreColor(t.score) }}>
                  {fmtPct(t.score)}
                </span>
              </div>
              <WDLBar w={t} />
            </div>
          ))}
        </Card>

        <Card title="Performance by game number" hint="in the session">
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={si} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
              <CartesianGrid stroke={tok('--color-rule-2')} vertical={false} />
              <XAxis dataKey="label" {...axis} />
              <YAxis {...axis} domain={[0, 100]} unit="%" />
              <Tooltip
                cursor={{ fill: tok('--color-paper-2') }}
                content={({ active, payload, label }) => (
                  <ChartTip
                    active={active}
                    label={`${label} game`}
                    rows={[
                      { name: 'Score', value: fmtPct(payload?.[0]?.payload.score ?? 0) },
                      { name: 'Games', value: payload?.[0]?.payload.games },
                    ]}
                  />
                )}
              />
              <Bar dataKey="score" radius={[0, 0, 0, 0]}>
                {si.map((r) => (
                  <Cell key={r.label} fill={scoreColor(r.score)} fillOpacity={r.games ? 0.9 : 0.2} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <Card title="By day of the week">
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={weekday} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
              <CartesianGrid stroke={tok('--color-rule-2')} vertical={false} />
              <XAxis dataKey="label" {...axis} />
              <YAxis {...axis} domain={[0, 100]} unit="%" />
              <Tooltip
                cursor={{ fill: tok('--color-paper-2') }}
                content={({ active, payload, label }) => (
                  <ChartTip
                    active={active}
                    label={label}
                    rows={[
                      { name: 'Score', value: fmtPct(payload?.[0]?.payload.score ?? 0) },
                      { name: 'Games', value: payload?.[0]?.payload.games },
                    ]}
                  />
                )}
              />
              <Bar dataKey="score" radius={[0, 0, 0, 0]}>
                {weekday.map((r) => (
                  <Cell key={r.label} fill={scoreColor(r.score)} fillOpacity={r.games ? 0.9 : 0.2} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>

      <div style={{ marginTop: 16 }} />
      <Card title="By time of day" hint="local time">
        <div className="grid g4">
          {blocks.map((b) => (
            <div key={b.label}>
              <div className="row" style={{ fontSize: 14, marginBottom: 6 }}>
                <b style={{ fontWeight: 550 }}>{b.label}</b>
                <span className="faint">{b.sub}</span>
                <span className="spacer" />
                <span className="num" style={{ color: b.games ? scoreColor(b.score) : undefined }}>
                  {b.games ? fmtPct(b.score) : '—'}
                </span>
              </div>
              <WDLBar w={b} />
              <div className="faint" style={{ fontSize: 12, marginTop: 4 }}>
                {b.games} games
              </div>
            </div>
          ))}
        </div>
      </Card>
    </>
  )
}

function Row({
  label,
  row,
  mode,
  max,
}: {
  label: string
  row: { games: number; points: number }[]
  mode: 'games' | 'score'
  max: number
}) {
  return (
    <>
      <span className="lbl">{label}</span>
      {row.map((c, h) => {
        let bg = 'var(--color-paper-2)'
        if (c.games) {
          if (mode === 'games') bg = tint('--color-accent', Math.round(15 + 85 * (c.games / max)))
          else {
            const s = c.points / c.games
            bg = s >= 0.5 ? tint('--win', Math.round(20 + (s - 0.5) * 160)) : tint('--loss', Math.round(20 + (0.5 - s) * 160))
          }
        }
        return (
          <div
            key={h}
            className="cell"
            style={{ background: bg }}
            title={`${label} ${h}:00, ${c.games} games${c.games ? `, ${Math.round((c.points / c.games) * 100)}%` : ''}`}
          />
        )
      })}
    </>
  )
}
