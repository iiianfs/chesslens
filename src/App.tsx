import {
  Activity,
  BookOpen,
  Dumbbell,
  Ellipsis,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Microscope,
  RotateCw,
  Square,
  Timer,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { loadPlayer, resetToHome, stopAnalysis, useStore } from './lib/store'
import { ActivityPage } from './pages/Activity'
import { BoardPage } from './pages/BoardPage'
import { GameReview } from './pages/GameReview'
import { GamesPage } from './pages/Games'
import { Landing } from './pages/Landing'
import { OpeningsPage } from './pages/Openings'
import { Overview } from './pages/Overview'
import { PhasesPage } from './pages/Phases'
import { TrainingHub, TrainingSession } from './pages/Training'
import { useRoute } from './components/helpers'

/** `short` is the phone tab label; `tab` puts it in the bottom bar, the rest sit under More. */
const NAV: { to: string; label: string; short: string; tab: boolean; icon: ReactNode }[] = [
  { to: 'overview', label: 'Overview', short: 'Overview', tab: true, icon: <LayoutDashboard size={18} /> },
  { to: 'games', label: 'Games', short: 'Games', tab: true, icon: <ListChecks size={18} /> },
  { to: 'board', label: 'Analysis board', short: 'Board', tab: true, icon: <Microscope size={18} /> },
  { to: 'openings', label: 'Openings', short: 'Openings', tab: false, icon: <BookOpen size={18} /> },
  { to: 'phases', label: 'Phases and clock', short: 'Phases', tab: false, icon: <Timer size={18} /> },
  { to: 'activity', label: 'Habits', short: 'Habits', tab: false, icon: <Activity size={18} /> },
  { to: 'train', label: 'Training', short: 'Training', tab: true, icon: <Dumbbell size={18} /> },
]

/** The wordmark: type only, the second half in the accent. */
function Brand({ href }: { href: string }) {
  return (
    <a className="brand" href={href} aria-label="ChessLens, home">
      <span className="brand-word" aria-hidden="true">
        Chess<span className="brand-lens">Lens</span>
      </span>
    </a>
  )
}

export default function App() {
  const s = useStore()
  const { path, query } = useRoute()

  const section = path[0] ?? 'overview'

  if (!s.games.length && s.status !== 'fetching') {
    if (section !== 'board') return <Landing />
    // the analysis board also works without a loaded player
    return (
      <div className="standalone">
        <header className="landing-bar">
          <Brand href="#/" />
          <span className="spacer" />
          <a className="btn btn-sm btn-ghost" href="#/">
            Analyse a player
          </a>
        </header>
        <main className="page">
          <BoardPage query={query} />
        </main>
      </div>
    )
  }

  let page: ReactNode
  switch (section) {
    case 'games':
      page = <GamesPage filter={query.get('filter') ?? undefined} />
      break
    case 'board':
      page = <BoardPage query={query} />
      break
    case 'game':
      page = <GameReview key={`${path[1]}:${query.get('ply')}`} id={path[1]} ply={query.get('ply')} />
      break
    case 'openings':
      page = <OpeningsPage />
      break
    case 'phases':
      page = <PhasesPage />
      break
    case 'activity':
      page = <ActivityPage />
      break
    case 'train':
      page = path[1] ? (
        <TrainingSession key={`${path[1]}:${query.get('game')}`} modeId={path[1]} gameId={query.get('game') ?? undefined} />
      ) : (
        <TrainingHub />
      )
      break
    case 'puzzles':
      page = <TrainingHub />
      break
    default:
      page = <Overview />
  }

  const active = section === 'game' ? 'games' : section === 'puzzles' ? 'train' : section

  return (
    <div className="app">
      <aside className="sidebar">
        <Brand href="#/overview" />
        <nav className="side-nav" aria-label="Sections">
          {NAV.map((n) => (
            <a
              key={n.to}
              href={`#/${n.to}`}
              className={`nav-item ${active === n.to ? 'active' : ''}`}
              aria-current={active === n.to ? 'page' : undefined}
            >
              {n.icon}
              {n.label}
            </a>
          ))}
        </nav>
        <p className="sidebar-foot">
          Analysis with Stockfish 19 in your browser. Data from the public Lichess and Chess.com APIs.
        </p>
      </aside>
      <div className="main">
        <TopBar />
        <main className="page">
          {s.status === 'fetching' ? (
            <div className="empty">
              <h1 className="page-title">Downloading games</h1>
              <p className="measure">
                {s.fetchProgress.loaded} of {s.fetchProgress.total}
              </p>
              <div className="progress" style={{ maxWidth: 320, margin: '0 auto' }}>
                <div style={{ width: `${(s.fetchProgress.loaded / Math.max(1, s.fetchProgress.total)) * 100}%` }} />
              </div>
            </div>
          ) : (
            page
          )}
        </main>
      </div>
      <TabBar active={active} />
    </div>
  )
}

/** Under 60rem: four tabs and More, fixed to the bottom, clear of the home indicator. */
function TabBar({ active }: { active: string }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLElement>(null)
  const tabs = NAV.filter((n) => n.tab)
  const more = NAV.filter((n) => !n.tab)
  const moreActive = more.some((n) => n.to === active)

  // a route change closes the More sheet
  const [openFor, setOpenFor] = useState(active)
  if (openFor !== active) {
    setOpenFor(active)
    setOpen(false)
  }
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
    }
  }, [open])

  return (
    <nav className="tabbar" aria-label="Sections, compact" ref={ref}>
      <div className="tab-more-sheet" id="tab-more" hidden={!open}>
        {more.map((n) => (
          <a
            key={n.to}
            href={`#/${n.to}`}
            className={`sheet-item ${active === n.to ? 'active' : ''}`}
            aria-current={active === n.to ? 'page' : undefined}
            onClick={() => setOpen(false)}
          >
            {n.icon}
            {n.label}
          </a>
        ))}
      </div>
      <div className="tab-row">
        {tabs.map((n) => (
          <a
            key={n.to}
            href={`#/${n.to}`}
            className={`tab ${active === n.to ? 'active' : ''}`}
            aria-current={active === n.to ? 'page' : undefined}
          >
            {n.icon}
            <span>{n.short}</span>
          </a>
        ))}
        <button
          type="button"
          className={`tab ${moreActive ? 'active' : ''} ${open ? 'open' : ''}`}
          aria-expanded={open}
          aria-controls="tab-more"
          onClick={() => setOpen((o) => !o)}
        >
          <Ellipsis size={20} />
          <span>More</span>
        </button>
      </div>
    </nav>
  )
}

function TopBar() {
  const s = useStore()
  const pct = s.progress.total ? (s.progress.done / s.progress.total) * 100 : 0
  return (
    <header className="topbar">
      <div className="tb-id">
        <div className="avatar" aria-hidden="true">
          {s.username.slice(0, 1).toUpperCase()}
        </div>
        <div className="tb-who">
          <div className="user-name">{s.username}</div>
          <div className="faint user-sub">
            {s.games.length} games from {s.platform === 'lichess' ? 'Lichess' : 'Chess.com'}
          </div>
        </div>
      </div>
      {s.status === 'analyzing' && (
        <div className="tb-status">
          <div className="tb-progress">
            <div className="row progress-label">
              <span className="muted">Analysing with Stockfish</span>
              <span className="spacer" />
              <span className="measure">
                {s.progress.done}/{s.progress.total}
              </span>
            </div>
            <div className="progress">
              <div style={{ width: `${pct}%` }} />
            </div>
          </div>
          <button type="button" className="btn btn-sm" onClick={stopAnalysis} title="Stop analysis">
            <Square size={12} /> Stop
          </button>
        </div>
      )}
      {s.status === 'done' && s.progress.done < s.games.length && (
        <div className="tb-status">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => void loadPlayer(s.platform, s.username, s.games.length, s.depth)}
            title="Resume analysis"
          >
            <RotateCw size={13} /> Resume analysis ({s.progress.done}/{s.games.length})
          </button>
        </div>
      )}
      <div className="tb-actions">
        {s.status === 'done' && s.progress.done >= s.games.length && (
          <button
            type="button"
            className="btn btn-sm btn-ghost tb-icon-btn"
            onClick={() => void loadPlayer(s.platform, s.username, s.games.length, s.depth)}
            title="Download new games"
          >
            <RotateCw size={14} /> <span className="tb-label">Refresh</span>
          </button>
        )}
        {s.status === 'done' && !window.location.hash.startsWith('#/train') && (
          <a className="btn btn-sm btn-primary tb-train" href="#/train">
            <Dumbbell size={14} /> <span>Train my mistakes</span>
          </a>
        )}
        <button type="button" className="btn btn-sm btn-ghost tb-icon-btn" onClick={resetToHome} title="Switch player">
          <LogOut size={14} /> <span className="tb-label">Switch player</span>
        </button>
      </div>
    </header>
  )
}
