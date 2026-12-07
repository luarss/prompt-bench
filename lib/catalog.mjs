import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

export const PROJECT_DIR = dirname(dirname(fileURLToPath(import.meta.url)));
export const PROMPTS_DIR = process.env.PROMPTBENCH_PROMPTS_DIR ?? join(PROJECT_DIR, "prompts");
export const TASKS_DIR = join(PROJECT_DIR, "tasks");
export const BASELINE_PROMPT_ID = "baseline";
export const DELIVERIES = ["system", "user", "rewrite"];

export function splitFrontmatter(text) {
  if (!text.startsWith("---\n")) return { metadata: {}, body: text.trim() };
  const closingIndex = text.indexOf("\n---", 4);
  if (closingIndex === -1) return { metadata: {}, body: text.trim() };
  const metadata = {};
  for (const line of text.slice(4, closingIndex).split("\n")) {
    const separatorIndex = line.indexOf(":");
    if (separatorIndex > 0) {
      const key = line.slice(0, separatorIndex).trim();
      metadata[key] = line.slice(separatorIndex + 1).trim().replace(/^"|"$/g, "");
    }
  }
  return { metadata, body: text.slice(closingIndex + 4).trim() };
}

function isIgnored(relativePath) {
  return relativePath.split("/").some((part) => part.startsWith("_") || part.startsWith("."));
}

function listMarkdownFiles(directory) {
  return readdirSync(directory, { recursive: true })
    .filter((name) => name.endsWith(".md") && !isIgnored(name))
    .sort()
    .map((name) => join(directory, name));
}

function loadPrompt(path, promptsDir) {
  const { metadata, body } = splitFrontmatter(readFileSync(path, "utf8"));
  const group = relative(promptsDir, dirname(path));
  if (group) metadata.group ??= group;
  const delivery = metadata.delivery ?? "system";
  if (!DELIVERIES.includes(delivery)) {
    throw new Error(`${path}: delivery must be one of ${DELIVERIES.join(", ")}`);
  }
  return { id: basename(path, ".md"), text: body, metadata, delivery, path };
}

function ensureUniqueIds(prompts) {
  const seen = new Map();
  for (const prompt of prompts) {
    if (seen.has(prompt.id)) {
      throw new Error(`duplicate prompt id "${prompt.id}": ${seen.get(prompt.id)} and ${prompt.path}`);
    }
    seen.set(prompt.id, prompt.path);
  }
}

export function loadPrompts(promptsDir = PROMPTS_DIR, selectedIds = []) {
  const prompts = listMarkdownFiles(promptsDir).map((path) => loadPrompt(path, promptsDir));
  ensureUniqueIds(prompts);
  if (!prompts.some((prompt) => prompt.id === BASELINE_PROMPT_ID)) {
    throw new Error(`${promptsDir}/${BASELINE_PROMPT_ID}.md is required as the control`);
  }
  if (selectedIds.length === 0) return prompts;
  const wanted = new Set([...selectedIds, BASELINE_PROMPT_ID]);
  return prompts.filter((prompt) => wanted.has(prompt.id));
}

function loadTask(directory) {
  const config = JSON.parse(readFileSync(join(directory, "task.json"), "utf8"));
  return {
    id: basename(directory),
    directory,
    instruction: readFileSync(join(directory, "instruction.md"), "utf8").trim(),
    category: config.category ?? "general",
    testCommand: config.test_command,
    workspaceDir: join(directory, "workspace"),
    hiddenTestsDir: join(directory, "hidden_tests"),
    referenceDir: join(directory, "reference"),
  };
}

export function loadTasks(tasksDir = TASKS_DIR, selectedIds = []) {
  const directories = readdirSync(tasksDir)
    .filter((name) => !isIgnored(name))
    .map((name) => join(tasksDir, name))
    .filter((path) => statSync(path).isDirectory() && existsSync(join(path, "task.json")))
    .sort();
  const tasks = directories.map(loadTask);
  if (selectedIds.length === 0) return tasks;
  return tasks.filter((task) => selectedIds.includes(task.id));
}

export function listFromEnv(name) {
  return (process.env[name] ?? "").split(",").map((value) => value.trim()).filter(Boolean);
}
