import { useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { accColor, Card, ChartTip, Empty, fmtDate, fmtPct, go, Res, Stat, WDLBar, tok } from '../components/ui'
import { clockBuckets, endgameProfile, opponent, phaseTable, pieceErrors, thinkTimeBuckets, userMoves } from '../lib/stats'
import { useAnalyzed } from '../lib/store'

const axis = { tickLine: false, axisLine: false } as const

export function PhasesPage() {
  const ags = useAnalyzed()
  const analyzed = useMemo(() => ags.filter((a) => a.analysis), [ags])
  const phases = useMemo(() => phaseTable(analyzed), [analyzed])
  const clocks = useMemo(() => clockBuckets(analyzed), [analyzed])
  const think = useMemo(() => thinkTimeBuckets(analyzed), [analyzed])
  const eg = useMemo(() => endgameProfile(analyzed), [analyzed])
  const pieces = useMemo(() => pieceErrors(analyzed), [analyzed])
  const blown = analyzed.filter((a) => a.analysis!.blownWin)
  const missedMates = analyzed.flatMap((a) =>
    userMoves(a)
      .filter((m) => m.missedMate)
      .map((m) => ({ a, m })),
  )
  const hasClocks = clocks.some((c) => c.moves > 0)

  if (!analyzed.length) return <Empty>Waiting for games to be analysed…</Empty>

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Phases and clock</h1>
          <p className="page-sub">Where and when you drop points, across {analyzed.length} analysed games</p>
        </div>
      </div>

      <div className="grid g3" style={{ marginBottom: 16 }}>
        {phases.map((p) => (
          <div className="card" key={p.phase}>
            <div className="stat-label">{p.label}</div>
            <div className="row" style={{ alignItems: 'baseline' }}>
              <div className="stat-value" style={{ color: accColor(p.accuracy) }}>
                {p.moves ? p.accuracy.toFixed(1) : '—'}
              </div>
              <span className="faint" style={{ fontSize: 13 }}>
                % accuracy
              </span>
            </div>
            <div className="grid g3" style={{ marginTop: 12, gap: 8, fontSize: 12 }}>
              <Mini label="Blunders/100" value={p.blundersPer100.toFixed(1)} color="var(--c-blunder)" />
              <Mini label="Mistakes/100" value={p.mistakesPer100.toFixed(1)} color="var(--c-mistake)" />
              <Mini label="Imprec./100" value={p.inaccPer100.toFixed(1)} color="var(--c-inaccuracy)" />
            </div>
            <div className="stat-sub" style={{ marginTop: 10 }}>
              {p.moves} of your moves
            </div>
          </div>
        ))}
      </div>

      <div className="grid g2" style={{ marginBottom: 16 }}>
        <Card title="Errors by time left" hint="% of moves that are a mistake or blunder">
          {hasClocks ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={clocks} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
                <CartesianGrid stroke={tok('--color-rule-2')} vertical={false} />
                <XAxis dataKey="label" {...axis} />
                <YAxis {...axis} unit="%" />
                <Tooltip
                  cursor={{ fill: tok('--color-paper-2') }}
                  content={({ active, payload, label }) => (
                    <ChartTip
                      active={active}
                      label={`Clock ${label}`}
                      rows={[
                        { name: 'Errors', value: fmtPct(payload?.[0]?.payload.errorRate ?? 0, 1) },
                        { name: 'Blunders', value: fmtPct(payload?.[0]?.payload.blunderRate ?? 0, 1) },
                        { name: 'Moves', value: payload?.[0]?.payload.moves },
                      ]}
                    />
                  )}
                />
                <Bar dataKey="errorRate" radius={[0, 0, 0, 0]}>
                  {clocks.map((c, i) => (
                    <Cell key={c.label} fill={tok(['--win', '--draw', '--c-mistake', '--loss'][i])} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <Empty>These games have no clock data.</Empty>
          )}
        </Card>

        <Card title="Errors by thinking time" hint="are you moving too fast?">
          {think.some((t) => t.moves) ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={think} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
                <CartesianGrid stroke={tok('--color-rule-2')} vertical={false} />
                <XAxis dataKey="label" {...axis} />
                <YAxis {...axis} unit="%" />
                <Tooltip
                  cursor={{ fill: tok('--color-paper-2') }}
                  content={({ active, payload, label }) => (
                    <ChartTip
                      active={active}
                      label={label}
                      rows={[
                        { name: 'Errors', value: fmtPct(payload?.[0]?.payload.errorRate ?? 0, 1) },
                        { name: 'Moves', value: payload?.[0]?.payload.moves },
                      ]}
                    />
                  )}
                />
                <Bar dataKey="errorRate" fill={tok('--color-accent')} radius={[0, 0, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <Empty>No clock data.</Empty>
          )}
        </Card>
      </div>

      <div className="grid g4" style={{ marginBottom: 16 }}>
        <Stat label="Reach the endgame" value={fmtPct(eg.reachedPct)} sub={`${eg.reached} games`} />
        <Stat
          label="Won endgames converted"
          value={fmtPct(eg.conversion)}
          sub={`${eg.winningCount} endgames at +2 or better`}
        />
        <Stat label="Level endgames" value={fmtPct(eg.equalScore)} sub={`score in ${eg.equalCount} endgames`} />
        <Stat label="Lost endgames saved" value={fmtPct(eg.holdRate)} sub={`${eg.losingCount} endgames at −2 or worse`} />
      </div>

      <div className="grid g2" style={{ marginBottom: 16 }}>
        <Card title="Endgame types">
          {eg.byType.length ? (
            <table className="table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th className="r">Games</th>
                  <th style={{ width: 120 }}>Result</th>
                  <th className="r">Score</th>
                  <th className="r">Accuracy</th>
                </tr>
              </thead>
              <tbody>
                {eg.byType.map((t) => (
                  <tr key={t.type}>
                    <td>{t.type}</td>
                    <td className="r num muted">{t.games}</td>
                    <td>
                      <WDLBar w={t} />
                    </td>
                    <td className="r num">{fmtPct(t.score)}</td>
                    <td className="r num" style={{ color: accColor(t.accuracy) }}>
                      {t.accuracy ? t.accuracy.toFixed(1) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>No game has reached an endgame.</Empty>
          )}
        </Card>

        <Card title="Errors by piece" hint="% of each piece’s moves that are errors">
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={pieces} layout="vertical" margin={{ top: 0, right: 16, left: 6, bottom: 0 }}>
              <CartesianGrid stroke={tok('--color-rule-2')} horizontal={false} />
              <XAxis type="number" {...axis} unit="%" />
              <YAxis type="category" dataKey="label" {...axis} width={64} />
              <Tooltip
                cursor={{ fill: tok('--color-paper-2') }}
                content={({ active, payload, label }) => (
                  <ChartTip
                    active={active}
                    label={label}
                    rows={[
                      { name: 'Errors', value: `${payload?.[0]?.payload.errors} of ${payload?.[0]?.payload.moves}` },
                      { name: 'Rate', value: fmtPct(payload?.[0]?.payload.rate ?? 0, 1) },
                    ]}
                  />
                )}
              />
              <Bar dataKey="rate" fill={tok('--loss')} fillOpacity={0.85} radius={[0, 0, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>

      <div className="grid g2">
        <Card title="Wasted advantages" hint="you reached +3 and did not win">
          {blown.length ? (
            <GameList
              items={blown.map((a) => ({
                a,
                extra: `peak +${(a.analysis!.maxUserCp / 100).toFixed(1)}`,
                ply: maxPly(a.analysis!.evals.map((e) => e.cp * (a.game.userColor === 'white' ? 1 : -1))),
              }))}
            />
          ) : (
            <Empty>None. You convert your advantages well.</Empty>
          )}
        </Card>
        <Card title="Missed mates" hint="mate in 5 or fewer that slipped">
          {missedMates.length ? (
            <GameList items={missedMates.map(({ a, m }) => ({ a, extra: `move ${Math.floor(m.ply / 2) + 1}`, ply: m.ply }))} />
          ) : (
            <Empty>No mates slipped away.</Empty>
          )}
        </Card>
      </div>
    </>
  )
}

function maxPly(xs: number[]) {
  let best = 0
  xs.forEach((x, i) => {
    if (x > xs[best]) best = i
  })
  return best
}

function Mini({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="mini-well">
      <div className="faint" style={{ fontSize: 11 }}>
        {label}
      </div>
      <div className="num" style={{ fontWeight: 650, color, fontSize: 15 }}>
        {value}
      </div>
    </div>
  )
}

function GameList({ items }: { items: { a: import('../lib/types').AnalyzedGame; extra: string; ply: number }[] }) {
  return (
    <div style={{ maxHeight: 320, overflow: 'auto' }}>
      <table className="table">
        <tbody>
          {items.slice(0, 50).map(({ a, extra, ply }, i) => (
            <tr key={a.game.id + i} className="clickable" onClick={() => go(`#/game/${a.game.id}?ply=${ply}`)}>
              <td style={{ width: 34 }}>
                <Res r={a.game.result} />
              </td>
              <td>
                vs <b style={{ fontWeight: 550 }}>{opponent(a.game).name}</b>
                <div className="faint" style={{ fontSize: 12 }}>
                  {a.game.opening.family}
                </div>
              </td>
              <td className="muted num">{extra}</td>
              <td className="r faint num">{fmtDate(a.game.playedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
