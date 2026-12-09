import { BookOpen, Check, Star, ThumbsUp, X } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { useEffect, useState } from 'react'
import type { MoveClass, Result } from '../lib/types'
import type { WDL } from '../lib/stats'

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

/* ---------------- primitives ---------------- */

export function Card({
  title,
  hint,
  children,
  className = '',
  action,
}: {
  title?: ReactNode
  hint?: ReactNode
  children: ReactNode
  className?: string
  action?: ReactNode
}) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <h3 className="card-title">
          <span>
            {title} {hint && <span className="hint">{hint}</span>}
          </span>
          {action}
        </h3>
      )}
      {children}
    </section>
  )
}

export function Stat({
  label,
  value,
  sub,
  icon,
}: {
  label: ReactNode
  value: ReactNode
  sub?: ReactNode
  icon?: ReactNode
}) {
  return (
    <div className="card">
      <div className="stat-label">
        {icon}
        {label}
      </div>
      <div className="stat-value">{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  )
}

export function WDLBar({ w, height = 8 }: { w: Pick<WDL, 'wins' | 'draws' | 'losses' | 'games'>; height?: number }) {
  const t = Math.max(1, w.games)
  return (
    <div className="wdl" style={{ height }} title={`${w.wins} wins, ${w.draws} draws, ${w.losses} losses`}>
      <div style={{ width: `${(w.wins / t) * 100}%`, background: 'var(--win)' }} />
      <div style={{ width: `${(w.draws / t) * 100}%`, background: 'var(--draw)', opacity: 0.6 }} />
      <div style={{ width: `${(w.losses / t) * 100}%`, background: 'var(--loss)' }} />
    </div>
  )
}

export function Res({ r }: { r: Result }) {
  return <span className={`res ${r}`}>{r === 'win' ? 'W' : r === 'loss' ? 'L' : '½'}</span>
}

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

function ClsGlyph({ cls }: { cls: MoveClass }) {
  // icons fill a share of the badge through CSS, so one size works at every scale
  const s = 24
  switch (cls) {
    case 'best':
      return <Star size={s} strokeWidth={2.6} fill="currentColor" />
    case 'excellent':
      return <ThumbsUp size={s} strokeWidth={2.6} />
    case 'good':
      return <Check size={s} strokeWidth={3} />
    case 'book':
      return <BookOpen size={s} strokeWidth={2.6} />
    case 'miss':
      return <X size={s} strokeWidth={3} />
    default:
      return <>{CLASS_META[cls].symbol}</>
  }
}

/** A move-class badge. Pass `size` in px, or leave it out and size it from CSS (the board does). */
export function ClsBadge({ cls, size }: { cls: MoveClass; size?: number }) {
  const m = CLASS_META[cls]
  const two = m.symbol.length > 1 && !['best', 'excellent', 'good', 'book', 'miss'].includes(cls)
  return (
    <span
      className={`cls cls-${cls} ${two ? 'two' : ''}`}
      title={m.label}
      aria-label={m.label}
      role="img"
      style={size ? ({ '--cls-size': `${size}px` } as CSSProperties) : undefined}
    >
      <ClsGlyph cls={cls} />
    </span>
  )
}

/** Reads a colour token at runtime, for SVG attributes and canvas-like APIs that cannot take var(). */
export function tok(name: string): string {
  if (typeof document === 'undefined') return ''
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

/** A token mixed with transparency, usable in inline styles. */
export const tint = (token: string, pct: number) => `color-mix(in oklab, var(${token}) ${pct}%, transparent)`

export function ChartTip({
  active,
  label,
  rows,
}: {
  active?: boolean
  label?: ReactNode
  rows: { name: string; value: ReactNode; color?: string }[]
}) {
  if (!active) return null
  return (
    <div className="tt">
      {label && <div style={{ fontWeight: 600, marginBottom: 4 }}>{label}</div>}
      {rows.map((r) => (
        <div key={r.name} className="row" style={{ gap: 6 }}>
          {r.color && <span className="dot" style={{ background: r.color, width: 7, height: 7 }} />}
          <span className="muted">{r.name}</span>
          <span className="num" style={{ marginLeft: 'auto', paddingLeft: 12 }}>
            {r.value}
          </span>
        </div>
      ))}
    </div>
  )
}

export function Seg<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: { value: T; label: ReactNode }[]
  onChange: (v: T) => void
}) {
  return (
    <div className="seg">
      {options.map((o) => (
        <button key={o.value} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)} type="button">
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>
}

export const fmtPct = (x: number, digits = 0) => (Number.isFinite(x) ? `${x.toFixed(digits)}%` : '—')

export const fmtDate = (ms: number) =>
  new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' })

export const fmtEval = (cp: number, mate?: number) => {
  if (mate !== undefined) return `${mate > 0 ? '' : '-'}M${Math.abs(mate)}`
  const v = cp / 100
  return `${v > 0 ? '+' : ''}${v.toFixed(1)}`
}

export const accColor = (acc: number) =>
  acc >= 90 ? 'var(--c-best)' : acc >= 80 ? 'var(--c-excellent)' : acc >= 70 ? 'var(--c-inaccuracy)' : acc >= 60 ? 'var(--c-mistake)' : 'var(--c-blunder)'
