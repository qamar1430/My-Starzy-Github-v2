/**
 * lib/ai.ts — Unified AI Provider Layer
 * ──────────────────────────────────────
 * Supports 16 free/unlimited AI providers with:
 *  - Smart auto-selection (fastest first)
 *  - Exponential backoff on rate limits
 *  - Round-robin fallback across providers
 *  - Per-provider error tracking & exhaustion detection
 *
 * FREE & UNLIMITED PROVIDERS:
 *  1.  Gemini          — Google AI Studio (free tier, generous limits)
 *  2.  Groq            — Llama 3.3 70B, 14,400 req/day FREE
 *  3.  Cerebras        — UNLIMITED FREE, 18,000 tokens/sec (fastest!)
 *  4.  SambaNova       — UNLIMITED FREE, Meta Llama 3.3 70B
 *  5.  Mistral         — 1M tokens/month FREE
 *  6.  Cohere          — 1000 calls/month FREE (no credit card)
 *  7.  Fireworks AI    — $1 credit/month FREE
 *  8.  Together AI     — $1 credit/month FREE
 *  9.  OpenRouter      — Free models (Llama 3.3 70B :free)
 *  10. GitHub Models   — Free via GitHub token (gpt-4o-mini, Llama)
 *  11. HuggingFace     — Free Serverless Inference API
 *  12. Ollama          — Local, fully offline, unlimited
 *  13. DeepInfra       — Free tier, Llama 3.3 70B
 *  14. Novita AI       — Free tier, multiple models
 *  15. Lepton AI       — Free tier, Llama 3 70B
 *  16. Chutes AI       — Free tier, DeepSeek R1 + Llama
 */

import { GoogleGenAI, Type, Schema } from "@google/genai";
import { RepoRecord, RepoAnalysis } from "./db";

// ── Provider Types ────────────────────────────────────────────────────────────

export type ProviderType =
  | 'gemini'
  | 'groq'
  | 'cerebras'
  | 'sambanova'
  | 'mistral'
  | 'cohere'
  | 'fireworks'
  | 'together'
  | 'openrouter'
  | 'github'
  | 'huggingface'
  | 'ollama'
  | 'deepinfra'
  | 'novita'
  | 'lepton'
  | 'chutes'
  | 'custom';

export interface ProviderConfig {
  provider: ProviderType | string;
  key: string;
  modelAlias?: 'smart' | 'fast';
  model?: string;
}

export interface AIProvider {
  id: string;
  type: ProviderType;
  name: string;
  apiKey: string;
  baseUrl?: string;
  model?: string;
  isActive: boolean;
  isExhausted: boolean;
  errorCount: number;
  /** Latency in ms from last successful call (used for smart ordering) */
  lastLatencyMs?: number;
}

export type LogCallback = (
  type: 'info' | 'warning' | 'error' | 'success',
  providerName: string | undefined,
  message: string
) => void;

// ── Provider endpoint registry ────────────────────────────────────────────────

interface ProviderEndpoint {
  url: string;
  defaultModel: string;
  /** Some providers have non-standard response shapes */
  responseShape?: 'openai' | 'cohere_v2';
}

const PROVIDER_ENDPOINTS: Record<string, ProviderEndpoint> = {
  groq: {
    url: 'https://api.groq.com/openai/v1/chat/completions',
    defaultModel: 'llama-3.3-70b-versatile',
  },
  cerebras: {
    // Fastest on earth — 18,000 tokens/sec, UNLIMITED FREE
    // Get key: https://cloud.cerebras.ai
    url: 'https://api.cerebras.ai/v1/chat/completions',
    defaultModel: 'llama-3.3-70b',
  },
  sambanova: {
    // UNLIMITED FREE — Meta Llama 3.3 70B
    // Get key: https://cloud.sambanova.ai
    url: 'https://api.sambanova.ai/v1/chat/completions',
    defaultModel: 'Meta-Llama-3.3-70B-Instruct',
  },
  mistral: {
    // 1M tokens/month FREE
    // Get key: https://console.mistral.ai/api-keys
    url: 'https://api.mistral.ai/v1/chat/completions',
    defaultModel: 'mistral-small-latest',
  },
  cohere: {
    // 1000 calls/month FREE (no credit card)
    // Get key: https://dashboard.cohere.com/api-keys
    url: 'https://api.cohere.com/v2/chat',
    defaultModel: 'command-r-plus',
    responseShape: 'cohere_v2',
  },
  fireworks: {
    // $1 credit/month FREE
    // Get key: https://fireworks.ai/account/api-keys
    url: 'https://api.fireworks.ai/inference/v1/chat/completions',
    defaultModel: 'accounts/fireworks/models/llama-v3p1-70b-instruct',
  },
  together: {
    // $1 credit/month FREE
    // Get key: https://api.together.xyz
    url: 'https://api.together.xyz/v1/chat/completions',
    defaultModel: 'meta-llama/Llama-3-70b-chat-hf',
  },
  openrouter: {
    // Free models available (no credit card for :free models)
    // Get key: https://openrouter.ai/keys
    url: 'https://openrouter.ai/api/v1/chat/completions',
    defaultModel: 'meta-llama/llama-3.3-70b-instruct:free',
  },
  github: {
    // Free via GitHub token — gpt-4o-mini, Llama, Phi
    // Get key: https://github.com/settings/tokens
    url: 'https://models.inference.ai.azure.com/chat/completions',
    defaultModel: 'gpt-4o-mini',
  },
  huggingface: {
    // Free Serverless Inference API
    // Get key: https://huggingface.co/settings/tokens
    url: 'https://api-inference.huggingface.co/v1/chat/completions',
    defaultModel: 'meta-llama/Meta-Llama-3-8B-Instruct',
  },
  deepinfra: {
    // Free tier — Llama 3.3 70B, DeepSeek
    // Get key: https://deepinfra.com/dash/api_keys
    url: 'https://api.deepinfra.com/v1/openai/chat/completions',
    defaultModel: 'meta-llama/Meta-Llama-3.1-70B-Instruct',
  },
  novita: {
    // Free tier — multiple models
    // Get key: https://novita.ai/settings#key-management
    url: 'https://api.novita.ai/v3/openai/chat/completions',
    defaultModel: 'meta-llama/llama-3.1-70b-instruct',
  },
  lepton: {
    // Free tier — Llama 3 70B
    // Get key: https://dashboard.lepton.ai/credentials
    url: 'https://llama3-1-70b.lepton.run/api/v1/chat/completions',
    defaultModel: 'llama3-1-70b',
  },
  chutes: {
    // Free tier — DeepSeek R1, Llama 3.3 70B
    // Get key: https://chutes.ai/app/api-token
    url: 'https://llm.chutes.ai/v1/chat/completions',
    defaultModel: 'deepseek-ai/DeepSeek-R1-0528',
  },
};

// ── Smart provider priority (fastest/most reliable first) ─────────────────────

const PROVIDER_PRIORITY: ProviderType[] = [
  'cerebras',   // 18k tokens/sec, unlimited
  'groq',       // 14.4k req/day, very fast
  'sambanova',  // unlimited, high quality
  'mistral',    // 1M tokens/month
  'gemini',     // generous free tier
  'openrouter', // free models
  'github',     // free via GitHub token
  'deepinfra',  // free tier
  'novita',     // free tier
  'lepton',     // free tier
  'chutes',     // free tier
  'fireworks',  // $1/month
  'together',   // $1/month
  'cohere',     // 1000/month
  'huggingface',// free serverless
  'ollama',     // local
];

// ── Exponential backoff helper ────────────────────────────────────────────────

async function withExponentialBackoff<T>(
  fn: () => Promise<T>,
  maxRetries = 3,
  baseDelayMs = 1000
): Promise<T> {
  let lastError: Error = new Error('Unknown error');
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await fn();
    } catch (e: any) {
      lastError = e;
      const isRateLimit =
        e.message?.includes('429') ||
        e.message?.toLowerCase().includes('rate limit') ||
        e.message?.toLowerCase().includes('quota') ||
        e.message?.includes('RESOURCE_EXHAUSTED');
      if (!isRateLimit || attempt === maxRetries - 1) throw e;
      const delay = baseDelayMs * Math.pow(2, attempt) + Math.random() * 500;
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastError;
}

// ── Simple callAI for orchestrator (non-JSON, text output) ───────────────────

export async function callAI(prompt: string, config: ProviderConfig): Promise<string> {
  if (config.provider === 'gemini') {
    const ai = new GoogleGenAI({ apiKey: config.key });
    const model =
      config.model ||
      (config.modelAlias === 'fast' ? 'gemini-2.0-flash' : 'gemini-2.0-flash');
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: { temperature: 0.2 },
    });
    let content = response.text || '';
    content = content
      .replace(/^```markdown\s*/gi, '')
      .replace(/^```\s*/g, '')
      .replace(/```\s*$/g, '')
      .trim();
    return content;
  }

  const endpoint = PROVIDER_ENDPOINTS[config.provider];
  if (!endpoint) throw new Error(`Unsupported provider: ${config.provider}`);

  const model = config.model || endpoint.defaultModel;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${config.key}`,
    ...(config.provider === 'openrouter'
      ? { 'HTTP-Referer': 'https://starkb.app', 'X-Title': 'StarKB' }
      : {}),
  };

  const response = await withExponentialBackoff(() =>
    fetch(endpoint.url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2,
        max_tokens: 4096,
      }),
    })
  );

  if (!response.ok)
    throw new Error(`${config.provider} API error [${response.status}]: ${await response.text()}`);

  const data = await response.json();

  if (endpoint.responseShape === 'cohere_v2') {
    return data.message?.content?.[0]?.text || '';
  }

  let content: string = data.choices?.[0]?.message?.content || '';
  content = content
    .replace(/^```markdown\s*/gi, '')
    .replace(/^```\s*/g, '')
    .replace(/```\s*$/g, '')
    .trim();
  return content;
}

// ── JSON-structured fetch for analysis pipeline ───────────────────────────────

async function fetchOpenAICompatible(
  prompt: string,
  sysInstruction: string,
  provider: AIProvider,
  _schema: Schema,
  repoId: string
): Promise<RepoAnalysis> {
  let url: string;
  let model: string;

  if (provider.type === 'ollama') {
    url = provider.baseUrl
      ? `${provider.baseUrl.replace(/\/$/, '')}/v1/chat/completions`
      : 'http://localhost:11434/v1/chat/completions';
    model = provider.model || 'llama3';
  } else if (provider.type === 'custom') {
    url = provider.baseUrl || '';
    model = provider.model || 'default';
  } else {
    const ep = PROVIDER_ENDPOINTS[provider.type];
    if (!ep) throw new Error(`Unknown provider type: ${provider.type}`);
    url = provider.baseUrl || ep.url;
    model = provider.model || ep.defaultModel;
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(provider.apiKey ? { Authorization: `Bearer ${provider.apiKey}` } : {}),
    ...(provider.type === 'openrouter'
      ? { 'HTTP-Referer': 'https://starkb.app', 'X-Title': 'StarKB' }
      : {}),
  };

  const isOllama = provider.type === 'ollama';
  const responseFormat = isOllama ? { type: 'json' } : { type: 'json_object' };

  const response = await withExponentialBackoff(() =>
    fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'system',
            content:
              sysInstruction +
              '\n\nCRITICAL: Reply ONLY with strictly valid JSON. No markdown fences. Start with { and end with }.',
          },
          { role: 'user', content: prompt },
        ],
        response_format: responseFormat,
        temperature: 0.1,
        max_tokens: 2048,
      }),
    })
  );

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`API Error [${response.status}]: ${errorBody.slice(0, 400)}`);
  }

  const data = await response.json();

  // Cohere v2 shape
  if (provider.type === 'cohere') {
    const text = data.message?.content?.[0]?.text || '{}';
    return JSON.parse(text) as RepoAnalysis;
  }

  let content: string = data.choices?.[0]?.message?.content || '{}';
  content = content
    .replace(/^```json\s*/gi, '')
    .replace(/^```\s*/g, '')
    .replace(/```\s*$/g, '')
    .trim();

  return JSON.parse(content) as RepoAnalysis;
}

async function fetchGemini(
  prompt: string,
  sysInstruction: string,
  provider: AIProvider,
  schema: Schema
): Promise<RepoAnalysis> {
  const ai = new GoogleGenAI({ apiKey: provider.apiKey });
  const response = await ai.models.generateContent({
    model: provider.model || 'gemini-2.0-flash',
    contents: prompt,
    config: {
      systemInstruction: sysInstruction,
      responseMimeType: 'application/json',
      responseSchema: schema,
      temperature: 0.1,
    },
  });

  const text = response.text;
  if (!text) throw new Error('No response from Gemini');
  return JSON.parse(text) as RepoAnalysis;
}

// ── Main analysis function ────────────────────────────────────────────────────

export async function analyzeRepositorySmart(
  repo: RepoRecord,
  providers: AIProvider[],
  log: LogCallback
): Promise<{ result: RepoAnalysis; usedProviderId: string }> {
  const sysInstruction = `You are an expert AI software architect, security reviewer, and knowledge-management specialist.
Analyze the following GitHub repository metadata, metrics, README, and deep context files (like Dockerfile, install scripts, etc).
Extrapolate facts to accurately structure the information exactly against the structured schema logic.
Only base your answers on actual evidence found in the prompt text. DO NOT GUESS pricing or evidence if absent.
For HEALTH METRICS: estimate sustainability and scores based on the provided metrics (issues, forks, updates) NOT just the README.
For SECURITY: analyze the contents of the deeper files (package.json, Dockerfile, scripts) for indicators like curl|bash, confusing telemetry, obfuscated code, or hardcoded tokens.
If something is unknown, represent it accurately (e.g. 'unknown', empty lists, or 'none').`;

  const prompt = `
Repository Information:
Name: ${repo.id}
URL: ${repo.html_url}
Description: ${repo.description}
Last Updated: ${repo.pushedAt}
--- API METRICS ---
Open Issues: ${repo.metrics?.open_issues_count ?? 0}
Stars: ${repo.metrics?.stargazers_count ?? 0}
Forks: ${repo.metrics?.forks_count ?? 0}
Topics: ${(repo.fetchedContext?.githubTopics || []).join(', ')}
Language: ${repo.fetchedContext?.githubLanguage || 'unknown'}
License: ${repo.fetchedContext?.githubLicense || 'unknown'}

--- README CONTENTS ---
${(repo.fetchedContext?.readme || '').substring(0, 20000)}

--- DOCKERFILE ---
${(repo.fetchedContext?.dockerfile || '').substring(0, 5000)}

--- PACKAGE.JSON ---
${(repo.fetchedContext?.packageJson || '').substring(0, 5000)}

--- INSTALL SCRIPT ---
${(repo.fetchedContext?.installScript || '').substring(0, 5000)}

--- CI WORKFLOW ---
${(repo.fetchedContext?.ciWorkflow || '').substring(0, 5000)}
-----------------------

Perform a deeply analytical review of this tool/project. Return JSON directly.`;

  const responseSchema: Schema = {
    type: Type.OBJECT,
    properties: {
      basic: {
        type: Type.OBJECT,
        properties: {
          domain: { type: Type.STRING },
          type: { type: Type.STRING },
          primary_language: { type: Type.STRING },
          topics: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
      },
      smart_idea: {
        type: Type.OBJECT,
        properties: {
          smart_idea: { type: Type.STRING },
          reasoning_pattern: { type: Type.STRING },
          transferable_patterns: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
      },
      problems: {
        type: Type.OBJECT,
        properties: {
          problems_addressed: { type: Type.ARRAY, items: { type: Type.STRING } },
          solutions_proposed: { type: Type.ARRAY, items: { type: Type.STRING } },
          real_world_evidence: { type: Type.STRING, enum: ['strong', 'weak', 'none'] },
          real_world_cases: { type: Type.ARRAY, items: { type: Type.STRING } },
          evidence_sources_internal: { type: Type.ARRAY, items: { type: Type.STRING } },
          evidence_sources_external: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
      },
      gaps: {
        type: Type.OBJECT,
        properties: {
          known_limitations: { type: Type.ARRAY, items: { type: Type.STRING } },
          likely_missing_cases: { type: Type.ARRAY, items: { type: Type.STRING } },
          open_questions: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
      },
      ai_role: {
        type: Type.OBJECT,
        properties: {
          role_in_system: { type: Type.STRING },
          llm_and_tools_mentioned: { type: Type.ARRAY, items: { type: Type.STRING } },
          integration_patterns: { type: Type.ARRAY, items: { type: Type.STRING } },
          related_repos: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
      },
      books_reports: {
        type: Type.OBJECT,
        properties: {
          resource_type: { type: Type.STRING },
          main_concepts: { type: Type.ARRAY, items: { type: Type.STRING } },
          how_to_use_as_reference: { type: Type.STRING },
        },
        nullable: true,
      },
      security: {
        type: Type.OBJECT,
        properties: {
          security_risk_level: { type: Type.STRING, enum: ['none', 'low', 'medium', 'high'] },
          security_risk_reasoning: { type: Type.STRING },
          security_indicators: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
      },
      commercial: {
        type: Type.OBJECT,
        properties: {
          license_spdx: { type: Type.STRING },
          is_open_source: { type: Type.STRING, enum: ['true', 'false', 'unknown'] },
          source_availability_notes: { type: Type.STRING },
          pricing_model: {
            type: Type.STRING,
            enum: ['free', 'freemium', 'paid_only', 'self_host_open_source', 'unknown'],
          },
          pricing_details: { type: Type.STRING },
          pricing_evidence_sources: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
      },
      summary: {
        type: Type.OBJECT,
        properties: {
          short_markdown_snippet: { type: Type.STRING },
          tags_for_llm: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
      },
      health: {
        type: Type.OBJECT,
        properties: {
          last_commit_date: { type: Type.STRING },
          open_issues_count: { type: Type.INTEGER },
          closed_issues_last_12m: { type: Type.INTEGER },
          median_issue_first_response_hours: { type: Type.INTEGER },
          median_issue_close_days: { type: Type.INTEGER },
          releases_last_12m: { type: Type.INTEGER },
          bus_factor_estimate: { type: Type.INTEGER },
          maintenance_score: { type: Type.INTEGER },
          sustainability_level: { type: Type.STRING, enum: ['Green', 'Amber', 'Red'] },
          sustainability_reasoning: { type: Type.STRING },
        },
      },
    },
  };

  const activeProviders = providers.filter((p) => p.isActive);
  if (activeProviders.length === 0) {
    throw new Error('No active AI providers available. Please configure API keys in Settings.');
  }

  // Sort by priority (fastest first), then by latency
  const sortedProviders = [...activeProviders].sort((a, b) => {
    const pa = PROVIDER_PRIORITY.indexOf(a.type as ProviderType);
    const pb = PROVIDER_PRIORITY.indexOf(b.type as ProviderType);
    const priorityDiff = (pa === -1 ? 999 : pa) - (pb === -1 ? 999 : pb);
    if (priorityDiff !== 0) return priorityDiff;
    return (a.lastLatencyMs || 9999) - (b.lastLatencyMs || 9999);
  });

  let available = sortedProviders.filter((p) => !p.isExhausted);

  if (available.length === 0) {
    log('warning', 'SYSTEM', 'All providers exhausted. Resetting for new rotation cycle...');
    activeProviders.forEach((p) => {
      p.isExhausted = false;
      p.errorCount = 0;
    });
    available = sortedProviders;
    await new Promise((r) => setTimeout(r, 10000));
  }

  for (const provider of available) {
    log('info', provider.name, `Initiating API call for ${repo.id}...`);
    const t0 = Date.now();
    try {
      let result: RepoAnalysis;
      if (provider.type === 'gemini') {
        result = await fetchGemini(prompt, sysInstruction, provider, responseSchema);
      } else {
        result = await fetchOpenAICompatible(
          prompt,
          sysInstruction,
          provider,
          responseSchema,
          repo.id
        );
      }

      provider.errorCount = 0;
      provider.lastLatencyMs = Date.now() - t0;
      log('success', provider.name, `✓ Extracted knowledge for ${repo.id} in ${provider.lastLatencyMs}ms.`);
      return { result, usedProviderId: provider.id };
    } catch (e: any) {
      provider.errorCount++;
      const errMsg = e.message || String(e);
      log('error', provider.name, `Strike ${provider.errorCount}/3: ${errMsg}`);

      const isRateLimit =
        errMsg.includes('429') ||
        errMsg.toLowerCase().includes('quota') ||
        errMsg.includes('RESOURCE_EXHAUSTED') ||
        errMsg.toLowerCase().includes('rate limit');

      if (provider.errorCount >= 3 || isRateLimit) {
        provider.isExhausted = true;
        log('warning', provider.name, `Provider locked. Shifting to next...`);
      }
    }
  }

  throw new Error('Analysis failed across all available providers in this rotation cycle.');
}

// ── Provider factory helpers ──────────────────────────────────────────────────

/**
 * Build a default AIProvider object from a type + key.
 * Used when constructing providers from user-entered keys.
 */
export function buildProvider(
  type: ProviderType,
  apiKey: string,
  overrides?: Partial<AIProvider>
): AIProvider {
  const ep = PROVIDER_ENDPOINTS[type];
  return {
    id: `${type}-${Date.now()}`,
    type,
    name: type.charAt(0).toUpperCase() + type.slice(1),
    apiKey,
    baseUrl: ep?.url,
    model: ep?.defaultModel,
    isActive: !!apiKey,
    isExhausted: false,
    errorCount: 0,
    ...overrides,
  };
}

/**
 * Build a sorted list of providers from the wizard's key state.
 * Providers with empty keys are excluded.
 */
export function buildProviderList(keys: {
  gemini?: string;
  groq?: string;
  cerebras?: string;
  sambanova?: string;
  mistral?: string;
  cohere?: string;
  fireworks?: string;
  together?: string;
  openRouter?: string;
  github?: string;
  huggingFace?: string;
  ollamaUrl?: string;
  deepinfra?: string;
  novita?: string;
  lepton?: string;
  chutes?: string;
}): AIProvider[] {
  const providers: AIProvider[] = [];

  const add = (type: ProviderType, key: string, extra?: Partial<AIProvider>) => {
    if (key) providers.push(buildProvider(type, key, extra));
  };

  add('cerebras', keys.cerebras || '');
  add('groq', keys.groq || '');
  add('sambanova', keys.sambanova || '');
  add('mistral', keys.mistral || '');
  add('gemini', keys.gemini || '');
  add('openrouter', keys.openRouter || '');
  add('github', keys.github || '');
  add('deepinfra', keys.deepinfra || '');
  add('novita', keys.novita || '');
  add('lepton', keys.lepton || '');
  add('chutes', keys.chutes || '');
  add('fireworks', keys.fireworks || '');
  add('together', keys.together || '');
  add('cohere', keys.cohere || '');
  add('huggingface', keys.huggingFace || '');

  if (keys.ollamaUrl) {
    providers.push(
      buildProvider('ollama', '', { baseUrl: keys.ollamaUrl, isActive: true })
    );
  }

  return providers.filter((p) => p.isActive);
}
