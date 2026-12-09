import type { Color, Eval, Game, Opening, Platform, Result, Speed } from './types'

export type FetchProgress = (loaded: number, total: number) => void

export async function fetchGames(
  platform: Platform,
  username: string,
  max: number,
  onProgress?: FetchProgress,
): Promise<Game[]> {
  return platform === 'lichess'
    ? fetchLichess(username.trim(), max, onProgress)
    : fetchChessCom(username.trim(), max, onProgress)
}

/* ------------------------------------------------------------------ */
/* Lichess                                                             */
/* ------------------------------------------------------------------ */

interface LichessPlayer {
  user?: { name: string; id: string }
  rating?: number
  aiLevel?: number
}

export interface LichessGame {
  id: string
  rated: boolean
  variant: string
  speed: string
  createdAt: number
  status: string
  players: { white: LichessPlayer; black: LichessPlayer }
  winner?: Color
  opening?: { eco: string; name: string; ply: number }
  moves: string
  clock?: { initial: number; increment: number }
  clocks?: number[]
  analysis?: { eval?: number; mate?: number; best?: string }[]
  daysPerTurn?: number
  initialFen?: string
}

async function fetchLichess(username: string, max: number, onProgress?: FetchProgress): Promise<Game[]> {
  const params = new URLSearchParams({
    max: String(max),
    opening: 'true',
    clocks: 'true',
    evals: 'true',
    moves: 'true',
    variant: 'standard',
  })
  const res = await fetch(`https://lichess.org/api/games/user/${encodeURIComponent(username)}?${params}`, {
    headers: { Accept: 'application/x-ndjson' },
  })
  if (res.status === 404) throw new Error(`There is no user "${username}" on Lichess`)
  if (res.status === 429) throw new Error('Lichess is rate-limiting requests. Wait a minute and try again.')
  if (!res.ok || !res.body) throw new Error(`Lichess error (${res.status})`)

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  const games: Game[] = []
  const lower = username.toLowerCase()

  for (;;) {
    const { done, value } = await reader.read()
    if (value) buffer += decoder.decode(value, { stream: true })
    let nl: number
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).trim()
      buffer = buffer.slice(nl + 1)
      if (!line) continue
      const g = normalizeLichess(JSON.parse(line) as LichessGame, lower)
      if (g) games.push(g)
      onProgress?.(games.length, max)
    }
    if (done) break
  }
  return games
}

function lichessSpeed(s: string): Speed {
  if (s === 'ultraBullet' || s === 'bullet') return 'bullet'
  if (s === 'blitz') return 'blitz'
  if (s === 'rapid') return 'rapid'
  if (s === 'correspondence') return 'daily'
  return 'classical'
}

export function normalizeLichess(g: LichessGame, user: string): Game | null {
  if (g.variant !== 'standard' || g.initialFen || !g.moves) return null
  const wName = g.players.white.user?.name ?? (g.players.white.aiLevel ? `Stockfish ${g.players.white.aiLevel}` : 'Anonymous')
  const bName = g.players.black.user?.name ?? (g.players.black.aiLevel ? `Stockfish ${g.players.black.aiLevel}` : 'Anonymous')
  const userColor: Color = wName.toLowerCase() === user ? 'white' : 'black'
  const result: Result = !g.winner ? 'draw' : g.winner === userColor ? 'win' : 'loss'
  const sans = g.moves.split(' ').filter(Boolean)
  const name = g.opening?.name ?? 'Unknown'
  const opening: Opening = {
    eco: g.opening?.eco ?? '?',
    name,
    family: name.split(':')[0].trim(),
    ply: g.opening?.ply ?? 0,
  }

  let providedEvals: Eval[] | undefined
  if (g.analysis && g.analysis.length >= sans.length - 1) {
    providedEvals = g.analysis.map((a) =>
      a.mate !== undefined ? { cp: mateToCp(a.mate), mate: a.mate } : { cp: a.eval ?? 0 },
    )
  }

  return {
    id: g.id,
    platform: 'lichess',
    url: `https://lichess.org/${g.id}${userColor === 'black' ? '/black' : ''}`,
    white: { name: wName, rating: g.players.white.rating ?? 0 },
    black: { name: bName, rating: g.players.black.rating ?? 0 },
    userColor,
    result,
    termination: g.status,
    speed: lichessSpeed(g.speed),
    initial: g.clock?.initial ?? 0,
    increment: g.clock?.increment ?? 0,
    rated: g.rated,
    playedAt: g.createdAt,
    opening,
    sans,
    clocks: g.clocks?.map((c) => c / 100),
    providedEvals,
  }
}

export function mateToCp(mate: number): number {
  const sign = mate > 0 ? 1 : -1
  return sign * (2000 - Math.min(Math.abs(mate), 50) * 10)
}

/* ------------------------------------------------------------------ */
/* Chess.com                                                           */
/* ------------------------------------------------------------------ */

interface ChessComPlayer {
  username: string
  rating: number
  result: string
}

export interface ChessComGame {
  url: string
  uuid?: string
  pgn?: string
  time_control: string
  end_time: number
  rated: boolean
  time_class: string
  rules: string
  white: ChessComPlayer
  black: ChessComPlayer
  eco?: string
  initial_setup?: string
}

const STD_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const DRAW_RESULTS = new Set(['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'])

async function fetchChessCom(username: string, max: number, onProgress?: FetchProgress): Promise<Game[]> {
  const base = `https://api.chess.com/pub/player/${encodeURIComponent(username.toLowerCase())}`
  const res = await fetch(`${base}/games/archives`)
  if (res.status === 404) throw new Error(`There is no user "${username}" on Chess.com`)
  if (!res.ok) throw new Error(`Chess.com error (${res.status})`)
  const { archives } = (await res.json()) as { archives: string[] }
  const games: Game[] = []
  const lower = username.toLowerCase()

  for (const url of [...archives].reverse()) {
    const r = await fetch(url)
    if (!r.ok) continue
    const data = (await r.json()) as { games: ChessComGame[] }
    for (const raw of [...data.games].reverse()) {
      const g = normalizeChessCom(raw, lower)
      if (g) games.push(g)
      if (games.length >= max) break
    }
    onProgress?.(Math.min(games.length, max), max)
    if (games.length >= max) break
  }
  return games
}

function chessComSpeed(tc: string): Speed {
  if (tc === 'bullet') return 'bullet'
  if (tc === 'blitz') return 'blitz'
  if (tc === 'rapid') return 'rapid'
  if (tc === 'daily') return 'daily'
  return 'classical'
}

function header(pgn: string, tag: string): string | undefined {
  const m = pgn.match(new RegExp(`\\[${tag} "([^"]*)"\\]`))
  return m?.[1]
}

/** Extracts SAN moves and clock comments from a PGN movetext. */
export function parseMovetext(pgn: string): { sans: string[]; clocks: number[] } {
  const body = pgn.replace(/^\s*\[[^\]]*\]\s*$/gm, '')
  const sans: string[] = []
  const clocks: number[] = []
  const tokenRe = /\{([^}]*)\}|(\d+\.(?:\.\.)?)|(1-0|0-1|1\/2-1\/2|\*)|([^\s{}]+)/g
  let m: RegExpExecArray | null
  while ((m = tokenRe.exec(body))) {
    if (m[1] !== undefined) {
      const clk = m[1].match(/%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)/)
      if (clk && sans.length > clocks.length) {
        clocks.push(+clk[1] * 3600 + +clk[2] * 60 + parseFloat(clk[3]))
      }
    } else if (m[4] !== undefined) {
      const tok = m[4].replace(/^\d+\.+/, '')
      if (tok && !/^\$\d+$/.test(tok)) sans.push(tok)
    }
  }
  return { sans, clocks }
}

export function openingFromChessCom(pgn: string): Opening {
  const eco = header(pgn, 'ECO') ?? '?'
  const url = header(pgn, 'ECOUrl') ?? ''
  const slug = url.split('/openings/')[1] ?? ''
  const parts = slug.split('-')
  const nameParts: string[] = []
  let ply = 0
  let stop = false
  for (const p of parts) {
    const mv = p.match(/^(\d+)(\.\.\.|\.)/)
    if (mv) {
      const n = +mv[1]
      ply = (n - 1) * 2 + (mv[2] === '...' ? 2 : 1)
      continue
    }
    if (/\d/.test(p) || ply > 0) {
      stop = true
      continue
    }
    if (!stop) nameParts.push(p)
  }
  const name = nameParts.join(' ').replace(/\s+/g, ' ').replace(/\s+(with|and)$/i, '').trim() || 'Unknown'
  const fam = name.match(/^(.*?\b(?:Defense|Opening|Game|Gambit|Attack|System|Countergambit))\b/)
  return { eco, name, family: fam ? fam[1] : name, ply: ply || 8 }
}

export function normalizeChessCom(g: ChessComGame, user: string): Game | null {
  if (g.rules !== 'chess' || !g.pgn) return null
  if (g.initial_setup && g.initial_setup !== STD_FEN) return null
  const userColor: Color = g.white.username.toLowerCase() === user ? 'white' : 'black'
  const me = userColor === 'white' ? g.white : g.black
  const result: Result = me.result === 'win' ? 'win' : DRAW_RESULTS.has(me.result) ? 'draw' : 'loss'
  const opp = userColor === 'white' ? g.black : g.white
  const { sans, clocks } = parseMovetext(g.pgn)
  if (sans.length < 2) return null
  const [base, inc] = g.time_control.split('+')
  const daily = g.time_class === 'daily'
  return {
    id: g.uuid ?? g.url.split('/').pop() ?? String(g.end_time),
    platform: 'chesscom',
    url: g.url,
    white: { name: g.white.username, rating: g.white.rating },
    black: { name: g.black.username, rating: g.black.rating },
    userColor,
    result,
    termination: result === 'win' ? opp.result : me.result,
    speed: chessComSpeed(g.time_class),
    initial: daily ? 0 : parseInt(base) || 0,
    increment: daily ? 0 : parseInt(inc ?? '0') || 0,
    rated: g.rated,
    playedAt: g.end_time * 1000,
    opening: openingFromChessCom(g.pgn),
    sans,
    clocks: !daily && clocks.length === sans.length ? clocks : undefined,
  }
}
