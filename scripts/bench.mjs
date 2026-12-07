import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { PROJECT_DIR } from "../lib/catalog.mjs";

const BENCHMARK_TOKEN = "PROMPTBENCH_OAUTH_TOKEN";
const CLAUDE_TOKEN = "CLAUDE_CODE_OAUTH_TOKEN";
const NON_SUBSCRIPTION_ROUTING = ["CLAUDE_CODE_USE_BEDROCK", "CLAUDE_CODE_USE_VERTEX", "CLAUDE_CODE_USE_FOUNDRY"];
const TOKEN_ALIASES = { [CLAUDE_TOKEN]: BENCHMARK_TOKEN };
const OAUTH_TOKEN_PREFIX = "sk-ant-oat";
const MINIMUM_TOKEN_LENGTH = 90;

const MISSING_TOKEN_MESSAGE = `error: ${BENCHMARK_TOKEN} is not set.
Runs use an empty Claude config dir and authenticate as the a-claude account:
  1. a-claude setup-token
  2. add ${BENCHMARK_TOKEN}=<token> to ${join(PROJECT_DIR, ".env")} (or export it)`;

export function parseEnvFile(text) {
  const entries = {};
  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim().replace(/^export\s+/, "");
    if (!line || line.startsWith("#")) continue;
    const separatorIndex = line.indexOf("=");
    if (separatorIndex <= 0) continue;
    const key = line.slice(0, separatorIndex).trim();
    let value = line.slice(separatorIndex + 1).trim();
    if (value.length >= 2 && value[0] === value.at(-1) && `"'`.includes(value[0])) value = value.slice(1, -1);
    entries[TOKEN_ALIASES[key] ?? key] = value;
  }
  return entries;
}

function loadEnvFile(path) {
  if (!existsSync(path)) return {};
  return parseEnvFile(readFileSync(path, "utf8"));
}

function isBillingOrRoutingVariable(name) {
  return name.startsWith("ANTHROPIC_") || NON_SUBSCRIPTION_ROUTING.includes(name) || name === CLAUDE_TOKEN;
}

export function buildChildEnvironment(parentEnvironment, fileEnvironment, emptyConfigDir) {
  const merged = { ...fileEnvironment, ...parentEnvironment };
  const environment = Object.fromEntries(
    Object.entries(merged).filter(([name]) => !isBillingOrRoutingVariable(name) && name !== BENCHMARK_TOKEN),
  );
  environment[CLAUDE_TOKEN] = merged[BENCHMARK_TOKEN] ?? "";
  environment.CLAUDE_CONFIG_DIR = emptyConfigDir;
  environment.PROMPTFOO_DISABLE_TELEMETRY = "1";
  environment.PROMPTFOO_DISABLE_UPDATE = "1";
  environment.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC = "1";
  return environment;
}

function defaultArguments(userArguments) {
  const additions = ["-c", join(PROJECT_DIR, "promptfooconfig.mjs"), "--no-cache"];
  if (!userArguments.includes("-o") && !userArguments.includes("--output")) {
    const resultsDir = join(PROJECT_DIR, "results");
    mkdirSync(resultsDir, { recursive: true });
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    additions.push("-o", join(resultsDir, `${timestamp}.json`));
  }
  return additions;
}

export function describeTokenProblem(token) {
  if (!token) return MISSING_TOKEN_MESSAGE;
  if (/\s/.test(token)) return `error: ${BENCHMARK_TOKEN} contains whitespace; paste it on one line.`;
  if (!token.startsWith(OAUTH_TOKEN_PREFIX)) {
    return `error: ${BENCHMARK_TOKEN} should start with ${OAUTH_TOKEN_PREFIX} (from \`a-claude setup-token\`).`;
  }
  if (token.length < MINIMUM_TOKEN_LENGTH) {
    return `error: ${BENCHMARK_TOKEN} is only ${token.length} characters; it was probably cut off where the terminal wrapped it.`;
  }
  return null;
}

function main() {
  const fileEnvironment = loadEnvFile(process.env.PROMPTBENCH_ENV_FILE ?? join(PROJECT_DIR, ".env"));
  const usesRealClaude = !process.env.PROMPTBENCH_AGENT_PROVIDER;
  const tokenProblem = describeTokenProblem(process.env[BENCHMARK_TOKEN] || fileEnvironment[BENCHMARK_TOKEN]);
  if (usesRealClaude && tokenProblem) {
    console.error(tokenProblem);
    return 2;
  }
  const emptyConfigDir = mkdtempSync(join(tmpdir(), "promptbench-claude-config-"));
  try {
    const userArguments = process.argv.slice(2);
    const promptfoo = join(PROJECT_DIR, "node_modules", ".bin", "promptfoo");
    const result = spawnSync(promptfoo, ["eval", ...defaultArguments(userArguments), ...userArguments], {
      cwd: PROJECT_DIR,
      stdio: "inherit",
      env: buildChildEnvironment(process.env, fileEnvironment, emptyConfigDir),
    });
    return result.status ?? 1;
  } finally {
    rmSync(emptyConfigDir, { recursive: true, force: true });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) process.exit(main());
