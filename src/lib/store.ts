import { get, set } from 'idb-keyval'
import { useMemo, useSyncExternalStore } from 'react'
import { buildAnalysis, evaluateGame } from './analysis'
import { getEngine } from './engine'
import { fetchGames } from './fetchers'
import type { AnalyzedGame, Eval, Game, GameAnalysis, Platform } from './types'

export type Status = 'idle' | 'fetching' | 'analyzing' | 'done' | 'error'

export interface State {
  platform: Platform
  username: string
  depth: number
  status: Status
  error?: string
  games: Game[]
  analyses: Record<string, GameAnalysis>
  progress: { done: number; total: number }
  fetchProgress: { loaded: number; total: number }
  version: number
}

const PROFILE_KEY = 'chesslens:profile'

let state: State = {
  platform: 'lichess',
  username: '',
  depth: 10,
  status: 'idle',
  games: [],
  analyses: {},
  progress: { done: 0, total: 0 },
  fetchProgress: { loaded: 0, total: 0 },
  version: 0,
}

const listeners = new Set<() => void>()
function setState(patch: Partial<State>) {
  state = { ...state, ...patch, version: state.version + 1 }
  for (const l of listeners) l()
}

export function useStore(): State {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}

/** Games joined with their analysis, newest first. */
export function useAnalyzed(): AnalyzedGame[] {
  const s = useStore()
  return useMemo(
    () => s.games.map((game) => ({ game, analysis: s.analyses[game.id] })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.games, s.analyses],
  )
}

let runId = 0

const evalKey = (platform: Platform, id: string, depth: number) => `ev:${platform}:${id}:${depth}`

export async function loadPlayer(platform: Platform, username: string, max: number, depth: number) {
  const id = ++runId
  getEngine().clearQueue()
  localStorage.setItem(PROFILE_KEY, JSON.stringify({ platform, username, max, depth }))
  setState({
    platform,
    username,
    depth,
    status: 'fetching',
    error: undefined,
    games: [],
    analyses: {},
    progress: { done: 0, total: 0 },
    fetchProgress: { loaded: 0, total: max },
  })

  let games: Game[]
  try {
    games = await fetchGames(platform, username, max, (loaded, total) => {
      if (id === runId) setState({ fetchProgress: { loaded, total } })
    })
  } catch (e) {
    if (id === runId) setState({ status: 'error', error: e instanceof Error ? e.message : String(e) })
    return
  }
  if (id !== runId) return
  if (!games.length) {
    setState({ status: 'error', error: 'No standard games found for this user.' })
    return
  }
  void set(`games:${platform}:${username.toLowerCase()}`, games)
  setState({ games, status: 'analyzing', progress: { done: 0, total: games.length } })
  await analyzeAll(id, games, platform, depth)
}

async function analyzeAll(id: number, games: Game[], platform: Platform, depth: number) {
  const engine = getEngine()
  const analyses: Record<string, GameAnalysis> = {}
  let done = 0
  let lastFlush = 0
  const flush = (force = false) => {
    const now = performance.now()
    if (!force && now - lastFlush < 600) return
    lastFlush = now
    setState({ analyses: { ...analyses }, progress: { done, total: games.length } })
  }

  // cached first, so the dashboard fills instantly
  const pending: Game[] = []
  for (const g of games) {
    const cached = await get<Eval[]>(evalKey(platform, g.id, depth))
    if (cached && cached.length === g.sans.length + 1) {
      analyses[g.id] = buildAnalysis(g, cached)
      done++
    } else pending.push(g)
  }
  if (id !== runId) return
  flush(true)

  // analyse a few games concurrently so every worker stays busy
  const concurrency = Math.max(2, engine.size)
  let next = 0
  const worker = async () => {
    while (next < pending.length && id === runId) {
      const g = pending[next++]
      try {
        const evals = await evaluateGame(g, engine, depth)
        if (id !== runId) return
        analyses[g.id] = buildAnalysis(g, evals)
        void set(evalKey(platform, g.id, depth), evals.map((e) => ({ cp: e.cp, mate: e.mate, best: e.best })))
      } catch (e) {
        if (id !== runId) return
        console.warn('analysis failed', g.id, e)
      }
      done++
      flush()
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker))
  if (id !== runId) return
  flush(true)
  setState({ status: 'done' })
}

/** Restores the last loaded player from IndexedDB (games + cached evals) after a reload. */
export async function restoreSession() {
  const p = savedProfile()
  if (!p || p.active === false || state.games.length) return
  const games = await get<Game[]>(`games:${p.platform}:${p.username.toLowerCase()}`)
  if (!games?.length || state.games.length) return
  const id = ++runId
  setState({
    platform: p.platform,
    username: p.username,
    depth: p.depth,
    games,
    analyses: {},
    status: 'analyzing',
    progress: { done: 0, total: games.length },
  })
  await analyzeAll(id, games, p.platform, p.depth)
}

export function stopAnalysis() {
  runId++
  getEngine().clearQueue()
  if (state.status === 'analyzing' || state.status === 'fetching') setState({ status: state.games.length ? 'done' : 'idle' })
}

export function savedProfile(): { platform: Platform; username: string; max: number; depth: number; active?: boolean } | null {
  try {
    const raw = localStorage.getItem(PROFILE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function resetToHome() {
  stopAnalysis()
  const p = savedProfile()
  if (p) localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...p, active: false }))
  setState({ status: 'idle', games: [], analyses: {}, username: '' })
}
