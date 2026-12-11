import { BASELINE_PROMPT_ID, listFromEnv, loadPrompts, loadTasks } from "./lib/catalog.mjs";

const AGENT_MODEL = process.env.PROMPTBENCH_MODEL ?? "claude-sonnet-5-5";
const JUDGE_MODEL = process.env.PROMPTBENCH_JUDGE_MODEL ?? "claude-opus-5-5";
const AGENT_EFFORT = process.env.PROMPTBENCH_EFFORT || undefined;
const AGENT_PROVIDER = process.env.PROMPTBENCH_AGENT_PROVIDER || "anthropic:claude-agent-sdk";
const JUDGE_ENABLED = process.env.PROMPTBENCH_NO_JUDGE !== "1";
const MAX_BUDGET_USD = Number(process.env.PROMPTBENCH_MAX_BUDGET_USD ?? "2");
const TASK_PLACEHOLDER = "{{instruction}}";

const AGENT_TOOLS = ["Read", "Edit", "Write", "Glob", "Grep", "Bash"];
const AUTO_APPROVED_TOOLS = AGENT_TOOLS;

const JUDGE_RUBRIC = `You are a strict senior code reviewer. The current directory is one engineer's finished
submission for the task below. Read the code they wrote or changed and grade its quality.

<task>
{{instruction}}
</task>

Weigh equally: readability (names and structure make intent obvious), simplicity (no needless
abstraction, dead code or scope creep), correctness confidence (edge cases and failure modes look
handled), idiomatic use of the language and standard library, and maintainability (small focused
units, easy to change). Judge code quality only, not length or comment volume. Ignore whether
tests pass; that is measured separately.

Score from 0.0 to 1.0: 0.5 is acceptable professional work, 0.8 or more is code you would hold up
as an example. Pass if the score is at least 0.5.`;

function escapeTemplate(text) {
  return `{% raw %}${text}{% endraw %}`;
}

function warnAboutTemplateSyntax(prompt) {
  if (prompt.delivery === "system" && /{{|{%/.test(prompt.text)) {
    console.warn(`[prompt-bench] ${prompt.id}: contains template syntax; check the rendered system prompt`);
  }
}

function toPromptfooPrompt(prompt) {
  warnAboutTemplateSyntax(prompt);
  if (prompt.id === BASELINE_PROMPT_ID || !prompt.text) {
    return { label: prompt.id, raw: TASK_PLACEHOLDER };
  }
  if (prompt.delivery === "user") {
    return { label: prompt.id, raw: `${escapeTemplate(prompt.text)}\n\n${TASK_PLACEHOLDER}` };
  }
  if (prompt.delivery === "rewrite") {
    return { label: prompt.id, raw: TASK_PLACEHOLDER, config: { rewriter_prompt: prompt.text } };
  }
  return { label: prompt.id, raw: TASK_PLACEHOLDER, config: { append_system_prompt: prompt.text } };
}

function judgeAssertion() {
  return {
    type: "agent-rubric",
    metric: "quality",
    value: JUDGE_RUBRIC,
    threshold: 0.5,
    provider: {
      id: "anthropic:claude-agent-sdk",
      config: { model: JUDGE_MODEL, apiKeyRequired: false, persist_session: false },
    },
  };
}

function toTest(task) {
  const assertions = [{ type: "javascript", metric: "correctness", value: "file://graders/hidden-tests.mjs" }];
  if (JUDGE_ENABLED) assertions.push(judgeAssertion());
  return {
    description: task.id,
    vars: { task: task.id, instruction: task.instruction },
    metadata: { category: task.category },
    assert: assertions,
  };
}

const agentProvider = {
  id: "file://providers/agent.mjs",
  label: "claude-code",
  config: {
    inner_provider: AGENT_PROVIDER,
    model: AGENT_MODEL,
    ...(AGENT_EFFORT ? { effort: AGENT_EFFORT } : {}),
    working_dir: "tasks/{{task}}/workspace",
    copy_working_dir: "copy",
    tools: AGENT_TOOLS,
    custom_allowed_tools: AUTO_APPROVED_TOOLS,
    permission_mode: "dontAsk",
    max_budget_usd: MAX_BUDGET_USD,
    apiKeyRequired: false,
    persist_session: false,
  },
};

export default {
  description: "Do coding prompts from prompt experts improve the code Claude Code writes?",
  prompts: loadPrompts(undefined, listFromEnv("PROMPTBENCH_PROMPTS")).map(toPromptfooPrompt),
  providers: [agentProvider],
  tests: loadTasks(undefined, listFromEnv("PROMPTBENCH_TASKS")).map(toTest),
};
