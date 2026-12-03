// build-status helpers: roll individual job results up to one status, and format
// a build record for the Tollgate dashboard.

export function rollup(jobs) {
  if (!Array.isArray(jobs) || jobs.length === 0) return 'unknown';
  if (jobs.some((j) => j && j.ok === false)) return 'failing';
  if (jobs.every((j) => j && j.ok === true)) return 'passing';
  return 'unknown';
}

export function buildRecord({ project, jobs, commit }) {
  return {
    project: project || 'default',
    commit: commit || null,
    status: rollup(jobs),
    jobs: Array.isArray(jobs) ? jobs.length : 0,
  };
}
