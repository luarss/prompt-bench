import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";

import { PROJECT_DIR } from "../lib/catalog.mjs";
import { renderReport } from "../scripts/compare.mjs";

const scratch = mkdtempSync(join(tmpdir(), "promptbench-e2e-"));

function writeFixturePrompts() {
  const promptsDir = join(scratch, "prompts");
  const files = {
    "baseline.md": "---\nauthor: control\n---\n",
    "be-terse.md": "---\nauthor: x\n---\nWrite terse code.",
    "goal.md": "---\ndelivery: user\n---\n/goal think first {{ not a var }}",
    "rewriter.md": "---\ndelivery: rewrite\n---\nRewrite boldly.",
  };
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(promptsDir, name), content, { flag: "w" });
  }
  return promptsDir;
}

function runBench(extraEnvironment, outputFile) {
  return spawnSync("node", ["scripts/bench.mjs", "-o", outputFile, "--repeat", "2", "--no-write"], {
    cwd: PROJECT_DIR,
    encoding: "utf8",
    env: {
      PROMPTFOO_CONFIG_DIR: join(scratch, "promptfoo-home"),
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      PROMPTBENCH_AGENT_PROVIDER: "file://test/fake-agent.mjs",
      PROMPTBENCH_NO_JUDGE: "1",
      PROMPTBENCH_TASKS: "ttl-cache",
      PROMPTBENCH_PROMPTS_DIR: join(scratch, "prompts"),
      PROMPTBENCH_ENV_FILE: join(scratch, "test.env"),
      PROMPTBENCH_OAUTH_TOKEN: "a-claude-token",
      CLAUDE_CODE_OAUTH_TOKEN: "other-account-token",
      ANTHROPIC_API_KEY: "sk-should-never-reach-claude",
      ANTHROPIC_BASE_URL: "https://example.invalid",
      CLAUDE_CONFIG_DIR: join(scratch, "user-claude-config"),
      ...extraEnvironment,
    },
  });
}

describe("end to end with a fake agent", () => {
  let rows;
  let report;

  before(() => {
    rmSync(join(scratch, "prompts"), { recursive: true, force: true });
    spawnSync("mkdir", ["-p", join(scratch, "prompts")]);
    writeFixturePrompts();
    writeFileSync(join(scratch, "test.env"), "");
    const outputFile = join(scratch, "solved.json");
    const result = runBench({ PROMPTBENCH_FAKE_SOLVE: "1" }, outputFile);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    rows = JSON.parse(readFileSync(outputFile, "utf8")).results.results;
    report = renderReport(rows, outputFile);
  });

  after(() => rmSync(scratch, { recursive: true, force: true }));

  test("runs every prompt, whatever its delivery", () => {
    const labels = [...new Set(rows.map((row) => row.prompt.label))].sort();
    assert.deepEqual(labels, ["baseline", "be-terse", "goal", "rewriter"]);
    assert.equal(rows.length, 8);
  });

  test("rewrite prompts rewrite read-only, then a fresh agent runs the rewritten task", () => {
    const row = rows.find((candidate) => candidate.prompt.label === "rewriter");
    const seen = JSON.parse(row.response.output);
    assert.match(seen.prompt, /^REWRITTEN with tools Read,Glob,Grep:\nCreate `ttl_cache.py`/);
    assert.equal(seen.systemPrompt, "");
    assert.equal(row.response.metadata.rewrittenPrompt, seen.prompt.trim());
    assert.equal(row.cost, 0.015);
    assert.equal(row.namedScores.correctness, 1);
  });

  test("reference solutions pass every hidden test", () => {
    for (const row of rows) assert.equal(row.namedScores.correctness, 1, row.gradingResult.reason);
  });

  test("system prompts are appended, user prompts are prepended, baseline gets neither", () => {
    const seen = (label) => JSON.parse(rows.find((row) => row.prompt.label === label).response.output);
    assert.equal(seen("be-terse").systemPrompt, "Write terse code.");
    assert.equal(seen("goal").systemPrompt, "");
    assert.match(seen("goal").prompt, /^\/goal think first {{ not a var }}\n\nCreate `ttl_cache.py`/);
    assert.equal(seen("baseline").systemPrompt, "");
    assert.match(seen("baseline").prompt, /^Create `ttl_cache.py`/);
  });

  test("agent sees only the benchmark token and an empty config dir", () => {
    for (const row of rows) {
      const seen = JSON.parse(row.response.output);
      assert.equal(seen.claudeToken, "a-claude-token");
      assert.deepEqual(seen.anthropicVariables, []);
      assert.match(seen.configDir, /promptbench-claude-config-/);
    }
  });

  test("report lists every prompt with deltas", () => {
    assert.match(report, /\| be-terse \| 2 \| 0 \| 100\.0 ± 0\.0 \| \+0\.0 \|/);
  });

  test("untouched workspaces fail the hidden tests", () => {
    const outputFile = join(scratch, "unsolved.json");
    const result = runBench({ PROMPTBENCH_FAKE_SOLVE: "0" }, outputFile);
    assert.notEqual(result.status, null);
    const unsolved = JSON.parse(readFileSync(outputFile, "utf8")).results.results;
    for (const row of unsolved) assert.equal(row.namedScores.correctness, 0);
  });

  test("refuses to run the real agent without a token", () => {
    const result = runBench(
      { PROMPTBENCH_AGENT_PROVIDER: "", PROMPTBENCH_OAUTH_TOKEN: "" },
      join(scratch, "never.json"),
    );
    assert.equal(result.status, 2);
    assert.match(result.stderr, /PROMPTBENCH_OAUTH_TOKEN is not set/);
  });
});
