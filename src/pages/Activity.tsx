import { useMemo, useState, type CSSProperties } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartTip, Seg, WDLBar } from '../components/ui'
import { activityGrid, afterResult, byHourBlock, bySessionIndex, sessions, WEEKDAYS, wdl } from '../lib/stats'
import { useAnalyzed } from '../lib/store'
import '../styles/data.css'
import '../styles/activity.css'
import { fmtPct, tint, tok } from '../components/helpers'

const axis = { tickLine: false, axisLine: false } as const
const scoreColor = (s: number) => tok(s >= 55 ? '--win' : s <= 45 ? '--loss' : '--draw')
const scoreVar = (s: number) => (s >= 55 ? 'var(--win)' : s <= 45 ? 'var(--loss)' : 'var(--draw)')

type HeatCell = { games: number; points: number }

function cellBg(c: HeatCell, mode: 'games' | 'score', max: number) {
  if (!c.games) return 'var(--color-paper-2)'
  if (mode === 'games') return tint('--color-accent', Math.round(15 + 85 * (c.games / max)))
  const s = c.points / c.games
  return s >= 0.5 ? tint('--win', Math.round(20 + (s - 0.5) * 160)) : tint('--loss', Math.round(20 + (0.5 - s) * 160))
}

export function ActivityPage() {
  const ags = useAnalyzed()
  const games = useMemo(() => ags.map((a) => a.game), [ags])
  const [mode, setMode] = useState<'games' | 'score'>('games')
  const [hover, setHover] = useState<{ d: number; h: number } | null>(null)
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
  const best = [...blocks].filter((b) => b.games >= 5).sort((a, b) => b.score - a.score)[0]
  const hc = hover ? grid[hover.d][hover.h] : null

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Habits</h1>
          <p className="page-sub">When you play, when you play best, and how results affect you</p>
        </div>
      </div>

      <section className="dz-sec hm-sec">
        <div className="dz-head">
          <div>
            <h2 className="dz-h">Activity map</h2>
            <p className="dz-cap">{mode === 'games' ? 'games by day and hour' : 'score by day and hour'}</p>
          </div>
          <Seg
            value={mode}
            onChange={setMode}
            options={[
              { value: 'games', label: 'Volume' },
              { value: 'score', label: 'Performance' },
            ]}
          />
        </div>

        <div className="heat" onMouseLeave={() => setHover(null)}>
          {Array.from({ length: 24 }, (_, h) => (
            <span
              key={`h${h}`}
              className={h % 3 === 0 ? 'lbl hr' : 'lbl hr minor'}
              style={{ '--h': h + 2 } as CSSProperties}
            >
              {h}
            </span>
          ))}
          {grid.map((row, d) => (
            <Row key={d} d={d} label={WEEKDAYS[d]} row={row} mode={mode} max={maxCell} onHover={setHover} />
          ))}
        </div>

        <div className="hm-foot" aria-live="polite">
          {hc && hover ? (
            <span className="hm-read">
              <b>
                {WEEKDAYS[hover.d]} {hover.h}:00
              </b>
              <span className="num">{hc.games} games</span>
              {hc.games > 0 && (
                <span className="num" style={{ color: scoreVar((hc.points / hc.games) * 100) }}>
                  {Math.round((hc.points / hc.games) * 100)}%
                </span>
              )}
            </span>
          ) : (
            <span className="hm-legend">
              {mode === 'games' ? (
                <>
                  <span className="num">1</span>
                  <span className="hm-ramp vol" aria-hidden="true" />
                  <span className="num">{maxCell} games</span>
                </>
              ) : (
                <>
                  <span className="num">0%</span>
                  <span className="hm-ramp perf" aria-hidden="true" />
                  <span className="num">100%</span>
                </>
              )}
            </span>
          )}
        </div>
      </section>

      <div className="dz-grid">
        <section className="dz-sec">
          <div className="dz-head">
            <div>
              <h2 className="dz-h">Effect of the last result</h2>
              <p className="dz-cap">within the same session</p>
            </div>
          </div>
          <div className="dz-figs">
            <div className="dz-fig">
              <span className="dz-fig-v" style={{ color: scoreVar(ar.afterLoss.score) }}>
                {fmtPct(ar.afterLoss.score)}
              </span>
              <span className="dz-fig-l">Score after a loss</span>
              <span className="dz-fig-s">vs {fmtPct(ar.afterWin.score)} after a win</span>
            </div>
          </div>
          {tilt.map((t) => (
            <div key={t.label} className="ac-row">
              <div className="ac-row-top">
                <span>{t.label}</span>
                <span className="faint num">{t.games}</span>
                <span className="spacer" />
                <span className="num ac-pct" style={{ color: scoreColor(t.score) }}>
                  {fmtPct(t.score)}
                </span>
              </div>
              <WDLBar w={t} height={10} />
            </div>
          ))}
        </section>

        <section className="dz-sec">
          <div className="dz-head">
            <div>
              <h2 className="dz-h">Performance by game number</h2>
              <p className="dz-cap">in the session</p>
            </div>
          </div>
          <div className="dz-figs">
            <div className="dz-fig">
              <span className="dz-fig-v">{ss.length}</span>
              <span className="dz-fig-l">Sessions</span>
              <span className="dz-fig-s">a break of over 45 min starts a new session</span>
            </div>
            <div className="dz-fig">
              <span className="dz-fig-v">{avgSession.toFixed(1)}</span>
              <span className="dz-fig-l">Games per session</span>
              <span className="dz-fig-s">longest: {longest}</span>
            </div>
          </div>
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
        </section>

        <section className="dz-sec">
          <div className="dz-head">
            <h2 className="dz-h">By day of the week</h2>
          </div>
          <ResponsiveContainer width="100%" height={220}>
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
        </section>

        <section className="dz-sec">
          <div className="dz-head">
            <div>
              <h2 className="dz-h">By time of day</h2>
              <p className="dz-cap">local time</p>
            </div>
          </div>
          <div className="dz-figs">
            <div className="dz-fig">
              <span className="dz-fig-v ac-word" style={{ color: best ? scoreVar(best.score) : undefined }}>
                {best?.label ?? '—'}
              </span>
              <span className="dz-fig-l">Best time of day</span>
              <span className="dz-fig-s">with at least 5 games</span>
            </div>
          </div>
          <div className="ac-blocks">
            {blocks.map((b) => (
              <div key={b.label} className="ac-row">
                <div className="ac-row-top">
                  <b>{b.label}</b>
                  <span className="faint num">{b.sub}</span>
                  <span className="spacer" />
                  <span className="num ac-pct" style={{ color: b.games ? scoreColor(b.score) : undefined }}>
                    {b.games ? fmtPct(b.score) : '—'}
                  </span>
                </div>
                <WDLBar w={b} height={10} />
                <div className="faint ac-n">{b.games} games</div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  )
}

function Row({
  d,
  label,
  row,
  mode,
  max,
  onHover,
}: {
  d: number
  label: string
  row: HeatCell[]
  mode: 'games' | 'score'
  max: number
  onHover: (c: { d: number; h: number }) => void
}) {
  const vars = (h: number) => ({ '--d': d + 2, '--h': h + 2 }) as CSSProperties
  return (
    <>
      <span className="lbl day" style={{ '--d': d + 2 } as CSSProperties}>
        {label}
      </span>
      {row.map((c, h) => (
        <div
          key={h}
          className={c.games ? 'cell' : 'cell empty-cell'}
          style={{ ...vars(h), background: cellBg(c, mode, max) }}
          onMouseEnter={() => onHover({ d, h })}
          onClick={() => onHover({ d, h })}
          title={`${label} ${h}:00, ${c.games} games${c.games ? `, ${Math.round((c.points / c.games) * 100)}%` : ''}`}
        />
      ))}
    </>
  )
}
