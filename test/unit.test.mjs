import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";

import { loadPrompts, loadTasks, splitFrontmatter } from "../lib/catalog.mjs";
import { parseNumstat, parseTestSummary } from "../lib/grading.mjs";
import { differenceOfMeans, isLikelyReal, meanAndStderr } from "../lib/stats.mjs";
import { buildChildEnvironment, describeTokenProblem, parseEnvFile } from "../scripts/bench.mjs";
import { renderReport, summarizeByPrompt } from "../scripts/compare.mjs";
import { checkPrompt } from "../scripts/validate.mjs";

function withTempDir(action) {
  const directory = mkdtempSync(join(tmpdir(), "promptbench-test-"));
  try {
    return action(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function writePrompts(directory, files) {
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(join(directory, name, ".."), { recursive: true });
    writeFileSync(join(directory, name), content);
  }
  return directory;
}

describe("catalog", () => {
  test("splits frontmatter", () => {
    const { metadata, body } = splitFrontmatter('---\nauthor: "@x"\nsource: https://a.b/c\n---\nHello\n');
    assert.deepEqual(metadata, { author: "@x", source: "https://a.b/c" });
    assert.equal(body, "Hello");
  });

  test("loads nested prompts, records group, ignores _ and dot files", () => {
    withTempDir((directory) => {
      writePrompts(directory, {
        "baseline.md": "",
        "_template.md": "ignored",
        "good/.gitkeep.md": "ignored",
        "good/terse.md": "---\ndelivery: user\n---\nBe terse.",
      });
      const prompts = loadPrompts(directory);
      assert.deepEqual(prompts.map((prompt) => prompt.id), ["baseline", "terse"]);
      assert.equal(prompts[1].metadata.group, "good");
      assert.equal(prompts[1].delivery, "user");
    });
  });

  test("selection always keeps baseline", () => {
    withTempDir((directory) => {
      writePrompts(directory, { "baseline.md": "", "a.md": "A", "b.md": "B" });
      const ids = loadPrompts(directory, ["b"]).map((prompt) => prompt.id).sort();
      assert.deepEqual(ids, ["b", "baseline"]);
    });
  });

  test("rejects missing baseline, duplicate ids and unknown delivery", () => {
    withTempDir((directory) => {
      writePrompts(directory, { "a.md": "A" });
      assert.throws(() => loadPrompts(directory), /baseline/);
      writePrompts(directory, { "baseline.md": "", "x/a.md": "dup" });
      assert.throws(() => loadPrompts(directory), /duplicate prompt id/);
    });
    withTempDir((directory) => {
      writePrompts(directory, { "baseline.md": "", "a.md": "---\ndelivery: carrier-pigeon\n---\nA" });
      assert.throws(() => loadPrompts(directory), /delivery must be one of/);
    });
  });

  test("prompt check requires provenance and rejects image-only prompts", () => {
    const complete = { author: "@a", source: "https://x.com/a/status/1", claim: "better code" };
    const prompt = (metadata, text) => ({ id: "p", metadata, text });
    assert.deepEqual(checkPrompt({ id: "baseline", metadata: {}, text: "" }), []);
    assert.deepEqual(checkPrompt(prompt(complete, "Be terse.")), []);
    assert.match(checkPrompt(prompt({ author: "@a" }, "Be terse.")).join(), /missing source, claim/);
    assert.match(checkPrompt(prompt(complete, "")).join(), /empty/);
    assert.match(checkPrompt(prompt(complete, "Tips ![Image](https://pbs.twimg.com/x.png)")).join(), /image links/);
  });

  test("bundled prompts pass the prompt check", () => {
    for (const bundled of loadPrompts()) assert.deepEqual(checkPrompt(bundled), [], bundled.id);
  });

  test("bundled tasks load with instruction, test command and hidden tests", () => {
    const tasks = loadTasks();
    assert.ok(tasks.length >= 4);
    for (const task of tasks) {
      assert.ok(task.instruction.length > 50, task.id);
      assert.match(task.testCommand, /{runners}.*{hidden}/);
    }
  });
});

describe("grading helpers", () => {
  test("parses numstat including binary files", () => {
    assert.deepEqual(parseNumstat("3\t1\ta.py\n-\t-\timg.png\n"), {
      files: ["a.py", "img.png"],
      linesAdded: 3,
      linesRemoved: 1,
    });
  });

  test("test summary uses the last JSON line", () => {
    const output = 'noise\n{"passed": 1, "total": 2}\nmore\n{"passed": 3, "total": 4}\n';
    assert.deepEqual(parseTestSummary(output), { passed: 3, total: 4 });
    assert.equal(parseTestSummary("FAILED\n"), null);
  });
});

describe("environment", () => {
  test("parses .env with quotes, exports, comments and token alias", () => {
    const parsed = parseEnvFile("# c\n\nexport A='one'\nB=\"two=2\"\nCLAUDE_CODE_OAUTH_TOKEN=tok\njunk\n");
    assert.deepEqual(parsed, { A: "one", B: "two=2", PROMPTBENCH_OAUTH_TOKEN: "tok" });
  });

  test("child env strips billing and routing variables and maps the benchmark token", () => {
    const parent = {
      PATH: "/bin",
      ANTHROPIC_API_KEY: "sk-nope",
      ANTHROPIC_BASE_URL: "https://example.invalid",
      CLAUDE_CODE_USE_BEDROCK: "1",
      CLAUDE_CODE_OAUTH_TOKEN: "other-account",
      CLAUDE_CONFIG_DIR: "/Users/me/.claude",
    };
    const environment = buildChildEnvironment(parent, { PROMPTBENCH_OAUTH_TOKEN: "a-claude" }, "/tmp/empty");
    assert.equal(environment.CLAUDE_CODE_OAUTH_TOKEN, "a-claude");
    assert.equal(environment.CLAUDE_CONFIG_DIR, "/tmp/empty");
    assert.equal(environment.PATH, "/bin");
    assert.deepEqual(Object.keys(environment).filter((name) => name.startsWith("ANTHROPIC_")), []);
    assert.equal(environment.CLAUDE_CODE_USE_BEDROCK, undefined);
    assert.equal(environment.PROMPTBENCH_OAUTH_TOKEN, undefined);
  });

  test("token check catches missing, wrapped, truncated and foreign tokens", () => {
    const complete = `sk-ant-oat01-${"a".repeat(95)}`;
    assert.equal(describeTokenProblem(complete), null);
    assert.match(describeTokenProblem(undefined), /is not set/);
    assert.match(describeTokenProblem(complete.slice(0, 63)), /only 63 characters/);
    assert.match(describeTokenProblem(`${complete.slice(0, 60)} ${complete.slice(60)}`), /whitespace/);
    assert.match(describeTokenProblem(`sk-ant-api03-${"a".repeat(95)}`), /should start with sk-ant-oat/);
  });

  test("shell variables win over the .env file", () => {
    const environment = buildChildEnvironment(
      { PROMPTBENCH_OAUTH_TOKEN: "from-shell" },
      { PROMPTBENCH_OAUTH_TOKEN: "from-file" },
      "/tmp/empty",
    );
    assert.equal(environment.CLAUDE_CODE_OAUTH_TOKEN, "from-shell");
  });
});

describe("statistics and report", () => {
  test("mean and standard error", () => {
    assert.deepEqual(meanAndStderr([]), { mean: null, stderr: null, count: 0 });
    assert.deepEqual(meanAndStderr([2]), { mean: 2, stderr: null, count: 1 });
    const stat = meanAndStderr([1, 3]);
    assert.equal(stat.mean, 2);
    assert.ok(Math.abs(stat.stderr - 1) < 1e-9);
  });

  test("difference of means flags only large effects", () => {
    const small = differenceOfMeans({ mean: 0.55, stderr: 0.05 }, { mean: 0.5, stderr: 0.05 });
    const large = differenceOfMeans({ mean: 0.9, stderr: 0.02 }, { mean: 0.5, stderr: 0.02 });
    assert.equal(isLikelyReal(small), false);
    assert.equal(isLikelyReal(large), true);
  });

  test("report ranks prompts and shows deltas against baseline", () => {
    const row = (prompt, task, correctness, quality) => ({
      prompt: { label: prompt },
      vars: { task },
      namedScores: { correctness, quality, lines_added: 10 },
      cost: 0.1,
      latencyMs: 1000,
    });
    const rows = [
      row("baseline", "t1", 0.5, 0.5),
      row("baseline", "t1", 0.5, 0.5),
      row("good", "t1", 1, 0.8),
      row("good", "t1", 1, 0.8),
    ];
    const summaries = summarizeByPrompt(rows);
    assert.equal(summaries.get("good").correctness.mean, 1);
    assert.equal(summaries.get("good").solved.mean, 1);
    const report = renderReport(rows, "results.json");
    assert.ok(report.indexOf("| good |") < report.indexOf("| baseline |"));
    assert.match(report, /\| good \| 2 \| 0 \| 100\.0 ± 0\.0 \| \*\*\+50\.0\*\* \|/);
    assert.match(report, /\| baseline \| 2 \| 0 \| 50\.0 ± 0\.0 \| - \|/);
  });
});
