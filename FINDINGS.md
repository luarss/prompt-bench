# Findings

What each benchmarked prompt did against the empty `baseline` prompt. These are observations from
specific runs, not recommendations: a new model, Claude Code version or task set can change them.
Raw results stay local in `results/` (git-ignored); this file keeps the conclusions.

A prompt **helps** when a delta is bold in `pnpm compare` (larger than 2× its standard error) and
**has no detectable effect** otherwise.

## 2026-12-16

Agent `claude-sonnet-5-5` at Claude Code's default effort, judge `claude-opus-5-5`.
6 tasks × 3 repeats = 18 runs per prompt. Hidden tests passed 100% for every prompt including
baseline, so this run measures code quality (judge score) only, not correctness.

| prompt | verdict | Δ judge (0-1) | +LOC | $/run | sec/run |
| --- | --- | --- | --- | --- | --- |
| `vineerpasam_2128536866387636702` | helps | **+0.06** | 83 | 0.063 | 21 |
| `poteto_2126754224843473374` | helps, at 6× cost | **+0.04** | 470 | 0.309 | 298 |
| `khazix0918_2126324185626734795` | no detectable effect | +0.04 | 1028 | 0.352 | 120 |
| `baseline` | control (judge 0.67) | - | 79 | 0.048 | 18 |

- `vineerpasam` raised judge scores with changes the same size as baseline and about 1.3× its cost.
- `poteto` (be-delusional) raised judge scores, but added 6× the code and took 16× as long.
- `khazix` rewrote 13× more code than baseline on small tasks; its judge gain is within noise.
- Three prompts were compared, so one "helps" verdict may be chance. Rerun with more repeats or
  tasks before relying on a +0.04 to +0.06 difference.
