import { ExternalLink, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Empty, Res, Seg } from '../components/ui'
import { opponent, SPEED_LABEL, userMoves } from '../lib/stats'
import { useAnalyzed } from '../lib/store'
import type { AnalyzedGame, Color, Result, Speed } from '../lib/types'
import '../styles/games.css'
import { accColor, fmtDate, go } from '../components/helpers'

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
    <div className="gm">
      <div className="page-head">
        <div>
          <h1 className="page-title">Games</h1>
          <p className="page-sub">{rows.length} games. Open one to review it on the analysis board.</p>
        </div>
      </div>

      <div className="gm-filters">
        <label className="gm-search">
          <Search size={15} aria-hidden="true" />
          <input
            className="input"
            placeholder="Opponent, opening or ECO"
            aria-label="Search by opponent, opening or ECO"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <div className="gm-seg">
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
        </div>
        <div className="gm-seg">
          <Seg
            value={color}
            onChange={setColor}
            options={[
              { value: 'all', label: 'Both' },
              { value: 'white', label: 'White' },
              { value: 'black', label: 'Black' },
            ]}
          />
        </div>
        {speeds.length > 1 && (
          <div className="gm-seg">
            <Seg
              value={speed}
              onChange={setSpeed}
              options={[{ value: 'all' as const, label: 'All' }, ...speeds.map((s) => ({ value: s, label: SPEED_LABEL[s] }))]}
            />
          </div>
        )}
        <div className="gm-seg gm-seg-special">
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
      </div>

      {rows.length ? (
        <div className="gm-table-wrap">
          <table className="table gm-table">
            <thead>
              <tr>
                <th>Date</th>
                <th><span className="visually-hidden">Result</span></th>
                <th>Opponent</th>
                <th>Opening</th>
                <th>Speed</th>
                <th className="r gm-h-acc">Accuracy</th>
                <th className="gm-h-errs">Errors</th>
                <th className="r">Moves</th>
                <th><span className="visually-hidden">Open on the platform</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, limit).map((a) => (
                <GameRow key={a.game.id} a={a} />
              ))}
            </tbody>
          </table>
          {rows.length > limit && (
            <div className="gm-more">
              <button className="btn btn-sm" onClick={() => setLimit((l) => l + 100)}>
                Show more ({rows.length - limit})
              </button>
            </div>
          )}
        </div>
      ) : (
        <Empty>No games match these filters.</Empty>
      )}
    </div>
  )
}

function GameRow({ a }: { a: AnalyzedGame }) {
  const g = a.game
  const opp = opponent(g)
  const um = userMoves(a)
  const bl = um.filter((m) => m.cls === 'blunder').length
  const mi = um.filter((m) => m.cls === 'mistake' || m.cls === 'miss').length
  return (
    <tr className={`clickable gm-row ${g.result}`} onClick={() => go(`#/game/${g.id}`)}>
      <td className="gm-date num">{fmtDate(g.playedAt)}</td>
      <td className="gm-res">
        <Res r={g.result} />
        <span className={`piece-dot ${g.userColor}`} title={g.userColor === 'white' ? 'White' : 'Black'} />
      </td>
      <td className="gm-opp">
        <span className="gm-opp-name">{opp.name}</span> <span className="gm-opp-rating num">{opp.rating}</span>
      </td>
      <td className="gm-opening">
        <div title={g.opening.name}>
          <span className="gm-eco num">{g.opening.eco}</span>
          {g.opening.name}
        </div>
      </td>
      <td className="gm-speed">{SPEED_LABEL[g.speed]}</td>
      <td className="r num gm-acc">
        {a.analysis ? (
          <span style={{ color: accColor(a.analysis.userAccuracy) }}>{a.analysis.userAccuracy.toFixed(1)}</span>
        ) : (
          <span className="faint">…</span>
        )}
      </td>
      <td className="r gm-errs">
        {a.analysis && (
          <div className="gm-errs-in">
            {bl > 0 && <span className="gm-err blunder">{bl} ??</span>}
            {mi > 0 && <span className="gm-err mistake">{mi} ?</span>}
            {a.analysis.blownWin && <span className="gm-err miss">blown win</span>}
          </div>
        )}
      </td>
      <td className="r num gm-moves">
        {Math.ceil(g.sans.length / 2)}
        <span className="gm-unit"> moves</span>
      </td>
      <td className="r gm-ext">
        <a
          href={g.url}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => e.stopPropagation()}
          title="Open on the platform"
          aria-label="Open on the platform"
        >
          <ExternalLink size={14} />
        </a>
      </td>
    </tr>
  )
}
