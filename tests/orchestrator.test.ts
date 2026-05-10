import { describe, it, expect, beforeEach, mock } from "bun:test";
import { filterSemanticallyRelevantRepos } from "../lib/orchestrator";
import { RepoRecord } from "../lib/db";
import { ProviderConfig } from "../lib/ai";

// Mock localStorage for the saveOrchestratorProgress function
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => {
      store[key] = value.toString();
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    }
  };
})();

// Create window global if it doesn't exist
if (typeof globalThis.window === 'undefined') {
  (globalThis as any).window = {};
}

Object.defineProperty(globalThis.window, 'localStorage', {
  value: localStorageMock,
  configurable: true
});

Object.defineProperty(globalThis, 'localStorage', {
  value: localStorageMock,
  configurable: true
});

describe("filterSemanticallyRelevantRepos", () => {
  const mockConfig: ProviderConfig = { id: "test", name: "test", models: [] };

  const generateRepos = (count: number): RepoRecord[] => {
    return Array.from({ length: count }, (_, i) => ({
      id: `owner/repo${i}`,
      name: `repo${i}`,
      owner: "owner",
      html_url: `https://github.com/owner/repo${i}`,
      description: `A generic test repo description ${i}`,
      pushedAt: new Date().toISOString(),
      lastCommitSha: "abc1234",
      defaultBranch: "main",
      status: "analyzed",
    }));
  };

  beforeEach(() => {
    localStorageMock.clear();
  });

  it("should return all repos if length is <= 30", async () => {
    const repos = generateRepos(30);
    const result = await filterSemanticallyRelevantRepos(repos, "test idea", mockConfig);

    expect(result.length).toBe(30);
    // Should maintain original order if not filtering
    expect(result[0].id).toBe("owner/repo0");
  });

  it("should correctly rank and filter down to 30 repos when input > 30", async () => {
    const repos = generateRepos(35);

    // Add specific keywords to some repos to make them rank higher
    repos[10].description = "This repo handles machine learning and artificial intelligence tasks";
    repos[20].name = "ai-toolkit";
    repos[20].fetchedContext = {
      readme: "Great tools for artificial intelligence",
      githubTopics: ["ai", "machine-learning"],
      githubLanguage: "TypeScript",
      githubLicense: "MIT"
    };

    const projectIdea = "I want to build an artificial intelligence tool";

    const result = await filterSemanticallyRelevantRepos(repos, projectIdea, mockConfig);

    expect(result.length).toBe(30);

    // The top ranked repos should be the ones with the matching keywords
    // We expect repos[20] and repos[10] to be at the top
    expect(["owner/repo10", "owner/repo20"]).toContain(result[0].id);
    expect(["owner/repo10", "owner/repo20"]).toContain(result[1].id);
  });

  it("should score repos with analysisResult higher than basic fetched context if they have better matches", async () => {
    const repos = generateRepos(32);

    // repo A: keyword in basic description
    repos[5].description = "machine learning and artificial intelligence";

    // repo B: keyword deep in analysis result + sustainability bonus
    repos[15].analysisResult = {
      basic: { domain: "artificial intelligence" } as any,
      smart_idea: { smart_idea: "Uses machine learning" },
      problems: { problems_addressed: ["artificial intelligence challenges"] },
      health: { sustainability_level: "Green" } as any, // Adds +2 to score
      ai_role: { role_in_system: "processor" } as any, // Adds +1 to score
      security: { security_risk_level: "Low" } as any
    };

    const projectIdea = "artificial intelligence machine learning";

    const result = await filterSemanticallyRelevantRepos(repos, projectIdea, mockConfig);

    expect(result.length).toBe(30);
    // Repos[15] gets matches + health/role bonuses, so it should be #1
    expect(result[0].id).toBe("owner/repo15");
  });

  it("should filter out small words (< 4 chars) from the projectIdea", async () => {
    const repos = generateRepos(32);

    // This repo only has 'ai' (length 2) which gets filtered out from ideaWords
    repos[1].description = "Uses ai internally";

    // This repo has 'machine' (length 7) which stays
    repos[2].description = "Uses machine internally";

    const projectIdea = "I want an ai machine";

    const result = await filterSemanticallyRelevantRepos(repos, projectIdea, mockConfig);

    // Since 'ai' is filtered out of the search words, repo[2] ranks higher than repo[1]
    // Note: repo[1] and other repos will have a score of 0, repo[2] will have a score of 1
    expect(result[0].id).toBe("owner/repo2");
  });

  it("should save progress to localStorage", async () => {
    const repos = generateRepos(32);
    await filterSemanticallyRelevantRepos(repos, "test idea", mockConfig);

    const stored = localStorageMock.getItem('orchestrator_progress');
    expect(stored).not.toBeNull();

    if (stored) {
      const progress = JSON.parse(stored);
      expect(progress.stage).toBe('filtered');
      expect(progress.projectIdea).toBe('test idea');
      expect(progress.filteredRepoIds).toBeInstanceOf(Array);
      expect(progress.filteredRepoIds.length).toBe(30);
    }
  });
});
