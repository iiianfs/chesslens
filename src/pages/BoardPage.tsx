import { Chess } from 'chess.js'
import { FileText, Link2, Search, UserRound } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { MiniBoard } from '../components/Board'
import { Empty, Res, Seg } from '../components/ui'
import { fetchGames } from '../lib/fetchers'
import { fetchLichessGame, findChessComGame, gameFromPgn, parseGameLink } from '../lib/importers'
import { opponent, SPEED_LABEL } from '../lib/stats'
import { useStore } from '../lib/store'
import type { Game, Platform } from '../lib/types'
import { ReviewBoard } from './GameReview'
import { fmtDate } from '../components/helpers'

type Source = 'link' | 'pgn' | 'player'
const LAST_KEY = 'chesslens:board'

/** Restores the last imported game for this tab, so a reload keeps the board. */
function lastGame(): Game | null {
  try {
    const raw = sessionStorage.getItem(LAST_KEY)
    return raw ? (JSON.parse(raw) as Game) : null
  } catch {
    return null
  }
}

/** Review any game: from a loaded player, a pasted PGN, or a Lichess / Chess.com link. */
export function BoardPage({ query }: { query: URLSearchParams }) {
  const s = useStore()
  const [source, setSource] = useState<Source>(() => (s.games.length ? 'player' : 'link'))
  const [game, setGame] = useState<Game | null>(() => {
    const id = query.get('game')
    return (id && s.games.find((g) => g.id === id)) || lastGame()
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const open = (g: Game, url?: string) => {
    setGame(g)
    setError('')
    try {
      sessionStorage.setItem(LAST_KEY, JSON.stringify(g))
    } catch {
      /* a very long game might not fit; the board still works */
    }
    if (url) window.history.replaceState(null, '', url)
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    setTimeout(() => document.querySelector('.board-review')?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' }), 60)
  }

  const run = async (job: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try {
      await job()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  // a shared #/board?lichess=<id> link opens straight away
  // (state is only set once the fetch settles; while it runs, `linkPending` stands in for busy)
  const lichessParam = query.get('lichess')
  const linkPending = !!lichessParam && game?.id !== lichessParam && !error
  useEffect(() => {
    if (!lichessParam || game?.id === lichessParam) return
    let alive = true
    fetchLichessGame(lichessParam, undefined, s.username)
      .then((g) => {
        if (alive) open(g)
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof Error ? e.message : String(e))
      })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lichessParam])

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Analysis board</h1>
          <p className="page-sub">Review any game: one of a player’s, a pasted PGN, or a Lichess or Chess.com link.</p>
        </div>
      </div>

      <section className="panel importer" aria-label="Load a game">
        <Seg
          value={source}
          onChange={(v) => {
            setSource(v)
            setError('')
          }}
          options={[
            { value: 'link', label: <span className="seg-label"><Link2 size={14} /> Game link</span> },
            { value: 'pgn', label: <span className="seg-label"><FileText size={14} /> PGN</span> },
            { value: 'player', label: <span className="seg-label"><UserRound size={14} /> Player’s games</span> },
          ]}
        />
        {source === 'link' && <LinkForm busy={busy || linkPending} run={run} open={open} />}
        {source === 'pgn' && <PgnForm busy={busy || linkPending} run={run} open={open} />}
        {source === 'player' && <PlayerPicker busy={busy || linkPending} run={run} open={open} current={game?.id} />}
        {error && (
          <div className="error-box" role="alert">
            {error}
          </div>
        )}
      </section>

      {game ? (
        <div className="board-review" key={game.id}>
          <ReviewBoard game={game} heading="none" />
        </div>
      ) : (
        <div className="bp-empty">
          <span className="bp-empty-board">
            <MiniBoard fen="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1" label="Starting position" />
          </span>
          <Empty>Load a game above to review it here.</Empty>
        </div>
      )}
    </>
  )
}

interface FormProps {
  busy: boolean
  run: (job: () => Promise<void>) => Promise<void>
  open: (g: Game, url?: string) => void
}

function LinkForm({ busy, run, open }: FormProps) {
  const s = useStore()
  const [url, setUrl] = useState('')
  const [who, setWho] = useState('')
  const link = parseGameLink(url)
  const local = link?.kind === 'chesscom' ? s.games.find((g) => g.url.endsWith(`/${link.id}`)) : undefined
  const needsPlayer = link?.kind === 'chesscom' && !local

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!link) return
    void run(async () => {
      if (link.kind === 'lichess') {
        open(await fetchLichessGame(link.id, link.color, s.username), `#/board?lichess=${link.id}`)
      } else if (local) {
        open(local, `#/board?game=${encodeURIComponent(local.id)}`)
      } else {
        open(await findChessComGame(link.id, who))
      }
    })
  }

  return (
    <form className="import-form" onSubmit={submit}>
      <label className="field">
        <span className="field-label">Lichess or Chess.com game link</span>
        <input
          className="input"
          name="game-url"
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder="https://lichess.org/abcd1234 or https://www.chess.com/game/live/…"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <span className="field-help">
          {url && !link
            ? 'That does not look like a Lichess or Chess.com game link.'
            : needsPlayer
              ? 'Chess.com does not let a browser load one game by link, so we look it up in a player’s public games.'
              : ' '}
        </span>
      </label>
      {needsPlayer && (
        <label className="field">
          <span className="field-label">Username of either player</span>
          <input
            className="input"
            name="chesscom-player"
            autoComplete="off"
            spellCheck={false}
            placeholder="Chess.com username"
            value={who}
            onChange={(e) => setWho(e.target.value)}
          />
        </label>
      )}
      <div className="row">
        <button type="submit" className="btn btn-primary" disabled={busy || !link || (needsPlayer && !who.trim())}>
          <Search size={15} /> {busy ? 'Loading' : 'Review game'}
        </button>
      </div>
    </form>
  )
}

function PgnForm({ busy, run, open }: FormProps) {
  const s = useStore()
  const [pgn, setPgn] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => open(gameFromPgn(pgn, s.username), '#/board'))
  }
  return (
    <form className="import-form" onSubmit={submit}>
      <label className="field">
        <span className="field-label">PGN</span>
        <textarea
          className="input pgn"
          name="pgn"
          rows={7}
          spellCheck={false}
          placeholder={'[White "…"]\n[Black "…"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 …'}
          value={pgn}
          onChange={(e) => setPgn(e.target.value)}
        />
        <span className="field-help">Headers are optional. Clock comments like [%clk 0:02:59] are read when present.</span>
      </label>
      <div className="row">
        <button type="submit" className="btn btn-primary" disabled={busy || !pgn.trim()}>
          <Search size={15} /> Review game
        </button>
      </div>
    </form>
  )
}

/** The final position of a game, replayed once and kept, for the picker's thumbnails. */
const finalFens = new Map<string, string>()
function finalFen(g: Game): string {
  const hit = finalFens.get(g.id)
  if (hit) return hit
  const c = new Chess()
  for (const san of g.sans) {
    try {
      c.move(san)
    } catch {
      break
    }
  }
  const fen = c.fen()
  finalFens.set(g.id, fen)
  return fen
}

function PlayerPicker({ busy, run, open, current }: FormProps & { current?: string }) {
  const s = useStore()
  const [platform, setPlatform] = useState<Platform>(s.platform)
  const [name, setName] = useState(s.username)
  const [found, setFound] = useState<Game[] | null>(null)
  const isLoaded = !!s.username && name.trim().toLowerCase() === s.username.toLowerCase() && platform === s.platform
  const list = found ?? (isLoaded ? s.games : [])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (isLoaded) return setFound(null)
    void run(async () => setFound(await fetchGames(platform, name, 30)))
  }

  return (
    <div className="import-form">
      <form className="bp-player-row" onSubmit={submit}>
        <Seg
          value={platform}
          onChange={(p) => {
            setPlatform(p)
            setFound(null)
          }}
          options={[
            { value: 'lichess', label: 'Lichess' },
            { value: 'chesscom', label: 'Chess.com' },
          ]}
        />
        <input
          className="input"
          name="player"
          aria-label="Username"
          autoComplete="off"
          spellCheck={false}
          placeholder="Username"
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            setFound(null)
          }}
        />
        <button type="submit" className="btn" disabled={busy || !name.trim()}>
          <Search size={15} /> {busy ? 'Loading' : isLoaded ? 'Show games' : 'Find games'}
        </button>
      </form>
      {list.length > 0 && (
        <ul className="pick-list bp-picks" aria-label="Games">
          {list.slice(0, 60).map((g) => {
            const on = current === g.id
            return (
              <li key={g.id}>
                <button
                  type="button"
                  className={`bp-pick ${on ? 'current' : ''}`}
                  aria-current={on ? 'true' : undefined}
                  onClick={() => open(g, isLoaded && !found ? `#/board?game=${encodeURIComponent(g.id)}` : '#/board')}
                >
                  <span className="bp-thumb">
                    <MiniBoard fen={finalFen(g)} orientation={g.userColor} label={`Final position against ${opponent(g).name}`} />
                  </span>
                  <Res r={g.result} />
                  <span className="bp-opp">
                    <span className="bp-name">vs {opponent(g).name}</span> <span className="faint measure">{opponent(g).rating}</span>
                  </span>
                  <span className="bp-opening muted">{g.opening.family}</span>
                  <span className="bp-speed muted">{SPEED_LABEL[g.speed]}</span>
                  <span className="bp-date faint">{fmtDate(g.playedAt)}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {found && found.length === 0 && <p className="muted">No standard games found for this player.</p>}
    </div>
  )
}
