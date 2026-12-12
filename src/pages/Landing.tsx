import { Pause, Play, Search, ShieldCheck } from 'lucide-react'
import { useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { Board, MiniBoard } from '../components/Board'
import { ClsBadge, Seg } from '../components/ui'
import type { MoveClass } from '../lib/types'
import { loadPlayer, savedProfile, useStore } from '../lib/store'
import type { Platform } from '../lib/types'
import { CLASS_META, CLASS_ORDER } from '../components/helpers'

/** A real three-move story: 1.e4 e5 2.Qh5 Nc6 3.Bc4 Nf6?? 4.Qxf7#. */
const DEMO: { fen: string; from: string; to: string; cls: MoveClass; text: string }[] = [
  { fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', from: 'f1', to: 'c4', cls: 'book', text: '3. Bc4 is book' },
  { fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', from: 'g8', to: 'f6', cls: 'blunder', text: '3... Nf6 is a blunder' },
  { fen: 'r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4', from: 'h5', to: 'f7', cls: 'best', text: '4. Qxf7# is best' },
]

/** The game score under the demo board; `demo` points at the DEMO step a move opens. */
const SCORE: { n: number; moves: { san: string; demo?: number }[] }[] = [
  { n: 1, moves: [{ san: 'e4' }, { san: 'e5' }] },
  { n: 2, moves: [{ san: 'Qh5' }, { san: 'Nc6' }] },
  { n: 3, moves: [{ san: 'Bc4', demo: 0 }, { san: 'Nf6??', demo: 1 }] },
  { n: 4, moves: [{ san: 'Qxf7#', demo: 2 }] },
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
          <span className="brand-word">
            Chess<span className="brand-lens">Lens</span>
          </span>
        </span>
      </header>

      <div className="landing-main">
        <div className="landing-copy">
          <h1 className="landing-title">Find out why you lose your games.</h1>
          <p className="lp-lede">
            Stockfish reviews your Lichess or Chess.com games and turns mistakes into exercises.
          </p>

          <form className="lp-form" onSubmit={submit}>
            <div className="lp-source">
              <Seg
                value={platform}
                onChange={setPlatform}
                options={[
                  { value: 'lichess', label: 'Lichess' },
                  { value: 'chesscom', label: 'Chess.com' },
                ]}
              />
            </div>
            <div className="lp-field">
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
            <div className="lp-opts">
              <div className="lp-opt">
                <span className="lp-opt-label" id="max-label">
                  Games
                </span>
                <Seg
                  value={max}
                  onChange={setMax}
                  options={['50', '100', '200', '500'].map((v) => ({ value: v, label: v }))}
                />
              </div>
              <div className="lp-opt">
                <span className="lp-opt-label">Depth</span>
                <Seg
                  value={depth}
                  onChange={setDepth}
                  options={[
                    { value: '8', label: 'Fast' },
                    { value: '10', label: 'Normal' },
                    { value: '13', label: 'Deep' },
                  ]}
                />
              </div>
            </div>
            <p className="lp-private">
              <ShieldCheck size={14} aria-hidden="true" /> Everything runs on your computer
            </p>
            {s.status === 'error' && (
              <div className="error-box" role="alert">
                {s.error}
              </div>
            )}
          </form>
          <a className="lp-alt" href="#/board">
            Or review a single game from a link or PGN on the analysis board
          </a>
        </div>

        <div className="landing-board">
          <DemoBoard />
        </div>
      </div>

      <section className="lp-index" aria-label="What ChessLens shows you">
        <div className="lp-lead">
          <h2 className="lp-lead-title">Analysis board</h2>
          <p>Every move rated from brilliant to blunder, with a live engine.</p>
          <div className="lp-scale" role="list" aria-label="The ten move classes, brilliant to blunder">
            {CLASS_ORDER.map((c) => (
              <span role="listitem" key={c} className="lp-scale-step">
                <ClsBadge cls={c} size={30} />
                <span className="lp-scale-name">{CLASS_META[c].label}</span>
              </span>
            ))}
          </div>
        </div>

        <dl className="lp-rows">
          <Feature
            title="Exercises from your mistakes"
            specimen={
              <figure className="lp-spec-board">
                <MiniBoard
                  fen={DEMO[0].fen}
                  highlights={{ g8: '--c-blunder' }}
                  size={120}
                  label="Black to play after 3. Bc4"
                />
                <figcaption>Black to play</figcaption>
              </figure>
            }
          >
            The exact positions you got wrong, with spaced review.
          </Feature>
          <Feature title="Opening tree" specimen={<span className="lp-spec-line">1. e4 e5 2. Qh5 Nc6</span>}>
            Which lines win you points and which lose them.
          </Feature>
          <Feature title="Clock and phases">How you play in time trouble and in each phase.</Feature>
          <Feature title="Habits">Tilt, fatigue and your best hours to play.</Feature>
          <Feature title="Ranked weaknesses">A clear plan for what costs you the most rating.</Feature>
        </dl>
      </section>
    </div>
  )
}

function Feature({ title, children, specimen }: { title: string; children: ReactNode; specimen?: ReactNode }) {
  return (
    <div className={`lp-row ${specimen ? 'has-spec' : ''}`}>
      <dt>{title}</dt>
      <dd>{children}</dd>
      {specimen && <dd className="lp-spec">{specimen}</dd>}
    </div>
  )
}

function DemoBoard() {
  const [i, setI] = useState(0)
  const [hovered, setHovered] = useState(false)
  const [stopped, setStopped] = useState(false)
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const playing = !stopped && !reduced
  useEffect(() => {
    if (!playing || hovered) return
    const t = setTimeout(() => setI((n) => (n + 1) % DEMO.length), 2600)
    return () => clearTimeout(t)
  }, [i, hovered, playing])
  const f = DEMO[i]
  return (
    <div
      className="lp-demo"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
    >
      <Board
        id="hero"
        fen={f.fen}
        badge={{ square: f.to, cls: f.cls }}
        lastMove={f.from + f.to}
      />
      <div className="lp-story">
        <div className="lp-caption" aria-live="polite">
          <ClsBadge cls={f.cls} size={28} />
          <span>{f.text}</span>
        </div>
        <ol className="lp-score">
          {SCORE.map((row) => (
            <li key={row.n}>
              <span className="lp-score-n">{row.n}.</span>
              {row.moves.map((m) =>
                m.demo === undefined ? (
                  <span key={m.san} className="lp-score-move">
                    {m.san}
                  </span>
                ) : (
                  <button
                    type="button"
                    key={m.san}
                    className={`lp-score-move is-step ${m.demo === i ? 'on' : ''}`}
                    style={{ '--tone': `var(--c-${DEMO[m.demo].cls})` } as CSSProperties}
                    onClick={() => setI(m.demo!)}
                    aria-label={DEMO[m.demo].text}
                    aria-pressed={m.demo === i}
                  >
                    {m.san}
                  </button>
                ),
              )}
            </li>
          ))}
        </ol>
        {!reduced && (
          <button
            type="button"
            className="lp-play"
            onClick={() => setStopped((v) => !v)}
            aria-label={stopped ? 'Play the demo' : 'Pause the demo'}
          >
            {stopped ? <Play size={14} /> : <Pause size={14} />}
          </button>
        )}
      </div>
    </div>
  )
}
