import { Chess } from 'chess.js'
import { useMemo, type ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { MiniBoard } from '../components/Board'
import { ChartTip, Empty, Res, WDLBar } from '../components/ui'
import { clockBuckets, endgameProfile, opponent, phaseTable, pieceErrors, thinkTimeBuckets, userMoves } from '../lib/stats'
import { useAnalyzed } from '../lib/store'
import type { AnalyzedGame } from '../lib/types'
import '../styles/data.css'
import '../styles/phases.css'
import { accColor, fmtDate, fmtPct, go, tok } from '../components/helpers'

const axis = { tickLine: false, axisLine: false } as const
const scoreVar = (s: number) => (!Number.isFinite(s) ? undefined : s >= 55 ? 'var(--win)' : s <= 45 ? 'var(--loss)' : 'var(--draw)')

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

  // one scale for every phase, so the bars compare across columns
  const errMax = Math.max(1, ...phases.flatMap((p) => [p.blundersPer100, p.mistakesPer100, p.inaccPer100]))
  const pieceMax = Math.max(1, ...pieces.map((p) => p.rate))

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Phases and clock</h1>
          <p className="page-sub">Where and when you drop points, across {analyzed.length} analysed games</p>
        </div>
      </div>

      <section className="dz-sec ph-phases" aria-label="Accuracy by phase">
        {phases.map((p) => (
          <div className="ph-phase" key={p.phase}>
            <h2 className="ph-phase-h">{p.label}</h2>
            <div className="dz-fig">
              <span className="dz-fig-v ph-acc" style={{ color: p.moves ? accColor(p.accuracy) : undefined }}>
                {p.moves ? p.accuracy.toFixed(1) : '—'}
                <small>% accuracy</small>
              </span>
            </div>
            <div className="dz-track ph-acc-track" aria-hidden="true">
              <div
                className="dz-fill"
                style={{ width: `${p.moves ? p.accuracy : 0}%`, background: p.moves ? accColor(p.accuracy) : undefined }}
              />
            </div>
            <div className="ph-errs">
              <ErrBar label="Blunders/100" value={p.blundersPer100} max={errMax} color="var(--c-blunder)" />
              <ErrBar label="Mistakes/100" value={p.mistakesPer100} max={errMax} color="var(--c-mistake)" />
              <ErrBar label="Imprec./100" value={p.inaccPer100} max={errMax} color="var(--c-inaccuracy)" />
            </div>
            <div className="dz-fig-s">{p.moves} of your moves</div>
          </div>
        ))}
      </section>

      <div className="dz-grid">
        <section className="dz-sec">
          <SecHead title="Errors by time left" cap="% of moves that are a mistake or blunder" />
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
        </section>

        <section className="dz-sec">
          <SecHead title="Errors by thinking time" cap="are you moving too fast?" />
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
                <Bar dataKey="errorRate" fill={tok('--c-mistake')} radius={[0, 0, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <Empty>No clock data.</Empty>
          )}
        </section>
      </div>

      <section className="dz-sec ph-eg">
        <div className="dz-fig ph-eg-lead">
          <span className="dz-fig-v">{fmtPct(eg.reachedPct)}</span>
          <span className="dz-fig-l">Reach the endgame</span>
          <span className="dz-fig-s">{eg.reached} games</span>
        </div>
        <div className="ph-eg-bars">
          <PctRow label="Won endgames converted" value={eg.conversion} sub={`${eg.winningCount} endgames at +2 or better`} />
          <PctRow label="Level endgames" value={eg.equalScore} sub={`score in ${eg.equalCount} endgames`} />
          <PctRow label="Lost endgames saved" value={eg.holdRate} sub={`${eg.losingCount} endgames at −2 or worse`} />
        </div>
      </section>

      <div className="dz-grid">
        <section className="dz-sec">
          <SecHead title="Endgame types" />
          {eg.byType.length ? (
            <table className="table dz-table ph-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th className="r">Games</th>
                  <th className="dz-hide-m" style={{ width: 120 }}>
                    Result
                  </th>
                  <th className="r">Score</th>
                  <th className="r">Accuracy</th>
                </tr>
              </thead>
              <tbody>
                {eg.byType.map((t) => (
                  <tr key={t.type}>
                    <td className="dz-name ph-type">{t.type}</td>
                    <td className="r num muted">{t.games}</td>
                    <td>
                      <WDLBar w={t} height={10} />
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
        </section>

        <section className="dz-sec">
          <SecHead title="Errors by piece" cap="% of each piece’s moves that are errors" />
          <div className="ph-pieces">
            {pieces.map((p) => (
              <div className="ph-piece" key={p.piece} title={`${p.errors} of ${p.moves}`}>
                <span className="ph-piece-l">{p.label}</span>
                <div className="dz-track" aria-hidden="true">
                  <div className="dz-fill" style={{ width: `${(p.rate / pieceMax) * 100}%`, background: 'var(--loss)' }} />
                </div>
                <span className="num ph-piece-v">{fmtPct(p.rate, 1)}</span>
                <span className="num ph-piece-n">
                  {p.errors} of {p.moves}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="dz-grid">
        <section className="dz-sec">
          <SecHead title="Wasted advantages" cap="you reached +3 and did not win" />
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
        </section>
        <section className="dz-sec">
          <SecHead title="Missed mates" cap="mate in 5 or fewer that slipped" />
          {missedMates.length ? (
            <GameList
              items={missedMates.map(({ a, m }) => ({
                a,
                extra: `move ${Math.floor(m.ply / 2) + 1}`,
                ply: m.ply,
                best: m.best,
              }))}
            />
          ) : (
            <Empty>No mates slipped away.</Empty>
          )}
        </section>
      </div>
    </>
  )
}

function SecHead({ title, cap }: { title: ReactNode; cap?: ReactNode }) {
  return (
    <div className="dz-head">
      <div>
        <h2 className="dz-h">{title}</h2>
        {cap && <p className="dz-cap">{cap}</p>}
      </div>
    </div>
  )
}

/** The position after `ply` half-moves, replayed from the game's moves (used when no analysed move starts there). */
function fenAt(sans: string[], ply: number): string | undefined {
  try {
    const c = new Chess()
    for (const san of sans.slice(0, ply)) c.move(san)
    return c.fen()
  } catch {
    return undefined
  }
}

function maxPly(xs: number[]) {
  let best = 0
  xs.forEach((x, i) => {
    if (x > xs[best]) best = i
  })
  return best
}

function ErrBar({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  return (
    <div className="ph-err">
      <span className="ph-err-l">{label}</span>
      <div className="dz-track ph-err-track" aria-hidden="true">
        <div className="dz-fill" style={{ width: `${(value / max) * 100}%`, background: color }} />
      </div>
      <span className="num ph-err-v" style={{ color }}>
        {value.toFixed(1)}
      </span>
    </div>
  )
}

function PctRow({ label, value, sub }: { label: string; value: number; sub: string }) {
  const ok = Number.isFinite(value)
  return (
    <div className="ph-pct">
      <div className="ph-pct-top">
        <span className="dz-fig-l">{label}</span>
        <span className="num ph-pct-v" style={{ color: scoreVar(value) }}>
          {fmtPct(value)}
        </span>
      </div>
      <div className="dz-track" aria-hidden="true">
        <div className="dz-fill" style={{ width: `${ok ? value : 0}%`, background: scoreVar(value) }} />
      </div>
      <span className="dz-fig-s">{sub}</span>
    </div>
  )
}

function GameList({ items }: { items: { a: AnalyzedGame; extra: string; ply: number; best?: string }[] }) {
  return (
    <ul className="ph-games">
      {items.slice(0, 50).map(({ a, extra, ply, best }, i) => {
        const fen = a.analysis?.moves.find((m) => m.ply === ply)?.fenBefore ?? fenAt(a.game.sans, ply)
        const hl = best && best.length >= 4 ? { [best.slice(0, 2)]: '--c-best', [best.slice(2, 4)]: '--c-best' } : undefined
        return (
          <li key={a.game.id + i}>
            <button type="button" className="ph-game" onClick={() => go(`#/game/${a.game.id}?ply=${ply}`)}>
              <span className="ph-game-board">
                {fen && (
                  <MiniBoard
                    fen={fen}
                    orientation={a.game.userColor}
                    highlights={hl}
                    label={`Position at ${extra} against ${opponent(a.game).name}`}
                  />
                )}
              </span>
              <span className="ph-game-main">
                <span className="ph-game-who">
                  <Res r={a.game.result} />
                  <span>
                    vs <b>{opponent(a.game).name}</b>
                  </span>
                </span>
                <span className="faint ph-game-op">{a.game.opening.family}</span>
              </span>
              <span className="ph-game-meta">
                <span className="muted num">{extra}</span>
                <span className="faint num">{fmtDate(a.game.playedAt)}</span>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
