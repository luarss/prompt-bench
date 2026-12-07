import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { TASKS_DIR } from "../lib/catalog.mjs";

const TASK_ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const TEST_COMMANDS = {
  python: "python3 {runners}/unittest_json.py {hidden}",
  node: "node {runners}/node_test_json.mjs {hidden}",
};

const INSTRUCTION_TEMPLATE = `Describe the task the way you would in a real ticket or chat message to a teammate.

State the observable behaviour that must hold (inputs, outputs, errors), not the implementation.
Name the files to change and how to run the visible tests, if any.
`;

const PYTHON_TEST_TEMPLATE = `import unittest


class TestBehaviour(unittest.TestCase):
    def test_replace_me(self):
        self.fail("write hidden tests that pin the required behaviour")


if __name__ == "__main__":
    unittest.main()
`;

const NODE_TEST_TEMPLATE = `import assert from "node:assert/strict";
import { test } from "node:test";

test("replace me", () => {
  assert.fail("write hidden tests that pin the required behaviour");
});
`;

function writeSkeleton(directory, language, category) {
  for (const folder of ["workspace", "hidden_tests", "reference"]) mkdirSync(join(directory, folder), { recursive: true });
  writeFileSync(join(directory, "instruction.md"), INSTRUCTION_TEMPLATE);
  writeFileSync(join(directory, "task.json"), `${JSON.stringify({ category, test_command: TEST_COMMANDS[language] }, null, 2)}\n`);
  const hiddenTestFile = language === "python" ? "test_behaviour.py" : "behaviour.test.mjs";
  writeFileSync(join(directory, "hidden_tests", hiddenTestFile), language === "python" ? PYTHON_TEST_TEMPLATE : NODE_TEST_TEMPLATE);
  writeFileSync(join(directory, "workspace", ".gitkeep"), "");
  writeFileSync(join(directory, "reference", ".gitkeep"), "");
}

function main() {
  const [taskId, language = "python", category = "bugfix"] = process.argv.slice(2);
  if (!taskId || !TASK_ID_PATTERN.test(taskId) || !(language in TEST_COMMANDS)) {
    console.error("usage: pnpm new-task <kebab-id> [python|node] [bugfix|feature|refactor|tests|greenfield]");
    return 2;
  }
  const directory = join(TASKS_DIR, taskId);
  if (existsSync(directory)) {
    console.error(`tasks/${taskId} already exists`);
    return 1;
  }
  writeSkeleton(directory, language, category);
  console.log(`created tasks/${taskId}: fill workspace/, hidden_tests/, reference/ and instruction.md, then pnpm validate`);
  return 0;
}

process.exit(main());
