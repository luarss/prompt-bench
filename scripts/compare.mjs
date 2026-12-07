import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { BASELINE_PROMPT_ID, PROJECT_DIR } from "../lib/catalog.mjs";
import { differenceOfMeans, isLikelyReal, meanAndStderr } from "../lib/stats.mjs";

const METRICS = [
  { key: "correctness", label: "hidden tests %", scale: 100, digits: 1, extract: (row) => row.namedScores?.correctness },
  { key: "solved", label: "solved %", scale: 100, digits: 0, extract: (row) => solvedValue(row) },
  { key: "quality", label: "judge (0-1)", scale: 1, digits: 2, extract: (row) => row.namedScores?.quality },
  { key: "lines_added", label: "+LOC", scale: 1, digits: 0, extract: (row) => row.namedScores?.lines_added },
  { key: "cost", label: "$/run", scale: 1, digits: 3, extract: (row) => row.cost },
  { key: "seconds", label: "sec/run", scale: 1, digits: 0, extract: (row) => secondsValue(row) },
];
const DELTA_METRICS = new Set(["correctness", "quality"]);

function solvedValue(row) {
  const correctness = row.namedScores?.correctness;
  return correctness === undefined ? undefined : Number(correctness === 1);
}

function secondsValue(row) {
  return typeof row.latencyMs === "number" ? row.latencyMs / 1000 : undefined;
}

export function loadRows(resultsFile) {
  return JSON.parse(readFileSync(resultsFile, "utf8")).results.results;
}

function groupBy(rows, keyOf) {
  const groups = new Map();
  for (const row of rows) {
    const key = keyOf(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return groups;
}

function finiteValues(rows, extract) {
  return rows.map(extract).filter((value) => typeof value === "number" && Number.isFinite(value));
}

export function summarize(rows) {
  const summary = { runs: rows.length, errors: rows.filter((row) => row.error && !row.gradingResult).length };
  for (const metric of METRICS) summary[metric.key] = meanAndStderr(finiteValues(rows, metric.extract));
  return summary;
}

export function summarizeByPrompt(rows) {
  const summaries = new Map();
  for (const [label, group] of groupBy(rows, (row) => row.prompt.label)) summaries.set(label, summarize(group));
  return summaries;
}

function formatStat(stat, metric) {
  if (stat.mean === null) return "-";
  const mean = (stat.mean * metric.scale).toFixed(metric.digits);
  return stat.stderr === null ? mean : `${mean} ± ${(stat.stderr * metric.scale).toFixed(metric.digits)}`;
}

function formatDelta(candidate, baseline, metric) {
  if (!baseline || candidate === baseline) return "-";
  const difference = differenceOfMeans(candidate[metric.key], baseline[metric.key]);
  if (difference.delta === null) return "-";
  const text = `${difference.delta >= 0 ? "+" : ""}${(difference.delta * metric.scale).toFixed(metric.digits)}`;
  return isLikelyReal(difference) ? `**${text}**` : text;
}

function rankingValue(summary) {
  return [summary.correctness.mean ?? -1, summary.quality.mean ?? -1];
}

function sortedEntries(summaries) {
  return [...summaries.entries()].sort(([, first], [, second]) => {
    const [firstCorrectness, firstQuality] = rankingValue(first);
    const [secondCorrectness, secondQuality] = rankingValue(second);
    return secondCorrectness - firstCorrectness || secondQuality - firstQuality;
  });
}

function promptTable(summaries) {
  const baseline = summaries.get(BASELINE_PROMPT_ID);
  const headers = ["prompt", "runs", "err"];
  for (const metric of METRICS) {
    headers.push(metric.label);
    if (DELTA_METRICS.has(metric.key)) headers.push(`Δ ${metric.label}`);
  }
  const lines = [`| ${headers.join(" | ")} |`, `|${" --- |".repeat(headers.length)}`];
  for (const [label, summary] of sortedEntries(summaries)) {
    const cells = [label, summary.runs, summary.errors];
    for (const metric of METRICS) {
      cells.push(formatStat(summary[metric.key], metric));
      if (DELTA_METRICS.has(metric.key)) cells.push(formatDelta(summary, baseline, metric));
    }
    lines.push(`| ${cells.join(" | ")} |`);
  }
  return lines;
}

function taskTable(rows) {
  const correctness = METRICS.find((metric) => metric.key === "correctness");
  const quality = METRICS.find((metric) => metric.key === "quality");
  const lines = ["| task | prompt | runs | hidden tests % | judge |", "| --- | --- | --- | --- | --- |"];
  const groups = groupBy(rows, (row) => `${row.vars.task}\u0000${row.prompt.label}`);
  for (const key of [...groups.keys()].sort()) {
    const [task, prompt] = key.split("\u0000");
    const summary = summarize(groups.get(key));
    lines.push(
      `| ${task} | ${prompt} | ${summary.runs} | ${formatStat(summary.correctness, correctness)} | ${formatStat(summary.quality, quality)} |`,
    );
  }
  return lines;
}

export function renderReport(rows, resultsFile) {
  return [
    "# Prompt benchmark",
    "",
    `Source: \`${resultsFile}\``,
    "",
    "Ranked by hidden-test pass rate, then judge score. ± is standard error across runs. Δ is the",
    "difference from `baseline`; **bold** deltas exceed 2× their standard error (likely real).",
    "",
    "## By prompt",
    "",
    ...promptTable(summarizeByPrompt(rows)),
    "",
    "## By task",
    "",
    ...taskTable(rows),
    "",
  ].join("\n");
}

function latestResultsFile() {
  const resultsDir = join(PROJECT_DIR, "results");
  const files = readdirSync(resultsDir).filter((name) => name.endsWith(".json")).sort();
  if (files.length === 0) throw new Error(`no results in ${resultsDir}; run pnpm bench first`);
  return join(resultsDir, files.at(-1));
}

function main() {
  const resultsFile = process.argv[2] ?? latestResultsFile();
  const report = renderReport(loadRows(resultsFile), resultsFile);
  const reportFile = resultsFile.replace(/\.json$/, ".md");
  writeFileSync(reportFile, report);
  console.log(report);
  console.log(`written to ${reportFile}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
