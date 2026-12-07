import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { run } from "node:test";

function findTestFiles(directory) {
  return readdirSync(directory, { recursive: true })
    .filter((name) => /\.test\.(m?js|cjs)$/.test(name))
    .map((name) => resolve(join(directory, name)));
}

async function runSuite(files) {
  const summary = { passed: 0, total: 0, failed_tests: [] };
  for await (const event of run({ files, concurrency: 1, timeout: 60_000 })) {
    const isLeaf = event.data?.details?.type !== "suite";
    if (event.type === "test:pass" && isLeaf && !event.data.skip && !event.data.todo) {
      summary.passed += 1;
      summary.total += 1;
    }
    if (event.type === "test:fail" && isLeaf) {
      summary.total += 1;
      summary.failed_tests.push(event.data.name);
      process.stderr.write(`FAIL ${event.data.name}: ${event.data.details?.error?.message ?? ""}\n`);
    }
  }
  return summary;
}

const testsDirectory = process.argv[2];
const summary = await runSuite(findTestFiles(testsDirectory));
console.log(JSON.stringify(summary));
