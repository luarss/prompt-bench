# Contributing tasks from your daily work

The benchmark is only as relevant as its tasks. The most useful tasks are small, real coding
jobs you actually do, extracted from your own repos with anything sensitive removed.

## What makes a good task

- **Short.** One to three files, under ~200 lines of starting code, solvable by an agent in
  a few minutes. Many small tasks beat a few big ones: published studies suggest 100+ tasks
  are needed to resolve 10-point differences between prompts.
- **Real.** Take it from something you did recently: a bug you fixed, a small feature, a
  refactor, tests you wrote, a script you changed. Keep the shape of the original code.
- **Coding only.** No docs, emails or planning tasks for now.
- **Checkable.** Hidden tests decide correctness. They must be deterministic, run offline,
  finish in seconds and pin behaviour, not implementation details, so any correct solution
  passes.
- **Self-contained.** Standard library only (Python or Node for now), no network, no
  services, no secrets.

## Removing sensitive material (do all of these)

- [ ] Rename company, product, customer, people and internal service names.
- [ ] Replace URLs, hostnames, IPs, bucket/table names, IDs and email addresses with fakes.
- [ ] Remove credentials, tokens, keys and anything that looks like one, even if expired.
- [ ] Strip proprietary business logic you could not post publicly; keep the code's shape.
- [ ] No customer data, logs or real records, even as test fixtures.
- [ ] Read every file once more before opening the PR. This repo is public.

## Adding one

```bash
pnpm new-task <kebab-id> [python|node] [bugfix|feature|refactor|tests|greenfield]
```

This creates:

```
tasks/<id>/
  instruction.md   the request, phrased like a real ticket or chat message
  task.json        category and test command
  workspace/       the starting code the agent sees (include any visible tests)
  hidden_tests/    tests added only after the agent finishes
  reference/       your known-good solution, overlaid on workspace/ by validate
```

Then:

1. Put the sanitized starting code in `workspace/` and your solution in `reference/`.
2. Write `hidden_tests/` that fail on `workspace/` and pass with `reference/`.
3. Run `pnpm validate` until your task says `ok`, and `pnpm test`.
4. Optionally run `PROMPTBENCH_TASKS=<id> pnpm bench --repeat 1` to see a real agent attempt it.
5. Open a PR, and tick off the matching line in the tracking issue.

Refactor tasks are the exception to rule 2: their hidden tests pass on the starting code
too, because the point is to keep behaviour while improving the code.
