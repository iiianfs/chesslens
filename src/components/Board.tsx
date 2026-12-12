import { Chess, type Square } from 'chess.js'
import { memo, useId, useMemo, useState, type CSSProperties } from 'react'
import { Chessboard, defaultArrowOptions, defaultPieces } from 'react-chessboard'
import type { Color, MoveClass } from '../lib/types'
import { ClsBadge } from './ui'
import { tint, tok } from './helpers'

export interface BoardArrow {
  from: string
  to: string
  /** a colour token name such as --arrow-best */
  color: string
  /** 0..1, default 1: the engine's arrow firms up as its search deepens */
  opacity?: number
  /** shaft and head size, relative to the default (1); alternative lines draw thinner */
  weight?: number
}

/** Lichess (chessground) square marks, on the brown board with the cburnett pieces. */
const LAST_MOVE: CSSProperties = { backgroundColor: 'var(--sq-last-move)' }
const SELECTED: CSSProperties = { backgroundColor: 'var(--sq-selected)' }
const DEST_EMPTY = 'radial-gradient(var(--sq-dest) 19%, transparent 20%)'
const DEST_CAPTURE = 'radial-gradient(transparent 0%, transparent 79%, var(--sq-dest-capture) 80%)'
const CHECK = 'radial-gradient(ellipse at center, var(--sq-check) 0%, var(--sq-check-mid) 25%, var(--sq-check-edge) 89%, transparent 100%)'

/** Hand-drawn arrows follow chessground: green, red with shift or ctrl, blue with alt, yellow with meta. */
const ARROW_OPTIONS = () => ({
  ...defaultArrowOptions,
  colors: {
    default: tok('--arrow-best'),
    shift: tok('--arrow-bad'),
    ctrl: tok('--arrow-bad'),
    alt: tok('--arrow-engine'),
    meta: tok('--arrow-hint'),
  },
  arrowWidthDenominator: 4.5,
  opacity: 0.85,
  activeOpacity: 0.7,
})

const FILES = 'abcdefgh'

/** Board with drag or click-to-move, arrows, square tints and a move-class badge on one square. */
export function Board({
  fen,
  orientation = 'white',
  arrows = [],
  highlights = {},
  onMove,
  badge,
  lastMove,
  id = 'board',
}: {
  fen: string
  orientation?: Color
  arrows?: BoardArrow[]
  highlights?: Record<string, CSSProperties>
  onMove?: (from: string, to: string, piece: string) => boolean
  badge?: { square: string; cls: MoveClass }
  /** the move that led to this position, as UCI, marked the Lichess way */
  lastMove?: string
  id?: string
}) {
  const [selected, setSelected] = useState<string | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  // a new position clears the selected square (state adjusted during render, not in an effect)
  const [selFen, setSelFen] = useState(fen)
  if (selFen !== fen) {
    setSelFen(fen)
    setSelected(null)
  }

  const chess = useMemo(() => {
    try {
      return new Chess(fen)
    } catch {
      return null
    }
  }, [fen])

  const targets = useMemo(() => {
    if (!selected || !onMove || !chess) return [] as { to: string; capture: boolean }[]
    return chess
      .moves({ square: selected as Square, verbose: true })
      .map((m) => ({ to: m.to as string, capture: !!m.captured }))
  }, [selected, chess, onMove])

  // checked king, as chessground draws it
  const checkSquare = useMemo(() => {
    if (!chess?.inCheck()) return undefined
    const turn = chess.turn()
    for (const row of chess.board()) for (const p of row) if (p?.type === 'k' && p.color === turn) return p.square
    return undefined
  }, [chess])

  const squareStyles: Record<string, CSSProperties> = {}
  const add = (sq: string, st: CSSProperties) => {
    squareStyles[sq] = { ...squareStyles[sq], ...st }
  }
  if (lastMove && lastMove.length >= 4) {
    add(lastMove.slice(0, 2), LAST_MOVE)
    add(lastMove.slice(2, 4), LAST_MOVE)
  }
  for (const [sq, st] of Object.entries(highlights)) add(sq, st)
  if (checkSquare) add(checkSquare, { backgroundImage: CHECK })
  if (selected) add(selected, SELECTED)
  for (const t of targets) {
    if (hover === t.to) add(t.to, { backgroundColor: 'var(--sq-dest-hover)' })
    else add(t.to, { backgroundImage: t.capture ? DEST_CAPTURE : DEST_EMPTY })
  }

  const pieceColorAt = (sq: string): 'w' | 'b' | undefined => chess?.get(sq as Square)?.color

  const onSquareClick = ({ square }: { square: string }) => {
    if (!onMove) return
    const turn = fen.split(' ')[1] as 'w' | 'b'
    if (selected && targets.some((t) => t.to === square)) {
      const piece = pieceColorAt(selected) ?? turn
      onMove(selected, square, piece)
      setSelected(null)
      return
    }
    setSelected(pieceColorAt(square) === turn ? square : null)
  }

  const badgePos = badge ? squarePos(badge.square, orientation) : undefined

  return (
    <div className="board-wrap">
      <Chessboard
        options={{
          id,
          position: fen,
          boardOrientation: orientation,
          allowDragging: !!onMove,
          arrowOptions: ARROW_OPTIONS(),
          squareStyles,
          darkSquareStyle: { backgroundColor: 'var(--board-dark)' },
          lightSquareStyle: { backgroundColor: 'var(--board-light)' },
          animationDurationInMs: 200,
          darkSquareNotationStyle: { color: 'var(--board-light)', fontWeight: 700 },
          lightSquareNotationStyle: { color: 'var(--board-dark)', fontWeight: 700 },
          onSquareClick,
          onMouseOverSquare: ({ square }) => setHover(square),
          onMouseOutSquare: () => setHover(null),
          onPieceDrag: onMove
            ? ({ square }) => {
                if (square && pieceColorAt(square) === fen.split(' ')[1]) setSelected(square)
              }
            : undefined,
          onPieceDrop: onMove
            ? ({ sourceSquare, targetSquare, piece }) => {
                setSelected(null)
                return targetSquare ? onMove(sourceSquare, targetSquare, piece.pieceType) : false
              }
            : undefined,
        }}
      />
      <BoardArrows arrows={arrows} orientation={orientation} />
      {badge && badgePos && (
        <span
          className="board-badge"
          style={{ left: `${badgePos.x + 12.5}%`, top: `${badgePos.y}%` }}
          key={`${badge.square}:${badge.cls}`}
          aria-hidden="true"
        >
          <ClsBadge cls={badge.cls} />
        </span>
      )}
    </div>
  )
}

/* ---------------- arrows ---------------- */

/** Centre of a square in board units (the board is 8 x 8, a8 top-left from White's side). */
function squareCentre(square: string, orientation: Color) {
  const p = squarePos(square, orientation)
  return p ? { x: p.x / 12.5 + 0.5, y: p.y / 12.5 + 0.5 } : undefined
}

const SHAFT = 0.2
const HEAD_W = 0.56
const HEAD_L = 0.44
/** the tip stops short of the target's centre, so the piece there stays readable */
const TIP_INSET = 0.14

/**
 * Engine and hint arrows, drawn by us rather than the board library: a round-capped shaft with a notched head,
 * knight moves bent into their L, a soft shadow so they read on light and dark squares alike.
 * Each arrow is one group, so its opacity applies once (no darker overlap where shaft meets head).
 */
function BoardArrows({ arrows, orientation }: { arrows: BoardArrow[]; orientation: Color }) {
  const uid = useId().replace(/:/g, '')
  const shapes = arrows.flatMap((a) => {
    const from = squareCentre(a.from, orientation)
    const to = squareCentre(a.to, orientation)
    if (!from || !to || a.from === a.to) return []
    const k = a.weight ?? 1
    const dx = to.x - from.x
    const dy = to.y - from.y
    const knight = (Math.abs(dx) === 1 && Math.abs(dy) === 2) || (Math.abs(dx) === 2 && Math.abs(dy) === 1)
    // a knight goes along its long leg first, then turns
    const corner = knight ? (Math.abs(dx) > Math.abs(dy) ? { x: to.x, y: from.y } : { x: from.x, y: to.y }) : undefined
    const base = corner ?? from
    const len = Math.hypot(to.x - base.x, to.y - base.y)
    const ux = (to.x - base.x) / len
    const uy = (to.y - base.y) / len
    const tip = { x: to.x - ux * TIP_INSET, y: to.y - uy * TIP_INSET }
    const hl = HEAD_L * k
    const hw = (HEAD_W * k) / 2
    const neck = { x: tip.x - ux * hl, y: tip.y - uy * hl }
    const notch = { x: neck.x + ux * hl * 0.22, y: neck.y + uy * hl * 0.22 }
    const end = { x: tip.x - ux * hl * 0.6, y: tip.y - uy * hl * 0.6 }
    const f = (n: number) => n.toFixed(3)
    const shaft = `M${f(from.x)} ${f(from.y)}${corner ? ` L${f(corner.x)} ${f(corner.y)}` : ''} L${f(end.x)} ${f(end.y)}`
    const head = [
      tip,
      { x: neck.x - uy * hw, y: neck.y + ux * hw },
      notch,
      { x: neck.x + uy * hw, y: neck.y - ux * hw },
    ]
      .map((p) => `${f(p.x)},${f(p.y)}`)
      .join(' ')
    return [{ key: `${a.from}${a.to}${a.color}`, a, k, from, shaft, head }]
  })
  if (!shapes.length) return null
  return (
    <svg className="board-arrows" viewBox="0 0 8 8" aria-hidden="true">
      <defs>
        <filter id={`arrow-shadow-${uid}`} x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="0.035" stdDeviation="0.04" />
        </filter>
      </defs>
      {shapes.map(({ key, a, k, from, shaft, head }) => (
        <g
          key={key}
          className="board-arrow"
          filter={`url(#arrow-shadow-${uid})`}
          style={{
            color: `var(${a.color})`,
            opacity: a.opacity ?? 1,
            transformOrigin: `${from.x}px ${from.y}px`,
          }}
        >
          <path d={shaft} strokeWidth={SHAFT * k} />
          <polygon points={head} />
        </g>
      ))}
    </svg>
  )
}

/** Top-left corner of a square, in % of the board. */
function squarePos(square: string, orientation: Color) {
  const f = FILES.indexOf(square[0])
  const r = Number(square[1]) - 1
  if (f < 0 || r < 0) return undefined
  const col = orientation === 'white' ? f : 7 - f
  const row = orientation === 'white' ? 7 - r : r
  return { x: col * 12.5, y: row * 12.5 }
}


/* ---------------- mini board ---------------- */

/** Reads the placement field of a FEN into 64 cells, a8..h1 row by row. No chess.js, no validation. */
function parsePlacement(fen: string): (string | null)[] {
  const cells: (string | null)[] = []
  for (const ch of (fen.split(' ')[0] ?? '').replace(/\//g, '')) {
    if (/\d/.test(ch)) for (let i = 0; i < Number(ch); i++) cells.push(null)
    else cells.push((ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase())
  }
  while (cells.length < 64) cells.push(null)
  return cells.slice(0, 64)
}

/**
 * A static, cheap thumbnail of a position: a CSS grid of 64 squares with the board's own piece set.
 * No engine, no drag, no animation, no chess.js; safe to render dozens on one screen.
 * Size it from its container (it fills the width and stays square) or pass `size` (any CSS length).
 */
export const MiniBoard = memo(function MiniBoard({
  fen,
  orientation = 'white',
  highlights = {},
  lastMove,
  badge,
  size,
  label,
  className = '',
}: {
  fen: string
  orientation?: Color
  /** square -> colour token, e.g. { e4: '--c-blunder' } */
  highlights?: Record<string, string>
  /** marks both squares of a move the Lichess way, as the big board does */
  lastMove?: { from: string; to: string }
  /** a move-class badge on one square, as on the big board */
  badge?: { square: string; cls: MoveClass }
  size?: number | string
  /** accessible name; defaults to "Chess position" */
  label?: string
  className?: string
}) {
  const cells = useMemo(() => parsePlacement(fen), [fen])
  const order = orientation === 'white' ? cells.map((_, i) => i) : cells.map((_, i) => 63 - i)
  const badgePos = badge ? squarePos(badge.square, orientation) : undefined
  const style: CSSProperties | undefined =
    size !== undefined ? { width: typeof size === 'number' ? `${size}px` : size } : undefined
  return (
    <div className={`mini-board ${className}`} style={style} role="img" aria-label={label ?? 'Chess position'}>
      {order.map((i) => {
        const sq = FILES[i % 8] + String(8 - Math.floor(i / 8))
        const dark = (Math.floor(i / 8) + (i % 8)) % 2 === 1
        const piece = cells[i]
        // an explicit highlight wins; otherwise the last move takes the big board's Lichess mark
        const tintTok = highlights[sq]
        const onLast = !!lastMove && (lastMove.from === sq || lastMove.to === sq)
        const mark = tintTok ? tint(tintTok, 48) : onLast ? 'var(--sq-last-move)' : undefined
        const Piece = piece ? defaultPieces[piece] : undefined
        return (
          <span
            key={sq}
            className={dark ? 'mb-sq d' : 'mb-sq'}
            style={mark ? { boxShadow: `inset 0 0 0 100vmax ${mark}` } : undefined}
          >
            {Piece && <Piece />}
          </span>
        )
      })}
      {badge && badgePos && (
        <span className="mb-badge" style={{ left: `${badgePos.x + 12.5}%`, top: `${badgePos.y}%` }} aria-hidden="true">
          <ClsBadge cls={badge.cls} />
        </span>
      )}
    </div>
  )
})
