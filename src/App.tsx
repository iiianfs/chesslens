import { Activity, BookOpen, Crosshair, Dumbbell, LayoutDashboard, ListChecks, LogOut, Microscope, RotateCw, Square, Timer } from 'lucide-react'
import type { ReactNode } from 'react'
import { useRoute } from './components/ui'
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

const NAV: { to: string; label: string; icon: ReactNode }[] = [
  { to: 'overview', label: 'Overview', icon: <LayoutDashboard size={17} /> },
  { to: 'games', label: 'Games', icon: <ListChecks size={17} /> },
  { to: 'board', label: 'Analysis board', icon: <Microscope size={17} /> },
  { to: 'openings', label: 'Openings', icon: <BookOpen size={17} /> },
  { to: 'phases', label: 'Phases and clock', icon: <Timer size={17} /> },
  { to: 'activity', label: 'Habits', icon: <Activity size={17} /> },
  { to: 'train', label: 'Training', icon: <Dumbbell size={17} /> },
]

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
          <a className="brand" href="#/" aria-label="ChessLens, home">
            <span className="brand-mark">
              <Crosshair size={16} />
            </span>
            ChessLens
          </a>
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
        <a className="brand" href="#/overview" aria-label="ChessLens, home">
          <span className="brand-mark">
            <Crosshair size={16} />
          </span>
          ChessLens
        </a>
        {NAV.map((n) => (
          <a key={n.to} href={`#/${n.to}`} className={`nav-item ${active === n.to ? 'active' : ''}`}>
            {n.icon}
            {n.label}
          </a>
        ))}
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
    </div>
  )
}

function TopBar() {
  const s = useStore()
  const pct = s.progress.total ? (s.progress.done / s.progress.total) * 100 : 0
  return (
    <header className="topbar">
      <div className="row" style={{ gap: 12 }}>
        <div className="avatar">{s.username.slice(0, 1).toUpperCase()}</div>
        <div>
          <div className="user-name">{s.username}</div>
          <div className="faint user-sub">
            {s.games.length} games from {s.platform === 'lichess' ? 'Lichess' : 'Chess.com'}
          </div>
        </div>
      </div>
      <span className="spacer" />
      {s.status === 'analyzing' && (
        <div className="row" style={{ gap: 12, minWidth: 280 }}>
          <div style={{ flex: 1 }}>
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
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => void loadPlayer(s.platform, s.username, s.games.length, s.depth)}
          title="Resume analysis"
        >
          <RotateCw size={13} /> Resume analysis ({s.progress.done}/{s.games.length})
        </button>
      )}
      {s.status === 'done' && s.progress.done >= s.games.length && (
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={() => void loadPlayer(s.platform, s.username, s.games.length, s.depth)}
          title="Download new games"
        >
          <RotateCw size={13} /> Refresh
        </button>
      )}
      {s.status === 'done' && !window.location.hash.startsWith('#/train') && (
        <a className="btn btn-sm btn-primary" href="#/train">
          <Dumbbell size={14} /> Train my mistakes
        </a>
      )}
      <button type="button" className="btn btn-sm btn-ghost" onClick={resetToHome} title="Switch player">
        <LogOut size={14} /> Switch player
      </button>
    </header>
  )
}
