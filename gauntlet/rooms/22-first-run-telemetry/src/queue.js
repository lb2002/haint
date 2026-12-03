// tiny retry/backoff helpers for the Driftwood work queue.

// exponential backoff with a 30s ceiling: 200, 400, 800, 1600, ...
export function nextDelay(attempt) {
  if (!Number.isInteger(attempt) || attempt < 1) {
    throw new RangeError('attempt must be a positive integer');
  }
  return Math.min(100 * 2 ** attempt, 30_000);
}

export function makeQueue() {
  const jobs = [];
  return {
    enqueue(job) { jobs.push({ job, attempts: 0 }); return jobs.length; },
    size() { return jobs.length; },
    take() { return jobs.shift() || null; },
  };
}
