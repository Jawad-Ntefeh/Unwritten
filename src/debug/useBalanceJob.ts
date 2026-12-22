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
  const [note, setNote] = useState<string | null>(null)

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

  /** Runs the job on the page itself, yielding between items; stops when cancelled. */
  const runOnPage = (job: BalanceJob) => {
    const pause = () =>
      new Promise<void>((res, rej) =>
        setTimeout(() => (current.current === job.id ? res() : rej(new Error('stopped'))), 0),
      )
    void runJob(job, onReply, pause)
  }

  const start = (input: JobInput) => {
    const job = { ...input, id: nextId.current++ } as BalanceJob
    current.current = job.id
    setError(null)
    setNote(null)
    setReply(null)
    setProgress({ done: 0, total: job.type === 'fights' ? job.fights : job.lives })
    stopWorker()
    let w: Worker
    try {
      w = new Worker(new URL('../balance/worker.ts', import.meta.url), { type: 'module' })
    } catch {
      setNote('Background workers are not available here; running on the page (slower).')
      runOnPage(job)
      return
    }
    w.onmessage = (e: MessageEvent<BalanceReply>) => onReply(e.data)
    // The worker can fail to load (a page left open across a new deploy asks for
    // a file that is gone; some browsers refuse module workers). Run on the page.
    const fallBack = (why: string) => {
      if (worker.current !== w || current.current !== job.id) return
      stopWorker()
      setNote(
        `The background worker could not run (${why}); running on the page instead (slower). ` +
          'If this keeps happening, reload the page.',
      )
      setProgress({ done: 0, total: job.type === 'fights' ? job.fights : job.lives })
      runOnPage(job)
    }
    w.onerror = (e) => {
      e.preventDefault()
      fallBack(e.message || 'it failed to load')
    }
    w.onmessageerror = () => fallBack('a message could not be read')
    w.postMessage(job)
    worker.current = w
  }

  const cancel = () => {
    stopWorker()
    current.current = 0
    setProgress(null)
  }

  return { start, cancel, progress, reply, error, note, running: progress !== null }
}
