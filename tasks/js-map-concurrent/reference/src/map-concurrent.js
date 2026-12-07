function assertValidConcurrency(concurrency) {
  const isPositiveInteger = Number.isInteger(concurrency) && concurrency > 0;
  if (!isPositiveInteger && concurrency !== Infinity) {
    throw new RangeError(`concurrency must be a positive integer or Infinity, got ${concurrency}`);
  }
}

function abortPromise(signal) {
  if (!signal) return { promise: new Promise(() => {}), dispose: () => {} };
  let onAbort;
  const promise = new Promise((_, reject) => {
    onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
  });
  promise.catch(() => {});
  return { promise, dispose: () => signal.removeEventListener("abort", onAbort) };
}

export async function mapConcurrent(items, concurrency, mapper, options = {}) {
  assertValidConcurrency(concurrency);
  const { signal } = options;
  signal?.throwIfAborted();

  const iterator = items[Symbol.iterator]();
  const results = [];
  let nextIndex = 0;
  let stopped = false;

  const takeNext = () => {
    if (stopped) return null;
    const step = iterator.next();
    return step.done ? null : { item: step.value, index: nextIndex++ };
  };

  const worker = async () => {
    try {
      for (let job = takeNext(); job; job = takeNext()) {
        results[job.index] = await mapper(job.item, job.index);
      }
    } catch (error) {
      stopped = true;
      throw error;
    }
  };

  const workers = [];
  while (workers.length < concurrency && workers.length === nextIndex) {
    workers.push(worker());
  }
  const allDone = Promise.all(workers);
  allDone.catch(() => {});

  const abortion = abortPromise(signal);
  try {
    await Promise.race([allDone, abortion.promise]);
  } finally {
    stopped = true;
    abortion.dispose();
  }
  return results;
}
