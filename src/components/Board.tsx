import { Chess, type Square } from 'chess.js'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Chessboard, defaultArrowOptions } from 'react-chessboard'
import type { Color, MoveClass } from '../lib/types'
import { ClsBadge, tint, tok } from './ui'

export interface BoardArrow {
  from: string
  to: string
  /** a colour token name such as --arrow-green, resolved at render */
  color: string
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
    default: tok('--arrow-green'),
    shift: tok('--arrow-red'),
    ctrl: tok('--arrow-red'),
    alt: tok('--arrow-blue'),
    meta: tok('--arrow-yellow'),
  },
  opacity: 1,
  activeOpacity: 0.9,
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
  useEffect(() => setSelected(null), [fen])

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
          arrows: arrows.map((a) => ({ startSquare: a.from, endSquare: a.to, color: tok(a.color) || a.color })),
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

/** Top-left corner of a square, in % of the board. */
function squarePos(square: string, orientation: Color) {
  const f = FILES.indexOf(square[0])
  const r = Number(square[1]) - 1
  if (f < 0 || r < 0) return undefined
  const col = orientation === 'white' ? f : 7 - f
  const row = orientation === 'white' ? 7 - r : r
  return { x: col * 12.5, y: row * 12.5 }
}

export const squareHighlight = (token: string): CSSProperties => ({
  background: tint(token, 42),
})
