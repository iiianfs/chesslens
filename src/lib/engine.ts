import { mateToCp } from './fetchers'
import type { Eval } from './types'

const ENGINE_URL = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`

interface Job {
  fen: string
  depth: number
  multipv: number
  /** called with the lines so far each time a depth completes */
  onUpdate?: (r: EngineResult) => void
  /** set when the search was stopped before reaching `depth` */
  stopped?: boolean
  resolve: (e: EngineResult) => void
  reject: (err: unknown) => void
}

/** A running (or queued) search: `result` settles at the target depth or when stopped. */
export interface Analysis {
  result: Promise<EngineResult>
  /** Stop the search; a queued one never starts. Safe to call more than once. */
  stop: () => void
}

export interface EngineLine {
  /** White's point of view */
  cp: number
  mate?: number
  pv: string[]
}

export interface EngineResult extends Eval {
  pv: string[]
  depth: number
  /** top lines, best first (only more than one when asked for with multipv) */
  lines: EngineLine[]
}

/** One Stockfish web worker, processing one position at a time. */
class EngineWorker {
  private worker: Worker
  private ready: Promise<void>
  private current: Job | null = null
  private lines: ({ cp: number; mate?: number; pv: string[]; depth: number } | undefined)[] = []
  private multipv = 1
  private listeners: ((line: string) => void)[] = []

  constructor(hashMb = 16) {
    this.worker = new Worker(ENGINE_URL)
    this.worker.onmessage = (ev) => this.onLine(String(ev.data))
    this.ready = new Promise((resolve) => {
      const onReady = (line: string) => {
        if (line === 'readyok') {
          this.listeners = this.listeners.filter((l) => l !== onReady)
          resolve()
        }
      }
      this.listeners.push(onReady)
    })
    this.send('uci')
    this.send(`setoption name Hash value ${hashMb}`)
    this.send('isready')
  }

  private send(cmd: string) {
    this.worker.postMessage(cmd)
  }

  private onLine(line: string) {
    for (const l of this.listeners) l(line)
    const job = this.current
    if (!job) return
    if (line.startsWith('info') && line.includes(' score ')) {
      if (line.includes('lowerbound') || line.includes('upperbound')) return
      const idx = Number(line.match(/ multipv (\d+)/)?.[1] ?? 1) - 1
      if (idx >= job.multipv) return
      const depth = Number(line.match(/ depth (\d+)/)?.[1] ?? 0)
      const cp = line.match(/ score cp (-?\d+)/)
      const mate = line.match(/ score mate (-?\d+)/)
      const pv = line.match(/ pv (.+)$/)?.[1].split(' ') ?? []
      // a new depth for line 1 means the previous depth is complete (covers positions with fewer moves than multipv)
      const prev = this.lines[0]
      if (job.onUpdate && idx === 0 && prev && depth > prev.depth) job.onUpdate(this.snapshot(job))
      if (cp) this.lines[idx] = { cp: Number(cp[1]), pv, depth }
      else if (mate) this.lines[idx] = { cp: mateToCp(Number(mate[1])), mate: Number(mate[1]), pv, depth }
      if (job.onUpdate && idx === job.multipv - 1) job.onUpdate(this.snapshot(job))
    } else if (line.startsWith('bestmove')) {
      const best = line.split(' ')[1]
      const r = this.snapshot(job, best && best !== '(none)' ? best : undefined)
      this.current = null
      this.lines = []
      job.onUpdate?.(r)
      job.resolve(r)
    }
  }

  /** The lines found so far, from White's point of view. */
  private snapshot(job: Job, bestmove?: string): EngineResult {
    const s = job.fen.split(' ')[1] === 'w' ? 1 : -1
    const found = this.lines.filter((l): l is NonNullable<typeof l> => !!l)
    const first = found[0] ?? { cp: 0, pv: [], depth: 0 }
    return {
      cp: first.cp * s,
      mate: first.mate !== undefined ? first.mate * s : undefined,
      best: bestmove ?? first.pv[0],
      pv: first.pv,
      depth: first.depth,
      lines: found.map((l) => ({ cp: l.cp * s, mate: l.mate !== undefined ? l.mate * s : undefined, pv: l.pv })),
    }
  }

  get busy() {
    return this.current !== null
  }

  /** Ask a running search to finish now; Stockfish still answers with `bestmove`, which settles the job. */
  stop(job: Job) {
    if (this.current === job) this.send('stop')
  }

  async run(job: Job) {
    this.current = job
    this.lines = []
    await this.ready
    if (job.stopped) {
      // stopped while the engine was still loading: search briefly so the usual bestmove path settles it
      this.send(`position fen ${job.fen}`)
      this.send('go depth 1')
      return
    }
    if (job.multipv !== this.multipv) {
      this.multipv = job.multipv
      this.send(`setoption name MultiPV value ${job.multipv}`)
    }
    this.send(`position fen ${job.fen}`)
    this.send(`go depth ${job.depth}`)
  }

  terminate() {
    this.worker.terminate()
  }
}

/** Pool of workers with a shared queue and a position cache. */
export class EnginePool {
  private workers: EngineWorker[] = []
  private queue: Job[] = []
  private cache = new Map<string, EngineResult>()

  constructor(size = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1)), hashMb = 16) {
    for (let i = 0; i < size; i++) this.workers.push(new EngineWorker(hashMb))
  }

  get size() {
    return this.workers.length
  }

  evaluate(fen: string, depth: number, multipv = 1): Promise<EngineResult> {
    return this.analyse(fen, depth, multipv).result
  }

  /**
   * Search `fen` to `depth`, calling `onUpdate` as each depth completes (best move first, refined as it goes).
   * Only results that reached `depth` are cached.
   */
  analyse(fen: string, depth: number, multipv = 1, onUpdate?: (r: EngineResult) => void): Analysis {
    const key = `${fen.split(' ').slice(0, 4).join(' ')}|${depth}|${multipv}`
    const hit = this.cache.get(key)
    if (hit) {
      onUpdate?.(hit)
      return { result: Promise.resolve(hit), stop: () => {} }
    }
    let job!: Job
    const result = new Promise<EngineResult>((resolve, reject) => {
      job = {
        fen,
        depth,
        multipv,
        onUpdate,
        resolve: (r) => {
          if (!job.stopped && r.depth >= depth) this.cache.set(key, r)
          resolve(r)
          this.pump()
        },
        reject,
      }
    })
    this.queue.push(job)
    this.pump()
    const stop = () => {
      if (job.stopped) return
      job.stopped = true
      const i = this.queue.indexOf(job)
      if (i >= 0) {
        this.queue.splice(i, 1)
        job.reject(new Error('cancelled'))
      } else for (const w of this.workers) w.stop(job)
    }
    return { result, stop }
  }

  private pump() {
    for (const w of this.workers) {
      if (!this.queue.length) return
      if (!w.busy) void w.run(this.queue.shift()!)
    }
  }

  clearQueue() {
    const pending = this.queue
    this.queue = []
    for (const j of pending) j.reject(new Error('cancelled'))
  }

  terminate() {
    this.clearQueue()
    for (const w of this.workers) w.terminate()
    this.workers = []
  }
}

let shared: EnginePool | null = null
export function getEngine(): EnginePool {
  if (!shared) shared = new EnginePool()
  return shared
}

/** A dedicated single worker for interactive use (review, puzzles) so it never waits on bulk analysis. */
let interactive: EnginePool | null = null
export function getInteractiveEngine(): EnginePool {
  if (!interactive) interactive = new EnginePool(1)
  return interactive
}

/** One worker just for the review board's live lines, so they never wait behind a game being analysed. */
let live: EnginePool | null = null
export function getLiveEngine(): EnginePool {
  if (!live) live = new EnginePool(1, 64)
  return live
}
