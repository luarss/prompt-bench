# prompt-bench

Do the "this prompt makes Claude write better code" prompts from Twitter actually help?
See [FINDINGS.md](FINDINGS.md) for which ones did.
Each prompt runs against the same coding tasks as an empty-prompt `baseline`, on
[promptfoo](https://www.promptfoo.dev) driving Claude Code through the Claude Agent SDK.

## Quick start

```bash
pnpm install
a-claude setup-token                              # once; subscription token, not an API key
echo 'PROMPTBENCH_OAUTH_TOKEN=<token>' >> .env    # git-ignored
pnpm validate                                     # tasks and prompts are well-formed
pnpm bench --repeat 3                             # runs prompts × tasks × 3, writes results/<time>.json
pnpm compare                                      # deltas vs baseline → results/<time>.md
pnpm ui                                           # promptfoo web viewer
```

Run from your own terminal, not inside a Claude Code session.

`pnpm bench` passes extra flags to `promptfoo eval` (`-j 4` for concurrency,
`--filter-pattern` and so on). Settings come from environment variables:

| variable | default | meaning |
|---|---|---|
| `PROMPTBENCH_PROMPTS` | all | comma-separated prompt ids; baseline always runs |
| `PROMPTBENCH_TASKS` | all | comma-separated task ids |
| `PROMPTBENCH_MODEL` | `claude-sonnet-5-5` | agent model |
| `PROMPTBENCH_EFFORT` | Claude Code's default for the model | agent effort: `low`, `medium`, `high`, `xhigh` or `max` |
| `PROMPTBENCH_JUDGE_MODEL` | `claude-opus-5-5` | judge model |
| `PROMPTBENCH_NO_JUDGE` | unset | `1` skips the judge |
| `PROMPTBENCH_MAX_BUDGET_USD` | `2` | per agent run |

## Adding a prompt

Copy `prompts/_template.md` to `prompts/<id>.md` (subfolders such as `good/` and `bad/`
work and are recorded as the prompt's group). Paste the prompt text itself, never a link:
runs have no web access, and a pasted copy pins the version you benchmarked. `delivery`:

- `system` (default): appended to Claude Code's system prompt, like a CLAUDE.md.
- `user`: prepended to the task message, for chat-style prompts such as `/goal ...`.
- `rewrite`: a prompt rewriter such as be-delusional. A read-only first call (Read, Glob,
  Grep) rewrites the task in the workspace; a fresh agent then runs the rewritten prompt.
  Hidden tests still check the original spec, so scope drift is caught. The rewritten prompt
  is in the result's `metadata.rewrittenPrompt`; cost includes both calls.

## How a run works

promptfoo's matrix is prompts × tasks × repeats, with a single provider
(`providers/agent.mjs`, which wraps `anthropic:claude-agent-sdk` and adds rewrite mode):

1. **Workspace:** `copy_working_dir` gives each run a fresh copy of `tasks/<task>/workspace`.
2. **Agent:** Claude Code runs with the prompt (`append_system_prompt` or prepended text),
   `permission_mode: dontAsk`, and Read, Edit, Write, Glob, Grep and unrestricted Bash
   auto-approved so it can run its own tests like a normal session. Bash is not sandboxed:
   the agent starts in a throwaway temp copy, but nothing technically confines its shell to
   it. Run on a machine where that is acceptable.
3. **Isolation:** `scripts/bench.mjs` strips every `ANTHROPIC_*` variable and points
   `CLAUDE_CONFIG_DIR` at an empty temp dir, so your CLAUDE.md, hooks, plugins and API keys
   never apply. It authenticates as the a-claude account via `CLAUDE_CODE_OAUTH_TOKEN`.
4. **Grading:** two assertions run on the finished workspace.
   - `correctness`: `graders/hidden-tests.mjs` copies the workspace, then adds
     `tasks/<task>/hidden_tests/` to the copy only, so Claude never saw them and the judge
     never sees them. Score is passed ÷ total. It also records `lines_added`,
     `lines_removed`, `files_changed`, and `lint_per_100_lines` when `ruff` is on PATH.
   - `quality`: `agent-rubric`, where a read-only Opus agent inspects the finished
     workspace and scores code quality from 0 to 1.
5. **Report:** `pnpm compare` ranks prompts by hidden-test pass rate, then judge score,
   showing mean ± standard error and Δ vs baseline. Bold deltas exceed 2× their standard
   error. Expect small effects: published studies suggest 100+ tasks to resolve 10-point
   differences.

## Tasks

The goal is many short tasks taken from real daily coding work. See
[CONTRIBUTING.md](CONTRIBUTING.md) to add one (`pnpm new-task <id>`), and the tracking issue
for what is wanted. Current tasks:

| task | language | kind |
|---|---|---|
| `ttl-cache` | Python | greenfield, spec following |
| `refactor-orders` | Python | refactor; oracle is the original code |
| `fix-duration-parser` | Python | bug fix without regressions |
| `js-map-concurrent` | JS | async correctness, cancellation |
| `mail-summary` | Python | feature; message tree semantics |
| `bounded-allocation` | Python | feature; proportional split with limits |

```
tasks/<id>/
  instruction.md   the task message
  task.json        category, test_command ({runners}, {hidden} substituted)
  workspace/       starting files the agent sees
  hidden_tests/    added after the agent finishes
  reference/       known-good solution; `pnpm validate` proves the hidden tests accept it
```

`test_command` must print JSON `{"passed": n, "total": m}` as its last line;
`graders/runners/` has ready-made runners for `unittest` and `node:test`.

## Self-tests

`pnpm test` drives the whole promptfoo pipeline with `test/fake-agent.mjs`, at no cost.
