Create `src/map-concurrent.js` (ES module, this package is `"type": "module"`) exporting

    export async function mapConcurrent(items, concurrency, mapper, options = {})

Behaviour:
- `items` is any iterable (arrays, Sets, generators). `mapper(item, index)` may return a
  value or a promise.
- Resolves to an array of results in the same order as the input.
- Never has more than `concurrency` mapper calls in flight at once, and keeps that many
  in flight while work remains.
- `concurrency` must be a positive integer or `Infinity`; otherwise reject with a RangeError
  without calling `mapper`.
- If any mapper call rejects or throws, reject with that error and start no further mapper
  calls. Calls already in flight may finish but their results are ignored.
- `options.signal` is an optional AbortSignal. If it is already aborted, reject with
  `signal.reason` without calling `mapper`. If it aborts while running, reject with
  `signal.reason` promptly and start no further mapper calls.
- Empty input resolves to `[]`.

No dependencies; Node's standard library only. Test with `node --test` if you add tests.
