import { ExternalLink, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { accColor, Card, Empty, fmtDate, go, Res, Seg } from '../components/ui'
import { opponent, SPEED_LABEL, userMoves } from '../lib/stats'
import { useAnalyzed } from '../lib/store'
import type { AnalyzedGame, Color, Result, Speed } from '../lib/types'

type ResFilter = 'all' | Result
type Special = 'none' | 'blown' | 'comeback' | 'blunders'

export function GamesPage({ filter }: { filter?: string }) {
  const ags = useAnalyzed()
  const [res, setRes] = useState<ResFilter>('all')
  const [color, setColor] = useState<'all' | Color>('all')
  const [speed, setSpeed] = useState<'all' | Speed>('all')
  const [special, setSpecial] = useState<Special>((filter as Special) ?? 'none')
  const [q, setQ] = useState('')
  const [limit, setLimit] = useState(60)

  const speeds = useMemo(() => [...new Set(ags.map((a) => a.game.speed))], [ags])

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return ags.filter((a) => {
      const g = a.game
      if (res !== 'all' && g.result !== res) return false
      if (color !== 'all' && g.userColor !== color) return false
      if (speed !== 'all' && g.speed !== speed) return false
      if (special === 'blown' && !a.analysis?.blownWin) return false
      if (special === 'comeback' && !a.analysis?.comeback) return false
      if (special === 'blunders' && !userMoves(a).some((m) => m.cls === 'blunder')) return false
      if (needle && !`${opponent(g).name} ${g.opening.name} ${g.opening.eco}`.toLowerCase().includes(needle)) return false
      return true
    })
  }, [ags, res, color, speed, special, q])

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Games</h1>
          <p className="page-sub">{rows.length} games. Open one to review it on the analysis board.</p>
        </div>
      </div>

      <Card>
        <div className="row" style={{ flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
          <div className="row" style={{ position: 'relative' }}>
            <Search size={15} style={{ position: 'absolute', left: 12, color: 'var(--faint)' }} />
            <input
              className="input"
              style={{ paddingLeft: 34, width: 240, height: 36 }}
              placeholder="Opponent, opening or ECO"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <Seg
            value={res}
            onChange={setRes}
            options={[
              { value: 'all', label: 'All' },
              { value: 'win', label: 'Wins' },
              { value: 'draw', label: 'Draws' },
              { value: 'loss', label: 'Losses' },
            ]}
          />
          <Seg
            value={color}
            onChange={setColor}
            options={[
              { value: 'all', label: 'Both' },
              { value: 'white', label: 'White' },
              { value: 'black', label: 'Black' },
            ]}
          />
          {speeds.length > 1 && (
            <Seg
              value={speed}
              onChange={setSpeed}
              options={[{ value: 'all' as const, label: 'All' }, ...speeds.map((s) => ({ value: s, label: SPEED_LABEL[s] }))]}
            />
          )}
          <Seg
            value={special}
            onChange={setSpecial}
            options={[
              { value: 'none', label: 'No filter' },
              { value: 'blown', label: 'Blown wins' },
              { value: 'comeback', label: 'Comebacks' },
              { value: 'blunders', label: 'With blunders' },
            ]}
          />
        </div>

        {rows.length ? (
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th></th>
                  <th>Opponent</th>
                  <th>Opening</th>
                  <th>Speed</th>
                  <th className="r">Accuracy</th>
                  <th className="r">Errors</th>
                  <th className="r">Moves</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, limit).map((a) => (
                  <GameRow key={a.game.id} a={a} />
                ))}
              </tbody>
            </table>
            {rows.length > limit && (
              <div style={{ textAlign: 'center', marginTop: 14 }}>
                <button className="btn btn-sm" onClick={() => setLimit((l) => l + 100)}>
                  Show more ({rows.length - limit})
                </button>
              </div>
            )}
          </div>
        ) : (
          <Empty>No games match these filters.</Empty>
        )}
      </Card>
    </>
  )
}

function GameRow({ a }: { a: AnalyzedGame }) {
  const g = a.game
  const opp = opponent(g)
  const um = userMoves(a)
  const bl = um.filter((m) => m.cls === 'blunder').length
  const mi = um.filter((m) => m.cls === 'mistake' || m.cls === 'miss').length
  return (
    <tr className="clickable" onClick={() => go(`#/game/${g.id}`)}>
      <td className="muted num" style={{ whiteSpace: 'nowrap' }}>
        {fmtDate(g.playedAt)}
      </td>
      <td>
        <div className="row" style={{ gap: 8 }}>
          <Res r={g.result} />
          <span className={`piece-dot ${g.userColor}`} />
        </div>
      </td>
      <td>
        <span style={{ fontWeight: 550 }}>{opp.name}</span> <span className="faint num">{opp.rating}</span>
      </td>
      <td style={{ maxWidth: 280 }}>
        <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={g.opening.name}>
          <span className="faint num" style={{ marginRight: 6 }}>
            {g.opening.eco}
          </span>
          {g.opening.name}
        </div>
      </td>
      <td className="muted">{SPEED_LABEL[g.speed]}</td>
      <td className="r num">
        {a.analysis ? (
          <span style={{ color: accColor(a.analysis.userAccuracy), fontWeight: 600 }}>
            {a.analysis.userAccuracy.toFixed(1)}
          </span>
        ) : (
          <span className="faint">…</span>
        )}
      </td>
      <td className="r">
        {a.analysis && (
          <div className="row" style={{ justifyContent: 'flex-end', gap: 6 }}>
            {bl > 0 && <span className="chip" style={{ color: 'var(--c-blunder)' }}>{bl} ??</span>}
            {mi > 0 && <span className="chip" style={{ color: 'var(--c-mistake)' }}>{mi} ?</span>}
            {a.analysis.blownWin && <span className="chip" style={{ color: 'var(--c-miss)' }}>blown win</span>}
          </div>
        )}
      </td>
      <td className="r num muted">{Math.ceil(g.sans.length / 2)}</td>
      <td className="r">
        <a
          href={g.url}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="faint"
          title="Open on the platform"
        >
          <ExternalLink size={14} />
        </a>
      </td>
    </tr>
  )
}
