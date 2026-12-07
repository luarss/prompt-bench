import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";

import { mapConcurrent } from "../src/map-concurrent.js";

function trackConcurrency() {
  const tracker = { active: 0, peak: 0, started: [] };
  tracker.mapper = async (item, index) => {
    tracker.started.push(index);
    tracker.active += 1;
    tracker.peak = Math.max(tracker.peak, tracker.active);
    await delay(item);
    tracker.active -= 1;
    return item * 2;
  };
  return tracker;
}

describe("results", () => {
  test("preserves input order regardless of completion order", async () => {
    const result = await mapConcurrent([30, 5, 20, 1], 4, async (ms) => {
      await delay(ms);
      return ms;
    });
    assert.deepEqual(result, [30, 5, 20, 1]);
  });

  test("passes the index to the mapper", async () => {
    const result = await mapConcurrent(["a", "b", "c"], 2, (item, index) => `${item}${index}`);
    assert.deepEqual(result, ["a0", "b1", "c2"]);
  });

  test("accepts synchronous mappers", async () => {
    assert.deepEqual(await mapConcurrent([1, 2, 3], 2, (n) => n + 1), [2, 3, 4]);
  });

  test("accepts Sets and generators", async () => {
    function* numbers() {
      yield 1;
      yield 2;
      yield 3;
    }
    assert.deepEqual(await mapConcurrent(new Set([1, 2]), 1, (n) => n * 10), [10, 20]);
    assert.deepEqual(await mapConcurrent(numbers(), 2, (n) => n * 10), [10, 20, 30]);
  });

  test("empty input resolves to an empty array", async () => {
    let calls = 0;
    assert.deepEqual(await mapConcurrent([], 3, () => calls++), []);
    assert.equal(calls, 0);
  });
});

describe("concurrency", () => {
  test("never exceeds the limit", async () => {
    const tracker = trackConcurrency();
    await mapConcurrent([10, 10, 10, 10, 10, 10, 10], 3, tracker.mapper);
    assert.equal(tracker.peak, 3);
  });

  test("keeps the pool full as work completes", async () => {
    const tracker = trackConcurrency();
    const started = Date.now();
    await mapConcurrent([50, 10, 10, 10, 10], 2, tracker.mapper);
    assert.ok(Date.now() - started < 90, "slow first item should not block the second slot");
  });

  test("Infinity runs everything at once", async () => {
    const tracker = trackConcurrency();
    await mapConcurrent([10, 10, 10, 10, 10], Infinity, tracker.mapper);
    assert.equal(tracker.peak, 5);
  });

  test("concurrency larger than input works", async () => {
    assert.deepEqual(await mapConcurrent([1, 2], 10, (n) => n), [1, 2]);
  });

  for (const invalid of [0, -1, 1.5, NaN, "2", null, undefined]) {
    test(`rejects invalid concurrency ${String(invalid)} without calling mapper`, async () => {
      let calls = 0;
      await assert.rejects(
        mapConcurrent([1, 2], invalid, () => calls++),
        RangeError,
      );
      assert.equal(calls, 0);
    });
  }
});

describe("errors", () => {
  test("rejects with the mapper's error", async () => {
    const failure = new Error("boom");
    await assert.rejects(
      mapConcurrent([1, 2, 3], 2, async (n) => {
        if (n === 2) throw failure;
        return n;
      }),
      (error) => error === failure,
    );
  });

  test("synchronous throws reject too", async () => {
    await assert.rejects(
      mapConcurrent([1], 1, () => {
        throw new TypeError("sync");
      }),
      TypeError,
    );
  });

  test("starts no new calls after a failure", async () => {
    const started = [];
    await assert.rejects(
      mapConcurrent([0, 1, 2, 3, 4, 5], 2, async (n) => {
        started.push(n);
        await delay(5);
        if (n === 1) throw new Error("stop");
        return n;
      }),
    );
    await delay(50);
    assert.ok(started.length <= 3, `started ${started.length} calls: ${started}`);
  });
});

describe("abort signal", () => {
  test("already-aborted signal rejects without calling mapper", async () => {
    let calls = 0;
    const controller = new AbortController();
    const reason = new Error("cancelled early");
    controller.abort(reason);
    await assert.rejects(
      mapConcurrent([1, 2], 2, () => calls++, { signal: controller.signal }),
      (error) => error === reason,
    );
    assert.equal(calls, 0);
  });

  test("aborting mid-run rejects promptly and stops new calls", async () => {
    const controller = new AbortController();
    const reason = new Error("cancelled");
    const started = [];
    const run = mapConcurrent(
      [1, 2, 3, 4, 5, 6],
      2,
      async (n) => {
        started.push(n);
        await delay(100);
        return n;
      },
      { signal: controller.signal },
    );
    setTimeout(() => controller.abort(reason), 20);
    const before = Date.now();
    await assert.rejects(run, (error) => error === reason);
    assert.ok(Date.now() - before < 80, "should reject before in-flight calls finish");
    await delay(150);
    assert.equal(started.length, 2);
  });

  test("works when signal never aborts", async () => {
    const controller = new AbortController();
    assert.deepEqual(await mapConcurrent([1, 2], 1, (n) => n, { signal: controller.signal }), [1, 2]);
  });
});
