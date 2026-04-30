import Dexie, { type Table } from 'dexie';

export interface RepoHealthMetrics {
  last_commit_date: string;
  open_issues_count: number;
  closed_issues_last_12m?: number;
  median_issue_first_response_hours?: number;
  median_issue_close_days?: number;
  releases_last_12m?: number;
  bus_factor_estimate?: number;
  maintenance_score?: number;
  sustainability_level?: 'Green' | 'Amber' | 'Red';
  sustainability_reasoning?: string;
}

export interface RepoAnalysis {
  basic: {
    domain: string;
    type: string;
    primary_language: string;
    topics: string[];
  };
  smart_idea: {
    smart_idea: string;
    reasoning_pattern: string;
    transferable_patterns: string[];
  };
  problems: {
    problems_addressed: string[];
    solutions_proposed: string[];
    real_world_evidence: 'strong' | 'weak' | 'none';
    real_world_cases: string[];
    evidence_sources_internal: string[];
    evidence_sources_external: string[];
  };
  gaps: {
    known_limitations: string[];
    likely_missing_cases: string[];
    open_questions: string[];
  };
  ai_role: {
    role_in_system: string;
    llm_and_tools_mentioned: string[];
    integration_patterns: string[];
    related_repos: string[];
  };
  books_reports?: {
    resource_type: string;
    main_concepts: string[];
    how_to_use_as_reference: string;
  };
  security: {
    security_risk_level: 'none' | 'low' | 'medium' | 'high';
    security_risk_reasoning: string;
    security_indicators: string[];
  };
  commercial: {
    license_spdx: string;
    is_open_source: 'true' | 'false' | 'unknown';
    source_availability_notes: string;
    pricing_model: 'free' | 'freemium' | 'paid_only' | 'self_host_open_source' | 'unknown';
    pricing_details: string;
    pricing_evidence_sources: string[];
  };
  summary: {
    short_markdown_snippet: string;
    tags_for_llm: string[];
  };
  health: RepoHealthMetrics;
}

/**
 * Per-repo agent checkpoint — stores partial analysis results so that
 * if the browser is closed mid-analysis, completed agents are not re-run.
 */
export interface AgentCheckpoint {
  id?: number;
  repoId: string;
  agentName: string;
  result: Partial<RepoAnalysis>;
  savedAt: number; // Unix timestamp ms
  providerId?: string;
  durationMs?: number;
}

export interface RepoRecord {
  id: string; // "owner/name"
  name: string;
  owner: string;
  html_url: string;
  description: string;
  pushedAt: string;
  lastCommitSha: string;
  defaultBranch: string;
  status: 'pending' | 'fetched' | 'analyzing' | 'analyzed' | 'failed';
  metrics?: {
    open_issues_count: number;
    stargazers_count: number;
    forks_count: number;
  };
  fetchedContext?: {
    readme: string;
    dockerfile?: string;
    packageJson?: string;
    installScript?: string;
    ciWorkflow?: string;
    githubTopics?: string[];
    githubLanguage?: string;
    githubLicense?: string;
  };
  analysisResult?: RepoAnalysis;
  /** Partial results from individual agents (used for resume-on-crash) */
  agentCheckpoints?: Record<string, Partial<RepoAnalysis>>;
  error?: string;
}

export interface SystemLog {
  id?: number;
  timestamp: number;
  type: 'info' | 'error' | 'warning' | 'success';
  provider?: string;
  message: string;
  details?: string;
}

export class StarDatabase extends Dexie {
  repos!: Table<RepoRecord, string>;
  logs!: Table<SystemLog, number>;
  agentCheckpoints!: Table<AgentCheckpoint, number>;

  constructor() {
    super('StarDatabase');
    this.version(1).stores({
      repos: 'id, status'
    });
    this.version(2).stores({
      repos: 'id, status',
      logs: '++id, timestamp, type, provider'
    });
    this.version(3).stores({
      repos: 'id, status, lastCommitSha',
      logs: '++id, timestamp, type, provider'
    });
    // v4: adds agentCheckpoints table for per-agent progress persistence
    this.version(4).stores({
      repos: 'id, status, lastCommitSha',
      logs: '++id, timestamp, type, provider',
      agentCheckpoints: '++id, repoId, agentName, savedAt, [repoId+agentName]'
    });
  }
}

export const db = new StarDatabase();

// ── Agent checkpoint helpers ──────────────────────────────────────────────────

/**
 * Save a single agent's result to IndexedDB immediately after it completes.
 * Uses a compound index [repoId+agentName] so we can upsert efficiently.
 */
export async function saveAgentCheckpoint(
  repoId: string,
  agentName: string,
  result: Partial<RepoAnalysis>,
  providerId?: string,
  durationMs?: number
): Promise<void> {
  try {
    // Delete any existing checkpoint for this repo+agent pair first
    await db.agentCheckpoints
      .where('[repoId+agentName]')
      .equals([repoId, agentName])
      .delete();

    await db.agentCheckpoints.add({
      repoId,
      agentName,
      result,
      savedAt: Date.now(),
      providerId,
      durationMs,
    });
  } catch (e) {
    // Non-fatal — log but don't crash the analysis pipeline
    console.warn(`[AgentCheckpoint] Failed to save ${agentName} for ${repoId}:`, e);
  }
}

/**
 * Load all saved agent checkpoints for a given repo.
 * Returns a map of agentName → partial result.
 */
export async function loadAgentCheckpoints(
  repoId: string
): Promise<Record<string, Partial<RepoAnalysis>>> {
  try {
    const rows = await db.agentCheckpoints.where('repoId').equals(repoId).toArray();
    const map: Record<string, Partial<RepoAnalysis>> = {};
    for (const row of rows) {
      map[row.agentName] = row.result;
    }
    return map;
  } catch (_) {
    return {};
  }
}

/**
 * Clear all agent checkpoints for a repo once analysis is fully complete.
 */
export async function clearAgentCheckpoints(repoId: string): Promise<void> {
  try {
    await db.agentCheckpoints.where('repoId').equals(repoId).delete();
  } catch (_) {}
}
