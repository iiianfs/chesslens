import { Chess } from 'chess.js'
import type { CSSProperties } from 'react'
import { useEffect, useState } from 'react'
import type { MoveClass } from '../lib/types'

/* Non-component exports shared by the components and pages. They live apart from the .tsx
 * component files so React fast refresh can hot-swap those files on their own. */

/* ---------------- router ---------------- */

export function useRoute(): { path: string[]; query: URLSearchParams } {
  const parse = () => {
    const raw = window.location.hash.replace(/^#\/?/, '')
    const [p, q] = raw.split('?')
    return { path: p ? p.split('/').map(decodeURIComponent) : [], query: new URLSearchParams(q ?? '') }
  }
  const [route, setRoute] = useState(parse)
  useEffect(() => {
    const on = () => {
      setRoute(parse())
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}

export const go = (to: string) => {
  window.location.hash = to
}

/* ---------------- move classes ---------------- */

export const CLASS_META: Record<MoveClass, { label: string; symbol: string; color: string }> = {
  brilliant: { label: 'Brilliant', symbol: '!!', color: 'var(--c-brilliant)' },
  great: { label: 'Great', symbol: '!', color: 'var(--c-great)' },
  best: { label: 'Best', symbol: '★', color: 'var(--c-best)' },
  excellent: { label: 'Excellent', symbol: '+', color: 'var(--c-excellent)' },
  good: { label: 'Good', symbol: '✓', color: 'var(--c-good)' },
  book: { label: 'Book', symbol: 'B', color: 'var(--c-book)' },
  inaccuracy: { label: 'Inaccuracy', symbol: '?!', color: 'var(--c-inaccuracy)' },
  mistake: { label: 'Mistake', symbol: '?', color: 'var(--c-mistake)' },
  miss: { label: 'Miss', symbol: '✕', color: 'var(--c-miss)' },
  blunder: { label: 'Blunder', symbol: '??', color: 'var(--c-blunder)' },
}

/** Display order, best to worst. */
export const CLASS_ORDER: MoveClass[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
]

/* ---------------- colour ---------------- */

/** Reads a colour token at runtime, for SVG attributes and canvas-like APIs that cannot take var(). */
export function tok(name: string): string {
  if (typeof document === 'undefined') return ''
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

/** A token mixed with transparency, usable in inline styles. */
export const tint = (token: string, pct: number) => `color-mix(in oklab, var(${token}) ${pct}%, transparent)`

export const squareHighlight = (token: string): CSSProperties => ({
  background: tint(token, 42),
})

export const accColor = (acc: number) =>
  acc >= 90 ? 'var(--c-best)' : acc >= 80 ? 'var(--c-excellent)' : acc >= 70 ? 'var(--c-inaccuracy)' : acc >= 60 ? 'var(--c-mistake)' : 'var(--c-blunder)'

/* ---------------- formatting ---------------- */

export const fmtPct = (x: number, digits = 0) => (Number.isFinite(x) ? `${x.toFixed(digits)}%` : '—')

export const fmtDate = (ms: number) =>
  new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' })

export const fmtEval = (cp: number, mate?: number) => {
  if (mate !== undefined) return `${mate > 0 ? '' : '-'}M${Math.abs(mate)}`
  const v = cp / 100
  return `${v > 0 ? '+' : ''}${v.toFixed(1)}`
}

export function uciToSan(fen: string, uci: string): string | undefined {
  try {
    const c = new Chess(fen)
    return c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san
  } catch {
    return undefined
  }
}
