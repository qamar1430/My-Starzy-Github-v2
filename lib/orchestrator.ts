// Roadmap & Specification Generation orchestrator
// Progress is saved to localStorage after every major operation so the user
// can resume from where they left off if the browser is closed or refreshed.
import { RepoRecord } from './db';
import { callAI, ProviderConfig } from './ai';

export interface SemanticMatch {
    repo: RepoRecord;
    relevanceScore: number;
}

// ── Progress persistence helpers ─────────────────────────────────────────────

const PROGRESS_KEY = 'orchestrator_progress';

export interface OrchestratorProgress {
  stage: 'idle' | 'filtering' | 'filtered' | 'building' | 'done' | 'error';
  filteredRepoIds?: string[];
  roadmapOutput?: string;
  projectIdea?: string;
  savedAt?: string;
  error?: string;
}

export function saveOrchestratorProgress(data: OrchestratorProgress): void {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ ...data, savedAt: new Date().toISOString() }));
  } catch (_) {}
}

export function loadOrchestratorProgress(): OrchestratorProgress | null {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_) { return null; }
}

export function clearOrchestratorProgress(): void {
  try { localStorage.removeItem(PROGRESS_KEY); } catch (_) {}
}

/**
 * Register a beforeunload handler that saves current progress to localStorage.
 * Call this when starting a long-running analysis so progress is never lost.
 * Returns a cleanup function to remove the handler when done.
 */
export function registerBeforeUnloadSave(getProgress: () => OrchestratorProgress): () => void {
  const handler = () => {
    try {
      const progress = getProgress();
      if (progress.stage !== 'idle' && progress.stage !== 'done') {
        saveOrchestratorProgress(progress);
      }
    } catch (_) {}
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }
  return () => {};
}

/**
 * Filter 6000+ repos down to top 30 that actually match the user's project idea
 * to avoid context window explosion.
 * Saves progress to localStorage before and after so the user can resume.
 */
export async function filterSemanticallyRelevantRepos(
    repos: RepoRecord[], 
    projectIdea: string, 
    providerConfig: ProviderConfig
): Promise<RepoRecord[]> {
    // Save start of filtering stage
    saveOrchestratorProgress({ stage: 'filtering', projectIdea });
    
    if (repos.length <= 30) return repos; // No need to filter if small
    
    const ideaWords = projectIdea.toLowerCase().split(/\s+/).filter(w => w.length > 3);
    
    const scoredRepos = repos.map(repo => {
        let score = 0;
        const analysis = repo.analysisResult;
        
        let textToSearch = '';

        if (analysis) {
            textToSearch = `
                ${repo.description || ''} 
                ${analysis.basic?.domain || ''}
                ${analysis.smart_idea?.smart_idea || ''}
                ${analysis.problems?.problems_addressed?.join(' ') || ''}
            `.toLowerCase();
            
            // Boost high health / stable tools
            if (analysis.health?.sustainability_level === 'Green') score += 2;
            if (analysis.ai_role?.role_in_system) score += 1;
        } else {
            // Fallback for repos that haven't passed through the deep AI analysis pipeline yet
            textToSearch = `
                ${repo.description || ''}
                ${repo.name.toLowerCase()}
                ${repo.fetchedContext?.githubTopics?.join(' ') || ''}
                ${(repo.fetchedContext?.readme || '').slice(0, 1000)}
            `.toLowerCase();
        }
        
        ideaWords.forEach(word => {
            if (textToSearch.includes(word)) score += 1;
        });

        return { repo, score };
    });

    // Sort by score descending
    scoredRepos.sort((a, b) => b.score - a.score);
    
    // Return top 30 — save progress checkpoint after filtering
    const top30 = scoredRepos.slice(0, 30).map(s => s.repo);
    saveOrchestratorProgress({
        stage: 'filtered',
        projectIdea,
        filteredRepoIds: top30.map(r => r.id),
    });
    return top30;
}

/**
 * Generates the ROADMAP_SPECIFICATIONS.md
 * Saves progress before calling AI (stage: building) and after success (stage: done).
 */
export async function buildProjectRoadmap(
    projectIdea: string, 
    filteredRepos: RepoRecord[], 
    orchestratorConfig: ProviderConfig
): Promise<string> {
    // Checkpoint: about to call AI
    saveOrchestratorProgress({
        stage: 'building',
        projectIdea,
        filteredRepoIds: filteredRepos.map(r => r.id),
    });
    
    const currentDate = new Date().toISOString();
    
    const toolDescriptions = filteredRepos.map(r => {
        return `
            - **[${r.name}](${r.html_url})**: 
              *Domain*: ${r.analysisResult?.basic?.domain || 'Unknown'}
              *Why use it*: ${r.analysisResult?.smart_idea?.smart_idea || r.description}
              *Tech Context*: ${r.fetchedContext?.githubLanguage || 'Unknown Language'}
              *Security/Health*: ${r.analysisResult?.health?.sustainability_level || 'Unknown'} - Risk: ${r.analysisResult?.security?.security_risk_level || 'Unknown'}
              *Deep Technical Signals*:
              --- README Snippet ---
              ${(r.fetchedContext?.readme || '').slice(0, 1000)}
              --- PACKAGE INFO ---
              ${(r.fetchedContext?.packageJson || '').slice(0, 300)}
              --------------------
        `;
    }).join('\n');

    const promptTemplate = `
You are an Elite Software Architect and AI Operations Manager acting in the year ${new Date().getFullYear()} (Current Time: ${currentDate}).
A non-technical user wants to build a project. Your job is to generate a comprehensive, highly actionable ROADMAP & SPECIFICATION document formatted in Markdown.

USER'S IDEA:
"""
${projectIdea}
"""

AVAILABLE TOOLS (Filtered from their GitHub Stars):
"""
${toolDescriptions}
"""

YOUR INSTRUCTIONS:
1. **Idea Correction (If necessary)**: If their idea is architecturally flawed or starts from common pitfalls, gently correct them and propose a better architecture.
2. **Phase Breakdown**: Break the project into 4-6 major phases (Initial Setup, Frontend, Backend, etc). Break each phase into tiny, actionable micro-tasks.
3. **Copy-Paste Prompts**: For EVERY major coding task, provide a dedicated "Prompt Block" (inside \`\`\` text blocks) that the user can copy and paste into ChatGPT/Claude/Gemini to write the code. Tell the AI model exactly which tool from the "Available Tools" list to use. Make sure the prompt instructs the AI to look up the documentation for that tool.
4. **Context Injection**: Use the provided "Deep Technical Signals" (like package.json snippets or Readmes) to write precise requirements for the tools you choose.
5. **Cost & Security Estimates**: Provide a frank cost estimate (Hosting, APIs, DB) and security warnings. Avoid expensive proprietary APIs if a robust tool exists in their starred list.
6. **Formatting**: Use Markdown extensively. Use #, ##, ###, checkboxes - [ ], and blockquotes. End with an encouraging message. Do not add markdown blocks wrapping your entire response. Ensure the output is directly valid Markdown.

Generate the roadmap now. You must reply strictly in Markdown. No preamble.
    `;

    const response = await callAI(promptTemplate, orchestratorConfig);
    // Checkpoint: roadmap successfully generated
    saveOrchestratorProgress({
        stage: 'done',
        projectIdea,
        filteredRepoIds: filteredRepos.map(r => r.id),
        roadmapOutput: response,
    });
    return response;
}
