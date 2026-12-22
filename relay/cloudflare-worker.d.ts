/** Types for the relay Worker, so tests can import it. */
declare const worker: { fetch(request: Request): Promise<Response> }
export default worker
