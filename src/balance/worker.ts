/// <reference lib="webworker" />
import type { BalanceJob } from './messages'
import { runJob } from './runJob'

/** Runs balance simulations off the main thread, so the page stays responsive. */
const scope = self as unknown as DedicatedWorkerGlobalScope
scope.onmessage = (event: MessageEvent<BalanceJob>) => {
  void runJob(event.data, (reply) => scope.postMessage(reply))
}
