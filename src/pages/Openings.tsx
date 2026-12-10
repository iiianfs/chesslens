import { Chess } from 'chess.js'
import { BookOpen, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Dumbbell, Lightbulb, RotateCcw, TriangleAlert } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Board, type BoardArrow } from '../components/Board'
import { Empty, Res, Seg, WDLBar } from '../components/ui'
import { accColor, fmtDate, fmtPct } from '../components/helpers'
import { commonLine, followDepth, GUIDES, guideFor, userDeviation, type OpeningGuide } from '../lib/openingGuide'
import { openingTable, opponent, wdl, type OpeningRow } from '../lib/stats'
import { useAnalyzed } from '../lib/store'
import type { Color, Game } from '../lib/types'

type Pick = { kind: 'mine'; name: string } | { kind: 'guide'; id: string }
type Sort = 'games' | 'best' | 'worst'

const scoreTone = (s: number) => (s >= 55 ? 'var(--win)' : s <= 45 ? 'var(--loss)' : 'var(--color-ink)')
const moveLabel = (i: number) => (i % 2 === 0 ? `${i / 2 + 1}.` : `${Math.floor(i / 2) + 1}...`)

export function OpeningsPage() {
  const ags = useAnalyzed()
  const [color, setColor] = useState<Color>('white')
  const [sort, setSort] = useState<Sort>('games')
  const rows = useMemo(() => {
    const r = openingTable(ags, 'family').filter((o) => o.color === color)
    if (sort === 'best') return r.sort((a, b) => b.score - a.score || b.games - a.games)
    if (sort === 'worst') return r.sort((a, b) => a.score - b.score || b.games - a.games)
    return r.sort((a, b) => b.games - a.games)
  }, [ags, color, sort])
  const total = wdl(ags.map((a) => a.game).filter((g) => g.userColor === color))

  // the opening to study first: the worst score among those played at least 3 times
  const studyFirst = useMemo(
    () => [...rows].filter((r) => r.games >= 3).sort((a, b) => a.score - b.score)[0]?.name,
    [rows],
  )
  const [pick, setPick] = useState<Pick | null>(null)
  const changeColor = (c: Color) => {
    setColor(c)
    setPick(null)
  }
  const current: Pick | null = pick ?? (rows[0] ? { kind: 'mine', name: rows[0].name } : null)

  const mineGuides = new Set(rows.map((r) => guideFor(r.name)?.id).filter(Boolean))
  const more = GUIDES.filter((g) => (g.side === color || g.side === 'both') && !mineGuides.has(g.id))

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Openings</h1>
          <p className="page-sub">
            Learn the openings you play: the main line, the ideas, where you leave the book, and how you score. As {color}:{' '}
            {total.games} games, {fmtPct(total.score)} score.
          </p>
        </div>
        <Seg
          value={color}
          onChange={changeColor}
          options={[
            { value: 'white', label: 'As white' },
            { value: 'black', label: 'As black' },
          ]}
        />
      </div>

      <div className="openings">
        <aside className="op-list" aria-label="Your openings">
          <div className="op-list-head">
            <h2 className="panel-title">Your openings</h2>
            <Seg
              value={sort}
              onChange={setSort}
              options={[
                { value: 'games', label: 'Most played' },
                { value: 'best', label: 'Best' },
                { value: 'worst', label: 'Worst' },
              ]}
            />
          </div>
          {rows.length ? (
            rows.map((r) => (
              <OpeningItem
                key={r.name}
                row={r}
                guide={guideFor(r.name)}
                study={r.name === studyFirst}
                on={current?.kind === 'mine' && current.name === r.name}
                onPick={() => setPick({ kind: 'mine', name: r.name })}
              />
            ))
          ) : (
            <Empty>No games with this colour yet.</Empty>
          )}
          {more.length > 0 && (
            <>
              <h2 className="panel-title op-more-title">More openings to learn</h2>
              <div className="op-more">
                {more.map((g) => (
                  <button
                    type="button"
                    key={g.id}
                    className={`op-chip ${current?.kind === 'guide' && current.id === g.id ? 'on' : ''}`}
                    onClick={() => setPick({ kind: 'guide', id: g.id })}
                  >
                    {g.name}
                  </button>
                ))}
              </div>
            </>
          )}
        </aside>

        {current ? (
          <OpeningGuideView
            key={`${color}:${current.kind}:${current.kind === 'mine' ? current.name : current.id}`}
            pick={current}
            row={current.kind === 'mine' ? rows.find((r) => r.name === current.name) : undefined}
            color={color}
            avg={total.score}
          />
        ) : (
          <div className="panel">
            <Empty>Pick an opening to study.</Empty>
          </div>
        )}
      </div>
    </>
  )
}

function OpeningItem({
  row,
  guide,
  study,
  on,
  onPick,
}: {
  row: OpeningRow
  guide?: OpeningGuide
  study: boolean
  on: boolean
  onPick: () => void
}) {
  return (
    <button type="button" className={`op-item ${on ? 'on' : ''}`} onClick={onPick} aria-pressed={on}>
      <span className="op-item-main">
        <span className="op-name">{row.name}</span>
        <span className="op-tags">
          <span className="faint">{row.games} games</span>
          {guide && <span className="chip">Guide</span>}
          {study && <span className="chip study">Study first</span>}
        </span>
        <WDLBar w={row} height={6} />
      </span>
      <span className="op-score measure" style={{ color: scoreTone(row.score) }}>
        {fmtPct(row.score)}
      </span>
    </button>
  )
}

function OpeningGuideView({ pick, row, color, avg }: { pick: Pick; row?: OpeningRow; color: Color; avg: number }) {
  const ags = useAnalyzed()
  const name = pick.kind === 'mine' ? pick.name : (GUIDES.find((g) => g.id === pick.id)?.name ?? '')
  const guide = pick.kind === 'guide' ? GUIDES.find((g) => g.id === pick.id) : guideFor(name)
  const colorGames = useMemo(() => ags.map((a) => a.game).filter((g) => g.userColor === color), [ags, color])
  const games = useMemo(
    () => (pick.kind === 'mine' ? colorGames.filter((g) => g.opening.family === pick.name) : []),
    [colorGames, pick],
  )
  const line = useMemo(() => guide?.line ?? commonLine(games), [guide, games])
  const fromGames = !guide

  const [ply, setPly] = useState(0)
  const [drill, setDrill] = useState(false)

  const fens = useMemo(() => {
    const c = new Chess()
    const out = [c.fen()]
    for (const san of line) {
      try {
        c.move(san)
        out.push(c.fen())
      } catch {
        break
      }
    }
    return out
  }, [line])
  const ucis = useMemo(() => {
    const c = new Chess()
    return line.map((san) => {
      try {
        const m = c.move(san)
        return m.from + m.to
      } catch {
        return ''
      }
    })
  }, [line])

  useEffect(() => {
    if (drill) return
    const on = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'ArrowRight') setPly((p) => Math.min(fens.length - 1, p + 1))
      else if (e.key === 'ArrowLeft') setPly((p) => Math.max(0, p - 1))
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [drill, fens.length])

  const deviation = useMemo(() => (games.length ? userDeviation(games, line, color) : undefined), [games, line, color])
  const depth = useMemo(() => followDepth(games, line), [games, line])
  const analysed = ags.filter((a) => a.analysis && games.includes(a.game))
  const here = useMemo(() => nextMoves(colorGames, line.slice(0, ply)), [colorGames, line, ply])

  const arrows: BoardArrow[] = []
  if (ply < line.length && ucis[ply]) arrows.push({ from: ucis[ply].slice(0, 2), to: ucis[ply].slice(2, 4), color: '--arrow-pale-blue' })

  const sideNote = fromGames
    ? 'No written guide for this one yet: the line below is the one you play most.'
    : guide?.side === color || guide?.side === 'both'
      ? `An opening for ${color === 'white' ? 'White' : 'Black'} you can make your own.`
      : `Here you face it as ${color}: know the main line so it holds no surprises.`

  return (
    <section className="op-guide" aria-label={`${name} guide`}>
      <header className="op-guide-head panel">
        <div>
          <h2 className="op-title">{guide?.name ?? name}</h2>
          <p className="muted op-sub">
            {guide && pick.kind === 'mine' && guide.name !== name ? `From your games: ${name}. ` : ''}
            {sideNote}
          </p>
        </div>
        {row ? (
          <div className="op-figures">
            <div>
              <span className="op-big measure" style={{ color: scoreTone(row.score) }}>
                {fmtPct(row.score)}
              </span>
              <span className="op-fig-label">
                Your score
                {row.games >= 3 && Math.abs(row.score - avg) >= 5 && (
                  <span className={row.score > avg ? 'delta-up' : 'delta-down'}>
                    {' '}
                    {row.score > avg ? '+' : ''}
                    {Math.round(row.score - avg)} vs average
                  </span>
                )}
              </span>
            </div>
            <div>
              <span className="op-big measure">{row.games}</span>
              <span className="op-fig-label">
                {row.wins} W, {row.draws} D, {row.losses} L
              </span>
            </div>
            {analysed.length > 0 && (
              <div>
                <span className="op-big measure" style={{ color: accColor(row.accuracy) }}>
                  {row.accuracy.toFixed(0)}
                </span>
                <span className="op-fig-label">Accuracy</span>
              </div>
            )}
          </div>
        ) : (
          <span className="chip">Not in your games yet</span>
        )}
      </header>

      {drill ? (
        <LineDrill line={line} ucis={ucis} color={color} onExit={() => setDrill(false)} />
      ) : (
        <div className="op-study">
          <div className="op-board">
            <Board fen={fens[ply]} orientation={color} arrows={arrows} lastMove={ply > 0 ? ucis[ply - 1] : undefined} id="opening" />
            <div className="board-controls">
              <button type="button" className="btn btn-icon" onClick={() => setPly(0)} aria-label="Start" title="Start">
                <ChevronFirst size={18} />
              </button>
              <button
                type="button"
                className="btn btn-icon"
                onClick={() => setPly((p) => Math.max(0, p - 1))}
                aria-label="Previous"
                title="Previous (left arrow)"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                className="btn btn-icon"
                onClick={() => setPly((p) => Math.min(fens.length - 1, p + 1))}
                aria-label="Next"
                title="Next (right arrow)"
              >
                <ChevronRight size={18} />
              </button>
              <button type="button" className="btn btn-icon" onClick={() => setPly(fens.length - 1)} aria-label="End" title="End">
                <ChevronLast size={18} />
              </button>
              <span className="spacer" />
              {line.length >= 4 && (
                <button type="button" className="btn btn-primary" onClick={() => setDrill(true)}>
                  <Dumbbell size={15} /> Practise the line
                </button>
              )}
            </div>
          </div>

          <div className="op-side">
            <div className="panel">
              <h3 className="panel-title">{fromGames ? 'Your usual line' : 'Main line'}</h3>
              {line.length ? (
                <ol className="line-moves">
                  {line.map((san, i) => (
                    <li key={i}>
                      <button
                        type="button"
                        className={`line-mv ${ply === i + 1 ? 'on' : ''} ${(i % 2 === 0) === (color === 'white') ? 'mine' : ''}`}
                        onClick={() => setPly(i + 1)}
                      >
                        {i % 2 === 0 && <span className="faint measure">{i / 2 + 1}.</span>}
                        {san}
                      </button>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="muted">Not enough games to show a line yet.</p>
              )}
              {games.length > 0 && guide && (
                <p className="muted op-note">You follow it for {depth.toFixed(1)} moves on average.</p>
              )}
            </div>

            {deviation && (
              <div className="panel op-callout">
                <h3 className="panel-title">
                  <TriangleAlert size={15} /> Where you leave the book
                </h3>
                <p>
                  On move {Math.floor(deviation.ply / 2) + 1} you usually play <b className="ink">{deviation.played}</b> (
                  {deviation.count} of {deviation.reached} games). The main line is <b className="best">{deviation.expected}</b>.
                </p>
                <button type="button" className="btn btn-sm" onClick={() => setPly(deviation.ply)}>
                  Show the position
                </button>
              </div>
            )}

            {guide && (
              <div className="panel">
                <h3 className="panel-title">
                  <Lightbulb size={15} /> Key ideas
                </h3>
                <ul className="ideas">
                  {guide.ideas.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
                {guide.watch && (
                  <p className="watch">
                    <TriangleAlert size={14} /> <span>{guide.watch}</span>
                  </p>
                )}
              </div>
            )}

            <div className="panel flush">
              <h3 className="panel-title">Your games from this position</h3>
              {here.length ? (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Move</th>
                      <th className="r">Games</th>
                      <th>Result</th>
                      <th className="r">Win %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {here.map((m) => (
                      <tr key={m.san}>
                        <td>
                          <span className="faint measure">{moveLabel(ply)}</span> <b className="ink">{m.san}</b>
                          {m.san === line[ply] && <span className="chip book-chip">Book</span>}
                        </td>
                        <td className="r measure">{m.games}</td>
                        <td style={{ width: 110 }}>
                          <WDLBar w={m} height={6} />
                        </td>
                        <td className="r measure" style={{ color: scoreTone(m.score) }}>
                          {fmtPct(m.score)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="muted op-pad">None of your games as {color} reached this position.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {games.length > 0 && (
        <div className="panel flush">
          <h3 className="panel-title">Your recent games in this opening</h3>
          <table className="table">
            <tbody>
              {[...games]
                .sort((a, b) => b.playedAt - a.playedAt)
                .slice(0, 6)
                .map((g) => (
                  <tr key={g.id} className="clickable" onClick={() => (window.location.hash = `#/game/${g.id}`)}>
                    <td style={{ width: 34 }}>
                      <Res r={g.result} />
                    </td>
                    <td>
                      <a className="ink" href={`#/game/${g.id}`} onClick={(e) => e.stopPropagation()}>
                        vs {opponent(g).name}
                      </a>{' '}
                      <span className="faint measure">{opponent(g).rating}</span>
                    </td>
                    <td className="muted">{g.opening.name}</td>
                    <td className="r faint">{fmtDate(g.playedAt)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

/** Moves played next from the position reached by `prefix`, with the user's results. */
function nextMoves(games: Game[], prefix: string[]) {
  const map = new Map<string, Game[]>()
  for (const g of games) {
    if (g.sans.length <= prefix.length) continue
    if (prefix.some((s, i) => g.sans[i] !== s)) continue
    const next = g.sans[prefix.length]
    const arr = map.get(next)
    if (arr) arr.push(g)
    else map.set(next, [g])
  }
  return [...map.entries()]
    .map(([san, list]) => ({ san, ...wdl(list) }))
    .sort((a, b) => b.games - a.games)
    .slice(0, 6)
}

/** Play the line from memory: you make your side's moves and the board answers with the book reply. */
function LineDrill({ line, ucis, color, onExit }: { line: string[]; ucis: string[]; color: Color; onExit: () => void }) {
  const [ply, setPly] = useState(0)
  const [misses, setMisses] = useState(0)
  const [wrong, setWrong] = useState<string | null>(null)
  const [hint, setHint] = useState(false)
  const [round, setRound] = useState(0)
  const done = ply >= line.length
  const myTurn = !done && (ply % 2 === 0) === (color === 'white')

  const fen = useMemo(() => {
    const c = new Chess()
    for (const san of line.slice(0, ply)) c.move(san)
    return c.fen()
  }, [line, ply])

  // the book reply plays itself
  useEffect(() => {
    if (done || myTurn) return
    const t = setTimeout(() => setPly((p) => p + 1), 450)
    return () => clearTimeout(t)
  }, [done, myTurn, ply])

  const onMove = (from: string, to: string): boolean => {
    if (!myTurn) return false
    const c = new Chess(fen)
    let san: string
    try {
      san = c.move({ from, to, promotion: 'q' }).san
    } catch {
      return false
    }
    if (san === line[ply]) {
      setWrong(null)
      setHint(false)
      setPly(ply + 1)
      return true
    }
    setWrong(san)
    setMisses((m) => m + 1)
    return false
  }

  const restart = () => {
    setPly(0)
    setMisses(0)
    setWrong(null)
    setHint(false)
    setRound((r) => r + 1)
  }

  const arrows: BoardArrow[] =
    hint && myTurn && ucis[ply] ? [{ from: ucis[ply].slice(0, 2), to: ucis[ply].slice(2, 4), color: '--arrow-yellow' }] : []
  const mine = line.filter((_, i) => (i % 2 === 0) === (color === 'white')).length

  return (
    <div className="op-study">
      <div
        className={`op-board trainer-board ${done && misses === 0 ? 'solved' : ''} ${wrong ? 'missed' : ''}`}
        key={`${round}:${wrong ? misses : 0}`}
      >
        <Board fen={fen} orientation={color} onMove={onMove} arrows={arrows} lastMove={ply > 0 ? ucis[ply - 1] : undefined} id="drill" />
      </div>
      <div className="op-side">
        <div className="panel">
          <h3 className="panel-title">
            <BookOpen size={15} /> Practise the line
          </h3>
          <div className="drill-progress" aria-label="Progress">
            {line.map((san, i) => (
              <span key={i} className={`step ${i < ply ? ((i % 2 === 0) === (color === 'white') ? 'you' : 'engine') : ''}`}>
                {i < ply ? san : '…'}
              </span>
            ))}
          </div>
          <div className="status-line" role="status">
            {done ? (
              <span className="ok">
                Line complete{misses === 0 ? ', no mistakes.' : `, with ${misses} wrong ${misses === 1 ? 'try' : 'tries'}.`}
              </span>
            ) : wrong ? (
              <span className="bad">{wrong} is not the book move here. Try again.</span>
            ) : myTurn ? (
              <span className="muted">Your move. You play {mine} moves in this line.</span>
            ) : (
              <span className="muted">Book reply</span>
            )}
          </div>
          <div className="row actions">
            {!done && myTurn && (
              <button type="button" className="btn" onClick={() => setHint(true)} disabled={hint}>
                <Lightbulb size={15} /> Hint
              </button>
            )}
            <button type="button" className={`btn ${done ? 'btn-primary' : ''}`} onClick={restart}>
              <RotateCcw size={15} /> {done ? 'Again' : 'Restart'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={onExit}>
              Back to the guide
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
