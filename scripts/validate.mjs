import { cpSync } from "node:fs";

import { BASELINE_PROMPT_ID, loadPrompts, loadTasks } from "../lib/catalog.mjs";
import { runHiddenTests, withScratchCopy } from "../lib/grading.mjs";

async function passRate(task, overlayReference) {
  return withScratchCopy(task.workspaceDir, async (workspace) => {
    if (overlayReference) cpSync(task.referenceDir, workspace, { recursive: true });
    const tests = await runHiddenTests(task, workspace);
    return tests.total > 0 ? tests.passed / tests.total : 0;
  });
}

export async function checkTask(task) {
  const problems = [];
  if ((await passRate(task, false)) === 1 && task.category !== "refactor") {
    problems.push("hidden tests already pass on the untouched workspace");
  }
  const referenceRate = await passRate(task, true);
  if (referenceRate !== 1) problems.push(`reference solution passes only ${(referenceRate * 100).toFixed(0)}%`);
  return problems;
}

const REQUIRED_PROMPT_FIELDS = ["author", "source", "claim"];
const MARKDOWN_IMAGE = /!\[[^\]]*\]\([^)]*\)/;

export function checkPrompt(prompt) {
  if (prompt.id === BASELINE_PROMPT_ID) return [];
  const problems = [];
  const missingFields = REQUIRED_PROMPT_FIELDS.filter((field) => !prompt.metadata[field]);
  if (missingFields.length > 0) problems.push(`frontmatter is missing ${missingFields.join(", ")}`);
  if (!prompt.text) problems.push("prompt text is empty");
  if (MARKDOWN_IMAGE.test(prompt.text)) {
    problems.push("contains image links, which the agent cannot see; transcribe them as text");
  }
  return problems;
}

async function main() {
  let failures = 0;
  for (const task of loadTasks()) {
    const problems = await checkTask(task);
    console.log(`${task.id}: ${problems.length === 0 ? "ok" : `FAIL: ${problems.join("; ")}`}`);
    failures += problems.length > 0 ? 1 : 0;
  }
  const prompts = loadPrompts();
  for (const prompt of prompts) {
    const problems = checkPrompt(prompt);
    const status = problems.length === 0 ? `delivery=${prompt.delivery}` : `FAIL: ${problems.join("; ")}`;
    console.log(`prompt ${prompt.id}: ${status}`);
    failures += problems.length > 0 ? 1 : 0;
  }
  return failures === 0 ? 0 : 1;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exit(await main());
