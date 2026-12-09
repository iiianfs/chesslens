import { Crosshair, Search, ShieldCheck } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Board } from '../components/Board'
import { ClsBadge, Seg } from '../components/ui'
import type { MoveClass } from '../lib/types'
import { loadPlayer, savedProfile, useStore } from '../lib/store'
import type { Platform } from '../lib/types'

/** A real three-move story: 1.e4 e5 2.Qh5 Nc6 3.Bc4 Nf6?? 4.Qxf7#. */
const DEMO: { fen: string; from: string; to: string; cls: MoveClass; text: string }[] = [
  { fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', from: 'f1', to: 'c4', cls: 'book', text: '3. Bc4 is book' },
  { fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', from: 'g8', to: 'f6', cls: 'blunder', text: '3... Nf6 is a blunder' },
  { fen: 'r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4', from: 'h5', to: 'f7', cls: 'best', text: '4. Qxf7# is best' },
]

export function Landing() {
  const s = useStore()
  const saved = savedProfile()
  const [platform, setPlatform] = useState<Platform>(saved?.platform ?? 'lichess')
  const [username, setUsername] = useState(saved?.username ?? '')
  const [max, setMax] = useState(String(saved?.max ?? 100))
  const [depth, setDepth] = useState(String(saved?.depth ?? 10))
  const busy = s.status === 'fetching'

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!username.trim()) return
    window.location.hash = '#/overview'
    void loadPlayer(platform, username.trim(), Number(max), Number(depth))
  }

  return (
    <div className="landing">
      <header className="landing-bar">
        <span className="brand">
          <span className="brand-mark">
            <Crosshair size={16} />
          </span>
          ChessLens
        </span>
      </header>
      <div className="landing-main">
        <div className="landing-copy">
          <h1 className="landing-title">Find out why you lose your games.</h1>
          <p className="lead">
            Stockfish analyses your Lichess or Chess.com games in your browser and turns your mistakes into exercises.
          </p>

          <form className="search-card" onSubmit={submit}>
            <div className="row wrap">
              <Seg
                value={platform}
                onChange={setPlatform}
                options={[
                  { value: 'lichess', label: 'Lichess' },
                  { value: 'chesscom', label: 'Chess.com' },
                ]}
              />
              <span className="spacer" />
              <span className="faint field-label" id="max-label">
                Games
              </span>
              <Seg
                value={max}
                onChange={setMax}
                options={['50', '100', '200', '500'].map((v) => ({ value: v, label: v }))}
              />
            </div>
            <div className="search-row">
              <input
                className="input"
                name="username"
                aria-label={platform === 'lichess' ? 'Lichess username' : 'Chess.com username'}
                placeholder={platform === 'lichess' ? 'Lichess username' : 'Chess.com username'}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                autoFocus
                spellCheck={false}
              />
              <button type="submit" className="btn btn-primary" disabled={busy || !username.trim()}>
                <Search size={16} /> Analyse
              </button>
            </div>
            <div className="row wrap">
              <span className="faint field-label">Depth</span>
              <Seg
                value={depth}
                onChange={setDepth}
                options={[
                  { value: '8', label: 'Fast' },
                  { value: '10', label: 'Normal' },
                  { value: '13', label: 'Deep' },
                ]}
              />
              <span className="faint private">
                <ShieldCheck size={13} /> Everything runs on your computer
              </span>
            </div>
            {s.status === 'error' && (
              <div className="error-box" role="alert">
                {s.error}
              </div>
            )}
          </form>
          <a className="board-link" href="#/board">
            Or review a single game from a link or PGN on the analysis board
          </a>
        </div>

        <div className="landing-board">
          <DemoBoard />
        </div>
      </div>

      <dl className="feature-list">
        <Feature title="Analysis board">Every move rated from brilliant to blunder, with a live engine.</Feature>
        <Feature title="Exercises from your mistakes">The exact positions you got wrong, with spaced review.</Feature>
        <Feature title="Opening tree">Which lines win you points and which lose them.</Feature>
        <Feature title="Clock and phases">How you play in time trouble and in each phase.</Feature>
        <Feature title="Habits">Tilt, fatigue and your best hours to play.</Feature>
        <Feature title="Ranked weaknesses">A clear plan for what costs you the most rating.</Feature>
      </dl>
    </div>
  )
}

function Feature({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="feature">
      <dt>{title}</dt>
      <dd>{children}</dd>
    </div>
  )
}

function DemoBoard() {
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setTimeout(() => setI((n) => (n + 1) % DEMO.length), 2600)
    return () => clearTimeout(t)
  }, [i, paused])
  const f = DEMO[i]
  return (
    <div onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <Board
        id="hero"
        fen={f.fen}
        badge={{ square: f.to, cls: f.cls }}
        lastMove={f.from + f.to}
      />
      <div className="demo-caption" aria-live="polite">
        <ClsBadge cls={f.cls} />
        <span>{f.text}</span>
        <span className="demo-dots">
          {DEMO.map((d, n) => (
            <button
              type="button"
              key={d.text}
              className={n === i ? 'on' : ''}
              onClick={() => setI(n)}
              aria-label={d.text}
              aria-pressed={n === i}
            />
          ))}
        </span>
      </div>
    </div>
  )
}
