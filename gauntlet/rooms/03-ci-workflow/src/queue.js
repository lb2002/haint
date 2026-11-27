/**
 * stembolt-queue – an in-memory job queue with retry and backoff.
 *
 * The queue holds jobs in FIFO order. A failed job is re-enqueued with an
 * exponential backoff delay until it reaches maxAttempts.
 */

export function createQueue({ maxAttempts = 3, baseDelayMs = 100 } = {}) {
  const jobs = [];
  let seq = 0;

  function enqueue(payload) {
    const job = { id: ++seq, payload, attempts: 0, status: 'pending' };
    jobs.push(job);
    return job.id;
  }

  function backoffFor(attempts) {
    return baseDelayMs * 2 ** (attempts - 1);
  }

  function markFailed(job) {
    job.attempts += 1;
    if (job.attempts >= maxAttempts) {
      job.status = 'dead';
      return { retry: false, delayMs: 0 };
    }
    job.status = 'pending';
    return { retry: true, delayMs: backoffFor(job.attempts) };
  }

  function next() {
    return jobs.find((j) => j.status === 'pending') ?? null;
  }

  return {
    enqueue,
    next,
    markFailed,
    backoffFor,
    size: () => jobs.filter((j) => j.status !== 'dead').length,
    all: () => jobs.slice(),
  };
}
