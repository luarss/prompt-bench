import { cpSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { TASKS_DIR } from "../lib/catalog.mjs";

export default class FakeAgent {
  constructor(options) {
    this.config = options.config;
  }

  id() {
    return "fake-agent";
  }

  async callApi(prompt, context) {
    const workingDir = context.prompt.config.working_dir;
    if (this.config.inner_provider === undefined && "copy_working_dir" in { ...this.config, ...context.prompt.config }) {
      throw new Error("inner provider must not see copy_working_dir: its workspace registry differs from the CLI's");
    }
    if (prompt.includes("<request>")) {
      const tools = context.prompt.config.custom_allowed_tools;
      const rewritten = `REWRITTEN with tools ${tools.join(",")}:\n${prompt.split("<request>\n")[1].split("\n</request>")[0]}`;
      return { output: `Tame ceiling: ...\n\n\`\`\`\n${rewritten}\n\`\`\`\nRun it?`, cost: 0.005 };
    }
    if (process.env.PROMPTBENCH_FAKE_SOLVE === "1") {
      cpSync(join(TASKS_DIR, context.vars.task, "reference"), workingDir, { recursive: true });
    }
    const systemPrompt = context.prompt.config.append_system_prompt ?? "";
    writeFileSync(join(workingDir, "SEEN_BY_AGENT.txt"), `${systemPrompt}\n---\n${prompt}\n`);
    const environment = {
      claudeToken: process.env.CLAUDE_CODE_OAUTH_TOKEN ?? null,
      configDir: process.env.CLAUDE_CONFIG_DIR ?? null,
      anthropicVariables: Object.keys(process.env).filter((name) => name.startsWith("ANTHROPIC_")),
      systemPrompt,
      prompt,
    };
    return { output: JSON.stringify(environment), cost: 0.01, tokenUsage: { total: 100, prompt: 80, completion: 20 } };
  }
}
