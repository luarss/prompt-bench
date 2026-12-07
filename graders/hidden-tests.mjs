import { loadTasks } from "../lib/catalog.mjs";
import { gradeWorkspace } from "../lib/grading.mjs";

function describeFailure(tests) {
  const failed = tests.failedTests.slice(0, 5).join(", ");
  return `hidden tests ${tests.passed}/${tests.total}${failed ? `; failing: ${failed}` : ""}`;
}

function namedScores(result) {
  const scores = {
    lines_added: result.diff.linesAdded,
    lines_removed: result.diff.linesRemoved,
    files_changed: result.diff.files.length,
  };
  if (result.lintViolations !== null && result.diff.linesAdded > 0) {
    scores.lint_per_100_lines = (100 * result.lintViolations) / result.diff.linesAdded;
  }
  return scores;
}

export default async function gradeHiddenTests(output, context) {
  const task = loadTasks(undefined, [context.vars.task])[0];
  const finishedDir = context.metadata?.workingDir;
  if (!task) return { pass: false, score: 0, reason: `unknown task ${context.vars.task}` };
  if (!finishedDir) return { pass: false, score: 0, reason: "provider returned no workingDir; is copy_working_dir set?" };
  const result = await gradeWorkspace(task, finishedDir);
  const passRate = result.tests.total > 0 ? result.tests.passed / result.tests.total : 0;
  return {
    pass: result.tests.total > 0 && result.tests.passed === result.tests.total,
    score: passRate,
    reason: describeFailure(result.tests),
    namedScores: namedScores(result),
  };
}
