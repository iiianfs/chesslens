import { Chess } from 'chess.js'
import {
  normalizeChessCom,
  normalizeLichess,
  openingFromChessCom,
  parseMovetext,
  type ChessComGame,
  type LichessGame,
} from './fetchers'
import type { Color, Game, Result, Speed } from './types'

export type GameLink =
  | { kind: 'lichess'; id: string; color?: Color }
  | { kind: 'chesscom'; id: string }

/** Recognises lichess.org and chess.com game URLs (also bare 8-character Lichess ids). */
export function parseGameLink(input: string): GameLink | null {
  const s = input.trim()
  const li = s.match(/lichess\.org\/(?:embed\/)?(?:game\/export\/)?([a-zA-Z0-9]{8})(?:[a-zA-Z0-9]{4})?(?:\/(white|black))?/)
  if (li) return { kind: 'lichess', id: li[1], color: li[2] as Color | undefined }
  const cc = s.match(/chess\.com\/(?:analysis\/)?game\/(?:live|daily)\/(\d+)/) ?? s.match(/chess\.com\/(?:live|daily)(?:\/game)?\/?#?g?=?(\d+)/)
  if (cc) return { kind: 'chesscom', id: cc[1] }
  if (/^[a-zA-Z0-9]{8}$/.test(s)) return { kind: 'lichess', id: s }
  return null
}

/** One Lichess game by id, seen from `color` (or from `viewer` if they played it). */
export async function fetchLichessGame(id: string, color?: Color, viewer?: string): Promise<Game> {
  const res = await fetch(`https://lichess.org/game/export/${id}?evals=true&clocks=true&opening=true`, {
    headers: { Accept: 'application/json' },
  })
  if (res.status === 404) throw new Error('That Lichess game does not exist.')
  if (res.status === 429) throw new Error('Lichess is rate-limiting requests. Wait a minute and try again.')
  if (!res.ok) throw new Error(`Lichess error (${res.status})`)
  const raw = (await res.json()) as LichessGame
  const name = (c: Color) => raw.players[c].user?.name?.toLowerCase() ?? ''
  const side: Color =
    color ?? (viewer && name('black') === viewer.toLowerCase() ? 'black' : 'white')
  const g = normalizeLichess(raw, name(side))
  if (!g) throw new Error('Only standard chess games from the starting position can be reviewed.')
  const url = `https://lichess.org/${raw.id}${side === 'black' ? '/black' : ''}`
  return { ...g, url, userColor: side, result: resultFor(raw.winner, side) }
}

/**
 * Chess.com does not let a browser load one game by id, so the game is looked up in a player's
 * public monthly archives, newest first.
 */
export async function findChessComGame(id: string, username: string, maxMonths = 24): Promise<Game> {
  const base = `https://api.chess.com/pub/player/${encodeURIComponent(username.trim().toLowerCase())}`
  const res = await fetch(`${base}/games/archives`)
  if (res.status === 404) throw new Error(`There is no user "${username}" on Chess.com`)
  if (!res.ok) throw new Error(`Chess.com error (${res.status})`)
  const { archives } = (await res.json()) as { archives: string[] }
  for (const url of [...archives].reverse().slice(0, maxMonths)) {
    const r = await fetch(url)
    if (!r.ok) continue
    const { games } = (await r.json()) as { games: ChessComGame[] }
    const hit = games.find((g) => g.url.endsWith(`/${id}`))
    if (hit) {
      const g = normalizeChessCom(hit, username.trim().toLowerCase())
      if (!g) throw new Error('Only standard chess games from the starting position can be reviewed.')
      return g
    }
  }
  throw new Error(`Could not find that game in ${username}'s last ${maxMonths} months of games.`)
}

const header = (h: Record<string, string>, k: string) => (h[k] && h[k] !== '?' ? h[k] : undefined)

function speedOf(tc?: string): { speed: Speed; initial: number; increment: number } {
  if (!tc || tc === '-' || tc.includes('/')) return { speed: 'daily', initial: 0, increment: 0 }
  const [b, i] = tc.split('+')
  const initial = parseInt(b) || 0
  const increment = parseInt(i ?? '0') || 0
  const est = initial + 40 * increment
  const speed: Speed = est < 180 ? 'bullet' : est < 600 ? 'blitz' : est < 1800 ? 'rapid' : 'classical'
  return { speed, initial, increment }
}

function resultFor(winner: Color | undefined, side: Color): Result {
  return !winner ? 'draw' : winner === side ? 'win' : 'loss'
}

function hash(s: string): string {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h >>> 0).toString(36)
}

/** A game from pasted PGN, seen from `viewer`'s side when they played it, else from White. */
export function gameFromPgn(pgn: string, viewer?: string): Game {
  const text = pgn.trim()
  if (!text) throw new Error('Paste a PGN first.')
  const chess = new Chess()
  try {
    chess.loadPgn(text)
  } catch (e) {
    throw new Error(`That PGN could not be read: ${e instanceof Error ? e.message : String(e)}`)
  }
  const h = chess.getHeaders()
  if (h.SetUp === '1' || (h.FEN && !h.FEN.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w'))) {
    throw new Error('Only games from the starting position can be reviewed.')
  }
  const sans = chess.history()
  if (sans.length < 2) throw new Error('That PGN has fewer than two moves.')
  const white = header(h, 'White') ?? 'White'
  const black = header(h, 'Black') ?? 'Black'
  const userColor: Color = viewer && black.toLowerCase() === viewer.toLowerCase() ? 'black' : 'white'
  const res = h.Result
  const winner: Color | undefined = res === '1-0' ? 'white' : res === '0-1' ? 'black' : undefined
  const { clocks } = parseMovetext(text)
  const tc = speedOf(header(h, 'TimeControl'))
  const date = (header(h, 'UTCDate') ?? header(h, 'Date'))?.replace(/\./g, '-')
  const time = header(h, 'UTCTime') ?? header(h, 'StartTime')
  const playedAt = date && !date.includes('?') ? Date.parse(`${date}T${time ?? '12:00:00'}Z`) || Date.now() : Date.now()
  const site = header(h, 'Link') ?? header(h, 'Site')
  const url = site && /^https?:\/\//.test(site) ? site : ''
  const ecoUrl = header(h, 'ECOUrl')
  const openingName = header(h, 'Opening')
  const opening = ecoUrl
    ? openingFromChessCom(text)
    : {
        eco: header(h, 'ECO') ?? '?',
        name: openingName ?? 'Unknown',
        family: (openingName ?? 'Unknown').split(':')[0].trim(),
        ply: 0,
      }
  return {
    id: `pgn-${hash(sans.join(' ') + white + black)}`,
    platform: url.includes('chess.com') ? 'chesscom' : 'lichess',
    url,
    white: { name: white, rating: parseInt(header(h, 'WhiteElo') ?? '0') || 0 },
    black: { name: black, rating: parseInt(header(h, 'BlackElo') ?? '0') || 0 },
    userColor,
    result: resultFor(winner, userColor),
    termination: header(h, 'Termination') ?? '',
    speed: tc.speed,
    initial: tc.initial,
    increment: tc.increment,
    rated: false,
    playedAt,
    opening,
    sans,
    clocks: clocks.length === sans.length ? clocks : undefined,
  }
}
