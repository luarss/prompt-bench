import { execFile } from "node:child_process";
import { cp, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import { PROJECT_DIR } from "./catalog.mjs";

const run = promisify(execFile);
const RUNNERS_DIR = join(PROJECT_DIR, "graders", "runners");
const HIDDEN_TESTS_NAME = "_hidden_tests";
const TEST_TIMEOUT_MS = 300_000;
const RUFF_RULES = "E,F,W,B,C90,SIM,PL,UP,RET";
const GENERATED_CACHE_DIRS = new Set(["__pycache__", ".pytest_cache", ".ruff_cache", ".mypy_cache"]);

async function runAllowingFailure(command, args, options) {
  try {
    return await run(command, args, { maxBuffer: 32 * 1024 * 1024, ...options });
  } catch (error) {
    if (error.killed) return { stdout: error.stdout ?? "", stderr: `killed after timeout: ${command}`, exitCode: null };
    if (typeof error.code !== "number") throw error;
    return { stdout: error.stdout, stderr: error.stderr, exitCode: error.code };
  }
}

export function parseNumstat(numstat) {
  const summary = { files: [], linesAdded: 0, linesRemoved: 0 };
  for (const line of numstat.split("\n").filter(Boolean)) {
    const [added, removed, ...pathParts] = line.split("\t");
    summary.files.push(pathParts.join("\t"));
    if (added !== "-") {
      summary.linesAdded += Number(added);
      summary.linesRemoved += Number(removed);
    }
  }
  return summary;
}

export async function diffAgainstStart(startDir, finishedDir) {
  const { stdout } = await runAllowingFailure(
    "git",
    ["diff", "--no-index", "--numstat", "--", startDir, finishedDir],
    {},
  );
  return parseNumstat(stdout);
}

export async function diffPatch(startDir, finishedDir) {
  const { stdout } = await runAllowingFailure("git", ["diff", "--no-index", "--", startDir, finishedDir], {});
  return stdout;
}

export function parseTestSummary(stdout) {
  const lines = stdout.trim().split("\n").reverse();
  for (const line of lines) {
    try {
      const summary = JSON.parse(line);
      if (summary && typeof summary.passed === "number" && typeof summary.total === "number") return summary;
    } catch {
      continue;
    }
  }
  return null;
}

export async function countLintViolations(workspace) {
  const ruffArguments = ["check", "--isolated", "--select", RUFF_RULES, "--output-format", "json", "."];
  try {
    const { stdout } = await runAllowingFailure("ruff", ruffArguments, { cwd: workspace });
    return JSON.parse(stdout || "[]").length;
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

export async function runHiddenTests(task, workspace) {
  await cp(task.hiddenTestsDir, join(workspace, HIDDEN_TESTS_NAME), { recursive: true });
  const [command, ...args] = task.testCommand
    .replaceAll("{runners}", RUNNERS_DIR)
    .replaceAll("{hidden}", HIDDEN_TESTS_NAME)
    .split(/\s+/);
  const { stdout, stderr } = await runAllowingFailure(command, args, { cwd: workspace, timeout: TEST_TIMEOUT_MS });
  const summary = parseTestSummary(stdout);
  if (summary === null) return { passed: 0, total: 0, failedTests: ["unparseable test output"], log: stdout + stderr };
  return { passed: summary.passed, total: summary.total, failedTests: summary.failed_tests ?? [], log: stderr };
}

export async function withScratchCopy(sourceDir, action) {
  const scratch = await mkdtemp(join(tmpdir(), "promptbench-grade-"));
  const copy = join(scratch, "workspace");
  try {
    await cp(sourceDir, copy, { recursive: true });
    return await action(copy);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

async function removeGeneratedCaches(directory) {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  const caches = entries
    .filter((entry) => entry.isDirectory() && GENERATED_CACHE_DIRS.has(entry.name))
    .map((entry) => join(entry.parentPath, entry.name));
  for (const cache of caches) await rm(cache, { recursive: true, force: true });
}

export async function gradeWorkspace(task, finishedDir) {
  return withScratchCopy(finishedDir, async (copy) => {
    await removeGeneratedCaches(copy);
    const diff = await diffAgainstStart(task.workspaceDir, copy);
    const lintViolations = await countLintViolations(copy);
    const tests = await runHiddenTests(task, copy);
    return { diff, lintViolations, tests };
  });
}
