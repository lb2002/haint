/**
 * Batch transform steps for Mapleflow ingestion jobs.
 *
 * A pipeline is an ordered list of pure step functions. Each step receives a
 * record and returns a new record; a step returning null drops the record.
 */

export function pipeline(steps = []) {
  if (!Array.isArray(steps)) {
    throw new TypeError('steps must be an array');
  }
  return function run(records = []) {
    const out = [];
    for (const record of records) {
      let current = record;
      for (const step of steps) {
        current = step(current);
        if (current === null || current === undefined) break;
      }
      if (current !== null && current !== undefined) out.push(current);
    }
    return out;
  };
}

export function renameField(from, to) {
  return (record) => {
    if (!(from in record)) return record;
    const { [from]: value, ...rest } = record;
    return { ...rest, [to]: value };
  };
}

export function dropWhere(predicate) {
  if (typeof predicate !== 'function') {
    throw new TypeError('predicate must be a function');
  }
  return (record) => (predicate(record) ? null : record);
}
