import { BookOpen, Check, Star, ThumbsUp, X } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import type { MoveClass, Result } from '../lib/types'
import type { WDL } from '../lib/stats'
import { CLASS_META } from './helpers'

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
    <div className="stat">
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
    <div className="seg" role="group">
      {options.map((o) => (
        <button
          key={o.value}
          className={o.value === value ? 'on' : ''}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          type="button"
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>
}

