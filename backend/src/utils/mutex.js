/**
 * Serialises write work. SQLite statements here share one connection, so a
 * multi-statement transaction (BEGIN ... COMMIT) must not interleave with
 * another write. Reads do not need the lock.
 */
let tail = Promise.resolve();

export function withWriteLock(work) {
  const result = tail.then(work);
  // Keep the chain alive even when `work` rejects.
  tail = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}
