import { useEffect, useRef, useState } from 'react'
import type { BalanceJob, BalanceReply, FightsJob, LivesJob, PacingJob } from '../balance/messages'
import { runJob } from '../balance/runJob'

type JobInput = Omit<LivesJob, 'id'> | Omit<FightsJob, 'id'> | Omit<PacingJob, 'id'>

/** Runs balance jobs in a Web Worker (or, failing that, in small steps on the page). */
export function useBalanceJob() {
  const worker = useRef<Worker | null>(null)
  const nextId = useRef(1)
  const current = useRef(0)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [reply, setReply] = useState<BalanceReply | null>(null)
  const [error, setError] = useState<string | null>(null)

  const stopWorker = () => {
    worker.current?.terminate()
    worker.current = null
  }
  useEffect(() => stopWorker, [])

  const onReply = (r: BalanceReply) => {
    if (r.id !== current.current) return
    if (r.type === 'progress') setProgress({ done: r.done, total: r.total })
    else if (r.type === 'error') {
      setError(r.message)
      setProgress(null)
    } else {
      setReply(r)
      setProgress(null)
    }
  }

  const start = (input: JobInput) => {
    const job = { ...input, id: nextId.current++ } as BalanceJob
    current.current = job.id
    setError(null)
    setReply(null)
    setProgress({ done: 0, total: job.type === 'fights' ? job.fights : job.lives })
    stopWorker()
    try {
      const w = new Worker(new URL('../balance/worker.ts', import.meta.url), { type: 'module' })
      w.onmessage = (e: MessageEvent<BalanceReply>) => onReply(e.data)
      w.onerror = (e) => {
        setError(e.message || 'The worker failed.')
        setProgress(null)
      }
      w.postMessage(job)
      worker.current = w
    } catch {
      // No workers here: run on the page, yielding between items.
      void runJob(job, onReply, () => new Promise((res) => setTimeout(res, 0)))
    }
  }

  const cancel = () => {
    stopWorker()
    current.current = 0
    setProgress(null)
  }

  return { start, cancel, progress, reply, error, running: progress !== null }
}
