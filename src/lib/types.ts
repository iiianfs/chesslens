export type Platform = 'lichess' | 'chesscom'
export type Color = 'white' | 'black'
export type Result = 'win' | 'loss' | 'draw'
export type Speed = 'bullet' | 'blitz' | 'rapid' | 'classical' | 'daily'
export type Phase = 'opening' | 'middlegame' | 'endgame'

export type MoveClass =
  | 'brilliant'
  | 'great'
  | 'book'
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder'

export interface PlayerInfo {
  name: string
  rating: number
}

export interface Opening {
  eco: string
  name: string
  family: string
  ply: number
}

/** Eval of a position, always from White's point of view. */
export interface Eval {
  cp: number
  mate?: number
  best?: string // UCI
}

export interface Game {
  id: string
  platform: Platform
  url: string
  white: PlayerInfo
  black: PlayerInfo
  userColor: Color
  result: Result
  termination: string
  speed: Speed
  initial: number // seconds
  increment: number
  rated: boolean
  playedAt: number // ms epoch
  opening: Opening
  sans: string[]
  /** seconds left on the mover's clock after each ply */
  clocks?: number[]
  /** evals after each ply (provided by lichess when the game was analysed) */
  providedEvals?: Eval[]
}

export interface MoveInfo {
  ply: number
  san: string
  uci: string
  color: Color
  piece: string
  fenBefore: string
  phase: Phase
  wcLoss: number
  accuracy: number
  cls: MoveClass
  clock?: number
  thinkTime?: number
  missedMate?: boolean
  /** engine's best move (UCI) in the position before this ply */
  best?: string
  /** the move gave up material that the opponent can take */
  sacrifice?: boolean
}

export interface GameAnalysis {
  gameId: string
  evals: Eval[] // length = plies + 1
  moves: MoveInfo[]
  accuracy: { white: number; black: number }
  userAccuracy: number
  blownWin: boolean
  comeback: boolean
  maxUserCp: number
  endgameType?: string
  endgameStartCp?: number // user perspective
  reachedEndgame: boolean
}

export interface AnalyzedGame {
  game: Game
  analysis?: GameAnalysis
}
