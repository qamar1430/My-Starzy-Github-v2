/**
 * lib/agents.ts — Multi-Agent Orchestration System
 * ─────────────────────────────────────────────────
 * 8 specialized AI agents run in PARALLEL using Promise.allSettled.
 * Each agent focuses on a single domain, uses the best available free provider,
 * and saves its result to IndexedDB immediately after completion.
 *
 * Agents:
 *  1. ArchitectAgent    — domain, type, language, topics
 *  2. SecurityAgent     — risk level, indicators, reasoning
 *  3. HealthAgent       — sustainability, maintenance score, bus factor
 *  4. CommercialAgent   — license, pricing model, open-source status
 *  5. SummarizerAgent   — short snippet, LLM tags
 *  6. ProblemAgent      — problems addressed, solutions, evidence
 *  7. GapsAgent         — limitations, missing cases, open questions
 *  8. AIRoleAgent       — role in AI systems, LLM tools, integration patterns
 *
 * Progress is saved to IndexedDB after EVERY agent completes.
 */

import { AIProvider, LogCallback } from './ai';
import {
  RepoRecord,
  RepoAnalysis,
  db,
  saveAgentCheckpoint,
  loadAgentCheckpoints,
  clearAgentCheckpoints,
} from './db';

// ── Agent type definitions ────────────────────────────────────────────────────

export type AgentName =
  | 'ArchitectAgent'
  | 'SecurityAgent'
  | 'HealthAgent'
  | 'CommercialAgent'
  | 'SummarizerAgent'
  | 'ProblemAgent'
  | 'GapsAgent'
  | 'AIRoleAgent'
  | 'SmartIdeaAgent';

// ── Provider priority list (all 16 providers, fastest first) ───────────────

const PROVIDER_PRIORITY = [
  'cerebras',    // 18k tokens/sec, unlimited FREE
  'groq',        // 14.4k req/day, very fast
  'sambanova',   // unlimited FREE
  'mistral',     // 1M tokens/month FREE
  'gemini',      // generous free tier
  'openrouter',  // free models
  'github',      // free via GitHub token
  'deepinfra',   // free tier
  'novita',      // free tier
  'lepton',      // free tier
  'chutes',      // free tier
  'fireworks',   // $1/month
  'together',    // $1/month
  'cohere',      // 1000/month
  'huggingface', // free serverless
  'ollama',      // local unlimited
];

// ── Provider latency tracker ────────────────────────────────────────────────

const providerLatency: Record<string, number[]> = {};

function recordLatency(providerId: string, ms: number) {
  if (!providerLatency[providerId]) providerLatency[providerId] = [];
  providerLatency[providerId].push(ms);
  if (providerLatency[providerId].length > 5) providerLatency[providerId].shift();
}

function getAvgLatency(providerId: string): number {
  const arr = providerLatency[providerId];
  if (!arr || arr.length === 0) return 9999;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

export interface AgentResult {
  agent: AgentName;
  success: boolean;
  data?: Partial<RepoAnalysis>;
  error?: string;
  providerId?: string;
  durationMs?: number;
}

// ── Shared fetch helper ───────────────────────────────────────────────────────

async function callProviderJSON(
  prompt: string,
  systemInstruction: string,
  provider: AIProvider
): Promise<string> {
  let url = '';
  let model = provider.model || '';

  switch (provider.type) {
    case 'gemini': {
      // Gemini uses its own SDK — handled separately
      const { GoogleGenAI } = await import('@google/genai');
      const ai = new GoogleGenAI({ apiKey: provider.apiKey });
      const res = await ai.models.generateContent({
        model: model || 'gemini-2.0-flash',
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      });
      return res.text || '{}';
    }
    case 'groq':
      url = 'https://api.groq.com/openai/v1/chat/completions';
      model = model || 'llama-3.3-70b-versatile';
      break;
    case 'cerebras':
      url = 'https://api.cerebras.ai/v1/chat/completions';
      model = model || 'llama-3.3-70b';
      break;
    case 'sambanova':
      url = 'https://api.sambanova.ai/v1/chat/completions';
      model = model || 'Meta-Llama-3.3-70B-Instruct';
      break;
    case 'mistral':
      url = 'https://api.mistral.ai/v1/chat/completions';
      model = model || 'mistral-small-latest';
      break;
    case 'cohere':
      url = 'https://api.cohere.com/v2/chat';
      model = model || 'command-r-plus';
      break;
    case 'fireworks':
      url = 'https://api.fireworks.ai/inference/v1/chat/completions';
      model = model || 'accounts/fireworks/models/llama-v3p1-70b-instruct';
      break;
    case 'together':
      url = 'https://api.together.xyz/v1/chat/completions';
      model = model || 'meta-llama/Llama-3-70b-chat-hf';
      break;
    case 'openrouter':
      url = 'https://openrouter.ai/api/v1/chat/completions';
      model = model || 'meta-llama/llama-3.3-70b-instruct:free';
      break;
    case 'github':
      url = 'https://models.inference.ai.azure.com/chat/completions';
      model = model || 'gpt-4o-mini';
      break;
    case 'huggingface':
      url = provider.baseUrl || 'https://api-inference.huggingface.co/v1/chat/completions';
      model = model || 'meta-llama/Meta-Llama-3-8B-Instruct';
      break;
    case 'ollama':
      url = provider.baseUrl
        ? `${provider.baseUrl.replace(/\/$/, '')}/v1/chat/completions`
        : 'http://localhost:11434/v1/chat/completions';
      model = model || 'llama3';
      break;
    default:
      url = provider.baseUrl || '';
      model = model || 'default';
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(provider.apiKey ? { Authorization: `Bearer ${provider.apiKey}` } : {}),
    ...(provider.type === 'openrouter'
      ? { 'HTTP-Referer': 'https://starkb.app', 'X-Title': 'StarKB' }
      : {}),
  };

  const body = JSON.stringify({
    model,
    messages: [
      {
        role: 'system',
        content:
          systemInstruction +
          '\n\nCRITICAL: Reply ONLY with a valid JSON object. No markdown, no preamble. Start with { and end with }.',
      },
      { role: 'user', content: prompt },
    ],
    response_format: { type: 'json_object' },
    temperature: 0.1,
    max_tokens: 1024,
  });

  const res = await fetch(url, { method: 'POST', headers, body });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`[${res.status}] ${errText.slice(0, 300)}`);
  }
  const data = await res.json();

  // Cohere v2 shape
  if (provider.type === 'cohere') {
    return data.message?.content?.[0]?.text || '{}';
  }
  let content: string = data.choices?.[0]?.message?.content || '{}';
  // Strip accidental markdown fences
  content = content.replace(/^```json\s*/i, '').replace(/```\s*$/g, '').trim();
  return content;
}

// ── Provider picker: round-robin over non-exhausted providers ─────────────────

function pickProvider(providers: AIProvider[]): AIProvider | null {
  const available = providers.filter((p) => p.isActive && !p.isExhausted);
  if (available.length === 0) return null;
  // Prefer fastest providers first: cerebras > groq > sambanova > others
  const priority = ['cerebras', 'groq', 'sambanova', 'mistral', 'gemini', 'openrouter'];
  for (const pType of priority) {
    const p = available.find((a) => a.type === pType);
    if (p) return p;
  }
  return available[0];
}

// ── Individual Agent Runners ──────────────────────────────────────────────────

async function runArchitectAgent(
  repo: RepoRecord,
  providers: AIProvider[]
): Promise<AgentResult> {
  const t0 = Date.now();
  const provider = pickProvider(providers);
  if (!provider) return { agent: 'ArchitectAgent', success: false, error: 'No provider' };

  const sys = 'You are a software architect. Analyze the repository and return JSON.';
  const prompt = `Repository: ${repo.id}\nDescription: ${repo.description}\nLanguage: ${repo.fetchedContext?.githubLanguage}\nTopics: ${repo.fetchedContext?.githubTopics?.join(', ')}\nREADME (first 3000 chars):\n${(repo.fetchedContext?.readme || '').slice(0, 3000)}\n\nReturn JSON: { "domain": string, "type": string, "primary_language": string, "topics": string[] }`;

  try {
    const raw = await callProviderJSON(prompt, sys, provider);
    const parsed = JSON.parse(raw);
    return {
      agent: 'ArchitectAgent',
      success: true,
      providerId: provider.id,
      durationMs: Date.now() - t0,
      data: { basic: parsed },
    };
  } catch (e: any) {
    provider.errorCount++;
    if (provider.errorCount >= 3) provider.isExhausted = true;
    return { agent: 'ArchitectAgent', success: false, error: e.message };
  }
}

async function runSecurityAgent(
  repo: RepoRecord,
  providers: AIProvider[]
): Promise<AgentResult> {
  const t0 = Date.now();
  const provider = pickProvider(providers);
  if (!provider) return { agent: 'SecurityAgent', success: false, error: 'No provider' };

  const sys = 'You are a security expert. Analyze the repository for security risks and return JSON.';
  const prompt = `Repository: ${repo.id}\nDockerfile:\n${(repo.fetchedContext?.dockerfile || 'N/A').slice(0, 2000)}\npackage.json:\n${(repo.fetchedContext?.packageJson || 'N/A').slice(0, 2000)}\nInstall script:\n${(repo.fetchedContext?.installScript || 'N/A').slice(0, 1000)}\n\nReturn JSON: { "security_risk_level": "none"|"low"|"medium"|"high", "security_risk_reasoning": string, "security_indicators": string[] }`;

  try {
    const raw = await callProviderJSON(prompt, sys, provider);
    const parsed = JSON.parse(raw);
    return {
      agent: 'SecurityAgent',
      success: true,
      providerId: provider.id,
      durationMs: Date.now() - t0,
      data: { security: parsed },
    };
  } catch (e: any) {
    provider.errorCount++;
    if (provider.errorCount >= 3) provider.isExhausted = true;
    return { agent: 'SecurityAgent', success: false, error: e.message };
  }
}

async function runHealthAgent(
  repo: RepoRecord,
  providers: AIProvider[]
): Promise<AgentResult> {
  const t0 = Date.now();
  const provider = pickProvider(providers);
  if (!provider) return { agent: 'HealthAgent', success: false, error: 'No provider' };

  const sys = 'You are a project health analyst. Evaluate repository health metrics and return JSON.';
  const prompt = `Repository: ${repo.id}\nLast pushed: ${repo.pushedAt}\nOpen issues: ${repo.metrics?.open_issues_count ?? 0}\nStars: ${repo.metrics?.stargazers_count ?? 0}\nForks: ${repo.metrics?.forks_count ?? 0}\nCI Workflow:\n${(repo.fetchedContext?.ciWorkflow || 'N/A').slice(0, 1000)}\n\nReturn JSON: { "last_commit_date": string, "open_issues_count": number, "closed_issues_last_12m": number, "median_issue_first_response_hours": number, "median_issue_close_days": number, "releases_last_12m": number, "bus_factor_estimate": number, "maintenance_score": number, "sustainability_level": "Green"|"Amber"|"Red", "sustainability_reasoning": string }`;

  try {
    const raw = await callProviderJSON(prompt, sys, provider);
    const parsed = JSON.parse(raw);
    return {
      agent: 'HealthAgent',
      success: true,
      providerId: provider.id,
      durationMs: Date.now() - t0,
      data: { health: parsed },
    };
  } catch (e: any) {
    provider.errorCount++;
    if (provider.errorCount >= 3) provider.isExhausted = true;
    return { agent: 'HealthAgent', success: false, error: e.message };
  }
}

async function runCommercialAgent(
  repo: RepoRecord,
  providers: AIProvider[]
): Promise<AgentResult> {
  const t0 = Date.now();
  const provider = pickProvider(providers);
  if (!provider) return { agent: 'CommercialAgent', success: false, error: 'No provider' };

  const sys = 'You are a licensing and commercial analyst. Evaluate the repository and return JSON.';
  const prompt = `Repository: ${repo.id}\nLicense: ${repo.fetchedContext?.githubLicense}\nREADME (first 2000 chars):\n${(repo.fetchedContext?.readme || '').slice(0, 2000)}\n\nReturn JSON: { "license_spdx": string, "is_open_source": "true"|"false"|"unknown", "source_availability_notes": string, "pricing_model": "free"|"freemium"|"paid_only"|"self_host_open_source"|"unknown", "pricing_details": string, "pricing_evidence_sources": string[] }`;

  try {
    const raw = await callProviderJSON(prompt, sys, provider);
    const parsed = JSON.parse(raw);
    return {
      agent: 'CommercialAgent',
      success: true,
      providerId: provider.id,
      durationMs: Date.now() - t0,
      data: { commercial: parsed },
    };
  } catch (e: any) {
    provider.errorCount++;
    if (provider.errorCount >= 3) provider.isExhausted = true;
    return { agent: 'CommercialAgent', success: false, error: e.message };
  }
}

async function runSummarizerAgent(
  repo: RepoRecord,
  providers: AIProvider[]
): Promise<AgentResult> {
  const t0 = Date.now();
  const provider = pickProvider(providers);
  if (!provider) return { agent: 'SummarizerAgent', success: false, error: 'No provider' };

  const sys = 'You are a technical writer. Summarize the repository concisely and return JSON.';
  const prompt = `Repository: ${repo.id}\nDescription: ${repo.description}\nREADME (first 2000 chars):\n${(repo.fetchedContext?.readme || '').slice(0, 2000)}\n\nReturn JSON: { "short_markdown_snippet": string (max 200 chars, markdown), "tags_for_llm": string[] (5-10 semantic tags) }`;

  try {
    const raw = await callProviderJSON(prompt, sys, provider);
    const parsed = JSON.parse(raw);
    return {
      agent: 'SummarizerAgent',
      success: true,
      providerId: provider.id,
      durationMs: Date.now() - t0,
      data: { summary: parsed },
    };
  } catch (e: any) {
    provider.errorCount++;
    if (provider.errorCount >= 3) provider.isExhausted = true;
    return { agent: 'SummarizerAgent', success: false, error: e.message };
  }
}

async function runProblemAgent(
  repo: RepoRecord,
  providers: AIProvider[]
): Promise<AgentResult> {
  const t0 = Date.now();
  const provider = pickProvider(providers);
  if (!provider) return { agent: 'ProblemAgent', success: false, error: 'No provider' };

  const sys = 'You are a product analyst. Identify problems this repository solves and return JSON.';
  const prompt = `Repository: ${repo.id}\nDescription: ${repo.description}\nREADME (first 3000 chars):\n${(repo.fetchedContext?.readme || '').slice(0, 3000)}\n\nReturn JSON: { "problems_addressed": string[], "solutions_proposed": string[], "real_world_evidence": "strong"|"weak"|"none", "real_world_cases": string[], "evidence_sources_internal": string[], "evidence_sources_external": string[] }`;

  try {
    const raw = await callProviderJSON(prompt, sys, provider);
    const parsed = JSON.parse(raw);
    return {
      agent: 'ProblemAgent',
      success: true,
      providerId: provider.id,
      durationMs: Date.now() - t0,
      data: { problems: parsed },
    };
  } catch (e: any) {
    provider.errorCount++;
    if (provider.errorCount >= 3) provider.isExhausted = true;
    return { agent: 'ProblemAgent', success: false, error: e.message };
  }
}

async function runGapsAgent(
  repo: RepoRecord,
  providers: AIProvider[]
): Promise<AgentResult> {
  const t0 = Date.now();
  const provider = pickProvider(providers);
  if (!provider) return { agent: 'GapsAgent', success: false, error: 'No provider' };

  const sys = 'You are a critical analyst. Identify gaps and limitations in this repository and return JSON.';
  const prompt = `Repository: ${repo.id}\nDescription: ${repo.description}\nREADME (first 2000 chars):\n${(repo.fetchedContext?.readme || '').slice(0, 2000)}\nOpen issues: ${repo.metrics?.open_issues_count ?? 0}\n\nReturn JSON: { "known_limitations": string[], "likely_missing_cases": string[], "open_questions": string[] }`;

  try {
    const raw = await callProviderJSON(prompt, sys, provider);
    const parsed = JSON.parse(raw);
    return {
      agent: 'GapsAgent',
      success: true,
      providerId: provider.id,
      durationMs: Date.now() - t0,
      data: { gaps: parsed },
    };
  } catch (e: any) {
    provider.errorCount++;
    if (provider.errorCount >= 3) provider.isExhausted = true;
    return { agent: 'GapsAgent', success: false, error: e.message };
  }
}

async function runAIRoleAgent(
  repo: RepoRecord,
  providers: AIProvider[]
): Promise<AgentResult> {
  const t0 = Date.now();
  const provider = pickProvider(providers);
  if (!provider) return { agent: 'AIRoleAgent', success: false, error: 'No provider' };

  const sys = 'You are an AI systems architect. Analyze how this repository fits into AI/LLM systems and return JSON.';
  const prompt = `Repository: ${repo.id}\nDescription: ${repo.description}\nREADME (first 3000 chars):\n${(repo.fetchedContext?.readme || '').slice(0, 3000)}\n\nReturn JSON: { "role_in_system": string, "llm_and_tools_mentioned": string[], "integration_patterns": string[], "related_repos": string[] }`;

  try {
    const raw = await callProviderJSON(prompt, sys, provider);
    const parsed = JSON.parse(raw);
    return {
      agent: 'AIRoleAgent',
      success: true,
      providerId: provider.id,
      durationMs: Date.now() - t0,
      data: { ai_role: parsed },
    };
  } catch (e: any) {
    provider.errorCount++;
    if (provider.errorCount >= 3) provider.isExhausted = true;
    return { agent: 'AIRoleAgent', success: false, error: e.message };
  }
}

// ── Smart Idea Agent (bonus 9th agent) ───────────────────────────────────────

async function runSmartIdeaAgent(
  repo: RepoRecord,
  providers: AIProvider[]
): Promise<AgentResult> {
  const t0 = Date.now();
  const provider = pickProvider(providers);
  if (!provider) return { agent: 'ArchitectAgent', success: false, error: 'No provider' };

  const sys = 'You are a creative technologist. Extract the core smart idea from this repository and return JSON.';
  const prompt = `Repository: ${repo.id}\nDescription: ${repo.description}\nREADME (first 2000 chars):\n${(repo.fetchedContext?.readme || '').slice(0, 2000)}\n\nReturn JSON: { "smart_idea": string (the core insight in 1-2 sentences), "reasoning_pattern": string, "transferable_patterns": string[] }`;

  try {
    const raw = await callProviderJSON(prompt, sys, provider);
    const parsed = JSON.parse(raw);
    return {
      agent: 'ArchitectAgent', // reuse slot
      success: true,
      providerId: provider.id,
      durationMs: Date.now() - t0,
      data: { smart_idea: parsed },
    };
  } catch (e: any) {
    provider.errorCount++;
    if (provider.errorCount >= 3) provider.isExhausted = true;
    return { agent: 'ArchitectAgent', success: false, error: e.message };
  }
}

// ── Merge agent results into a single RepoAnalysis ───────────────────────────

function mergeAgentResults(results: AgentResult[]): Partial<RepoAnalysis> {
  const merged: Partial<RepoAnalysis> = {};
  for (const r of results) {
    if (r.success && r.data) {
      Object.assign(merged, r.data);
    }
  }
  return merged;
}

// ── Main parallel orchestrator ────────────────────────────────────────────────

export interface MultiAgentResult {
  analysis: Partial<RepoAnalysis>;
  agentResults: AgentResult[];
  successCount: number;
  failCount: number;
}

/**
 * Run all 8 agents in PARALLEL for a single repository.
 * Each agent saves its partial result to IndexedDB immediately on success.
 * Returns merged analysis + per-agent diagnostics.
 */
export async function runMultiAgentAnalysis(
  repo: RepoRecord,
  providers: AIProvider[],
  log: LogCallback
): Promise<MultiAgentResult> {
  log('info', 'MultiAgent', `Starting 9-agent parallel analysis for ${repo.id}...`);

  // ── Resume: load any previously saved agent checkpoints ──────────────────
  const savedCheckpoints = await loadAgentCheckpoints(repo.id);
  const savedAgentNames = Object.keys(savedCheckpoints);
  if (savedAgentNames.length > 0) {
    log('info', 'MultiAgent', `Resuming: ${savedAgentNames.length} agents already completed (${savedAgentNames.join(', ')}). Skipping them.`);
  }

  // Helper: if agent already has a checkpoint, return it immediately
  const maybeResume = (agentName: AgentName, runFn: () => Promise<AgentResult>): Promise<AgentResult> => {
    if (savedCheckpoints[agentName]) {
      return Promise.resolve({
        agent: agentName,
        success: true,
        data: savedCheckpoints[agentName],
        providerId: 'checkpoint',
        durationMs: 0,
      });
    }
    return runFn();
  };

  // Run all agents concurrently, skipping already-completed ones
  const settled = await Promise.allSettled([
    maybeResume('ArchitectAgent',  () => runArchitectAgent(repo, providers)),
    maybeResume('SecurityAgent',   () => runSecurityAgent(repo, providers)),
    maybeResume('HealthAgent',     () => runHealthAgent(repo, providers)),
    maybeResume('CommercialAgent', () => runCommercialAgent(repo, providers)),
    maybeResume('SummarizerAgent', () => runSummarizerAgent(repo, providers)),
    maybeResume('ProblemAgent',    () => runProblemAgent(repo, providers)),
    maybeResume('GapsAgent',       () => runGapsAgent(repo, providers)),
    maybeResume('AIRoleAgent',     () => runAIRoleAgent(repo, providers)),
    maybeResume('SmartIdeaAgent',  () => runSmartIdeaAgent(repo, providers)),
  ]);

  const agentNames: AgentName[] = [
    'ArchitectAgent', 'SecurityAgent', 'HealthAgent', 'CommercialAgent',
    'SummarizerAgent', 'ProblemAgent', 'GapsAgent', 'AIRoleAgent', 'SmartIdeaAgent',
  ];

  const agentResults: AgentResult[] = settled.map((s, i) =>
    s.status === 'fulfilled' ? s.value : { agent: agentNames[i], success: false, error: String((s as any).reason) }
  );

  let successCount = 0;
  let failCount = 0;
  const checkpointPromises: Promise<void>[] = [];
  const mergedData: Partial<RepoAnalysis> = {};

  for (const r of agentResults) {
    if (r.success) {
      successCount++;
      log('success', r.agent, `✓ ${r.agent} completed in ${r.durationMs}ms via ${r.providerId}`);
      if (r.data) {
        // 1. Queue checkpoint save (for resume-on-crash)
        if (r.providerId !== 'checkpoint') {
          checkpointPromises.push(saveAgentCheckpoint(repo.id, r.agent, r.data, r.providerId, r.durationMs));
        }
        // 2. Accumulate data for consolidated repo update
        Object.assign(mergedData, r.data);
      }
    } else {
      failCount++;
      log('error', r.agent, `✗ ${r.agent} failed: ${r.error}`);
    }
  }

  // 3. Perform consolidated database updates in parallel
  await Promise.all([
    // Save all agent checkpoints
    ...checkpointPromises,
    // Update the repository record once with all new results
    (async () => {
      if (successCount > 0) {
        const current = await db.repos.get(repo.id);
        if (current) {
          await db.repos.put({
            ...current,
            analysisResult: {
              ...(current.analysisResult || {}),
              ...mergedData,
            } as RepoAnalysis,
          });
        }
      }
    })(),
  ]);

  const analysis = mergeAgentResults(agentResults);

  // Clear checkpoints once analysis is fully merged (no longer needed)
  if (successCount >= 4) {
    await clearAgentCheckpoints(repo.id);
  }

  log(
    successCount > 4 ? 'success' : 'warning',
    'MultiAgent',
    `Analysis complete: ${successCount}/9 agents succeeded, ${failCount} failed.`
  );

  return { analysis, agentResults, successCount, failCount };
}

// ── Batch analysis with per-repo checkpointing ───────────────────────────────

export interface BatchAnalysisOptions {
  repos: RepoRecord[];
  providers: AIProvider[];
  log: LogCallback;
  onProgress?: (done: number, total: number, repoId: string) => void;
  checkpointEvery?: number; // save full DB checkpoint every N repos (default: 10)
  concurrency?: number;     // how many repos to analyze in parallel (default: 3)
}

/**
 * Analyze a batch of repositories with:
 * - Per-repo progress saving (each agent saves immediately)
 * - Full checkpoint every N repos
 * - Configurable concurrency
 * - Automatic resume: skips repos already analyzed
 */
export async function runBatchAnalysis(opts: BatchAnalysisOptions): Promise<void> {
  const {
    repos,
    providers,
    log,
    onProgress,
    checkpointEvery = 10,
    concurrency = 3,
  } = opts;

  // Skip already-analyzed repos (resume support)
  const pending = repos.filter((r) => r.status !== 'analyzed');
  const total = pending.length;
  let done = 0;

  log('info', 'BatchAnalysis', `Starting batch: ${total} repos pending (${repos.length - total} already analyzed, skipped).`);

  // Process in chunks of `concurrency`
  for (let i = 0; i < pending.length; i += concurrency) {
    const chunk = pending.slice(i, i + concurrency);

    await Promise.allSettled(
      chunk.map(async (repo) => {
        try {
          const { analysis, successCount } = await runMultiAgentAnalysis(repo, providers, log);

          // Mark repo as analyzed in DB
          const current = await db.repos.get(repo.id);
          if (current) {
            await db.repos.put({
              ...current,
              status: successCount >= 4 ? 'analyzed' : 'failed',
              analysisResult: {
                ...(current.analysisResult || {}),
                ...analysis,
              } as RepoAnalysis,
            });
          }
        } catch (e: any) {
          log('error', repo.id, `Batch analysis error: ${e.message}`);
          await db.repos.update(repo.id, { status: 'failed', error: e.message });
        } finally {
          done++;
          onProgress?.(done, total, repo.id);
        }
      })
    );

    // Full checkpoint every N repos
    if (done % checkpointEvery === 0) {
      log('info', 'BatchAnalysis', `Checkpoint: ${done}/${total} repos processed.`);
      // The data is already in IndexedDB — this is just a log marker.
      // In a future version, we could export a snapshot here.
    }
  }

  log('success', 'BatchAnalysis', `Batch complete: ${done}/${total} repos processed.`);
}
