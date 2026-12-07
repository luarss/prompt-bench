import { loadApiProvider } from "promptfoo";

import { PROJECT_DIR } from "../lib/catalog.mjs";

const READ_ONLY_TOOLS = ["Read", "Glob", "Grep"];

const REWRITE_REQUEST = (instruction) =>
  "Apply your instructions to the request below. The codebase it refers to is the current " +
  "directory. Output the final rewritten prompt as a single fenced code block.\n\n" +
  `<request>\n${instruction}\n</request>`;

export function extractRewrittenPrompt(text) {
  const blocks = [...String(text ?? "").matchAll(/```[^\n]*\n([\s\S]*?)```/g)].map((match) => match[1]);
  return (blocks.at(-1) ?? String(text ?? "")).trim();
}

function withPromptConfig(context, overrides) {
  const { rewriter_prompt: _rewriterPrompt, ...promptConfig } = context.prompt?.config ?? {};
  return { ...context, prompt: { ...context.prompt, config: { ...promptConfig, ...overrides } } };
}

function sumOptional(...values) {
  const known = values.filter((value) => typeof value === "number");
  return known.length > 0 ? known.reduce((sum, value) => sum + value, 0) : undefined;
}

export default class PromptBenchAgent {
  constructor(options) {
    const { inner_provider: innerProviderId, copy_working_dir: _copyMode, ...innerConfig } = options.config ?? {};
    this.config = options.config;
    this.innerProviderId = innerProviderId;
    this.innerConfig = innerConfig;
    this.loadedInnerProvider = null;
  }

  id() {
    return "prompt-bench-agent";
  }

  async innerProvider() {
    this.loadedInnerProvider ??= await loadApiProvider(this.innerProviderId, {
      options: { config: this.innerConfig },
      basePath: PROJECT_DIR,
    });
    return this.loadedInnerProvider;
  }

  async callApi(prompt, context, callOptions) {
    const provider = await this.innerProvider();
    const rewriterPrompt = context.prompt?.config?.rewriter_prompt;
    if (!rewriterPrompt) return provider.callApi(prompt, withPromptConfig(context, {}), callOptions);
    return this.rewriteThenRun(provider, rewriterPrompt, prompt, context, callOptions);
  }

  async rewriteThenRun(provider, rewriterPrompt, prompt, context, callOptions) {
    const rewriteContext = withPromptConfig(context, {
      append_system_prompt: rewriterPrompt,
      tools: READ_ONLY_TOOLS,
      custom_allowed_tools: READ_ONLY_TOOLS,
    });
    const rewrite = await provider.callApi(REWRITE_REQUEST(prompt), rewriteContext, callOptions);
    if (rewrite.error) return { ...rewrite, error: `rewrite step failed: ${rewrite.error}` };
    const rewrittenPrompt = extractRewrittenPrompt(rewrite.output);
    if (!rewrittenPrompt) return { error: "rewrite step produced no prompt", cost: rewrite.cost };
    const run = await provider.callApi(rewrittenPrompt, withPromptConfig(context, {}), callOptions);
    return {
      ...run,
      cost: sumOptional(rewrite.cost, run.cost),
      metadata: { ...run.metadata, rewrittenPrompt, rewriteCost: rewrite.cost },
    };
  }
}
