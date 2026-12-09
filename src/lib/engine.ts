import { mateToCp } from './fetchers'
import type { Eval } from './types'

const ENGINE_URL = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`

interface Job {
  fen: string
  depth: number
  multipv: number
  resolve: (e: EngineResult) => void
  reject: (err: unknown) => void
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

  constructor() {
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
    this.send('setoption name Hash value 16')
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
      if (cp) this.lines[idx] = { cp: Number(cp[1]), pv, depth }
      else if (mate) this.lines[idx] = { cp: mateToCp(Number(mate[1])), mate: Number(mate[1]), pv, depth }
    } else if (line.startsWith('bestmove')) {
      const best = line.split(' ')[1]
      const whiteToMove = job.fen.split(' ')[1] === 'w'
      const s = whiteToMove ? 1 : -1
      const found = this.lines.filter((l): l is NonNullable<typeof l> => !!l)
      const last = found[0] ?? { cp: 0, pv: [], depth: 0 }
      this.current = null
      this.lines = []
      job.resolve({
        cp: last.cp * s,
        mate: last.mate !== undefined ? last.mate * s : undefined,
        best: best && best !== '(none)' ? best : undefined,
        pv: last.pv,
        depth: last.depth,
        lines: found.map((l) => ({ cp: l.cp * s, mate: l.mate !== undefined ? l.mate * s : undefined, pv: l.pv })),
      })
    }
  }

  get busy() {
    return this.current !== null
  }

  async run(job: Job) {
    this.current = job
    this.lines = []
    await this.ready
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

  constructor(size = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1))) {
    for (let i = 0; i < size; i++) this.workers.push(new EngineWorker())
  }

  get size() {
    return this.workers.length
  }

  evaluate(fen: string, depth: number, multipv = 1): Promise<EngineResult> {
    const key = `${fen.split(' ').slice(0, 4).join(' ')}|${depth}|${multipv}`
    const hit = this.cache.get(key)
    if (hit) return Promise.resolve(hit)
    return new Promise<EngineResult>((resolve, reject) => {
      this.queue.push({
        fen,
        depth,
        multipv,
        resolve: (r) => {
          this.cache.set(key, r)
          resolve(r)
          this.pump()
        },
        reject,
      })
      this.pump()
    })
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
