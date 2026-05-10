import { expect, test, describe } from "bun:test";
import { generateMarkdownKB } from "../lib/export";
import { RepoRecord } from "../lib/db";

describe("generateMarkdownKB", () => {
  test("generates basic markdown structure for empty list", () => {
    const repos: RepoRecord[] = [];
    const result = generateMarkdownKB(repos);

    expect(result).toContain("---");
    expect(result).toContain("title: GitHub Stars Knowledge Base");
    expect(result).toContain("# Global Summary");
    expect(result).toContain("## Tools & Code Repositories");
    expect(result).toContain("## Knowledge & Analysis Repositories");
  });

  test("filters out pending, failed, and analyzing repos", () => {
    const repos: RepoRecord[] = [
      {
        id: "owner/repo1",
        name: "repo1",
        owner: "owner",
        html_url: "https://github.com/owner/repo1",
        description: "pending repo",
        pushedAt: "2023-01-01T00:00:00Z",
        lastCommitSha: "sha1",
        defaultBranch: "main",
        status: "pending"
      },
      {
        id: "owner/repo2",
        name: "repo2",
        owner: "owner",
        html_url: "https://github.com/owner/repo2",
        description: "analyzing repo",
        pushedAt: "2023-01-01T00:00:00Z",
        lastCommitSha: "sha2",
        defaultBranch: "main",
        status: "analyzing"
      },
      {
        id: "owner/repo3",
        name: "repo3",
        owner: "owner",
        html_url: "https://github.com/owner/repo3",
        description: "failed repo",
        pushedAt: "2023-01-01T00:00:00Z",
        lastCommitSha: "sha3",
        defaultBranch: "main",
        status: "failed"
      },
      {
        id: "owner/repo4",
        name: "repo4",
        owner: "owner",
        html_url: "https://github.com/owner/repo4",
        description: "fetched repo",
        pushedAt: "2023-01-01T00:00:00Z",
        lastCommitSha: "sha4",
        defaultBranch: "main",
        status: "fetched"
      },
      {
        id: "owner/repo5",
        name: "repo5",
        owner: "owner",
        html_url: "https://github.com/owner/repo5",
        description: "analyzed repo",
        pushedAt: "2023-01-01T00:00:00Z",
        lastCommitSha: "sha5",
        defaultBranch: "main",
        status: "analyzed",
        analysisResult: {
          basic: { type: "library", domain: "test", primary_language: "TypeScript", topics: [] },
          smart_idea: { smart_idea: "idea", reasoning_pattern: "pattern", transferable_patterns: [] },
          problems: { problems_addressed: [], solutions_proposed: [], real_world_evidence: "none", real_world_cases: [], evidence_sources_internal: [], evidence_sources_external: [] },
          gaps: { known_limitations: [], likely_missing_cases: [], open_questions: [] },
          ai_role: { role_in_system: "tool", llm_and_tools_mentioned: [], integration_patterns: [], related_repos: [] },
          security: { security_risk_level: "low", security_risk_reasoning: "none", security_indicators: [] },
          commercial: { license_spdx: "MIT", is_open_source: "true", source_availability_notes: "", pricing_model: "free", pricing_details: "", pricing_evidence_sources: [] },
          summary: { short_markdown_snippet: "", tags_for_llm: [] },
          health: { last_commit_date: "2023", open_issues_count: 0 }
        }
      }
    ];

    const result = generateMarkdownKB(repos);

    expect(result).not.toContain("owner/repo1");
    expect(result).not.toContain("owner/repo2");
    expect(result).not.toContain("owner/repo3");

    expect(result).toContain("owner/repo4");
    expect(result).toContain("owner/repo5");
  });
});

  test("categorizes into Knowledge & Analysis if books_reports is valid", () => {
    const repos: RepoRecord[] = [
      {
        id: "owner/knowledge-repo",
        name: "knowledge-repo",
        owner: "owner",
        html_url: "https://github.com/owner/knowledge-repo",
        description: "A knowledge repo",
        pushedAt: "2023-01-01T00:00:00Z",
        lastCommitSha: "sha",
        defaultBranch: "main",
        status: "analyzed",
        analysisResult: {
          basic: { type: "library", domain: "test", primary_language: "TypeScript", topics: [] },
          smart_idea: { smart_idea: "idea", reasoning_pattern: "pattern", transferable_patterns: [] },
          problems: { problems_addressed: [], solutions_proposed: [], real_world_evidence: "none", real_world_cases: [], evidence_sources_internal: [], evidence_sources_external: [] },
          gaps: { known_limitations: [], likely_missing_cases: [], open_questions: [] },
          ai_role: { role_in_system: "tool", llm_and_tools_mentioned: [], integration_patterns: [], related_repos: [] },
          books_reports: { resource_type: "book", main_concepts: [], how_to_use_as_reference: "Read it" },
          security: { security_risk_level: "low", security_risk_reasoning: "none", security_indicators: [] },
          commercial: { license_spdx: "MIT", is_open_source: "true", source_availability_notes: "", pricing_model: "free", pricing_details: "", pricing_evidence_sources: [] },
          summary: { short_markdown_snippet: "", tags_for_llm: [] },
          health: { last_commit_date: "2023", open_issues_count: 0 }
        }
      },
      {
        id: "owner/tools-repo",
        name: "tools-repo",
        owner: "owner",
        html_url: "https://github.com/owner/tools-repo",
        description: "A tools repo",
        pushedAt: "2023-01-01T00:00:00Z",
        lastCommitSha: "sha",
        defaultBranch: "main",
        status: "analyzed",
        analysisResult: {
          basic: { type: "library", domain: "test", primary_language: "TypeScript", topics: [] },
          smart_idea: { smart_idea: "idea", reasoning_pattern: "pattern", transferable_patterns: [] },
          problems: { problems_addressed: [], solutions_proposed: [], real_world_evidence: "none", real_world_cases: [], evidence_sources_internal: [], evidence_sources_external: [] },
          gaps: { known_limitations: [], likely_missing_cases: [], open_questions: [] },
          ai_role: { role_in_system: "tool", llm_and_tools_mentioned: [], integration_patterns: [], related_repos: [] },
          // Missing books_reports or unknown resource_type
          security: { security_risk_level: "low", security_risk_reasoning: "none", security_indicators: [] },
          commercial: { license_spdx: "MIT", is_open_source: "true", source_availability_notes: "", pricing_model: "free", pricing_details: "", pricing_evidence_sources: [] },
          summary: { short_markdown_snippet: "", tags_for_llm: [] },
          health: { last_commit_date: "2023", open_issues_count: 0 }
        }
      }
    ];

    const result = generateMarkdownKB(repos);

    // Find the indices of section headers to verify placement
    const toolsIdx = result.indexOf("## Tools & Code Repositories");
    const knowledgeIdx = result.indexOf("## Knowledge & Analysis Repositories");

    const knowledgeRepoIdx = result.indexOf("owner/knowledge-repo");
    const toolsRepoIdx = result.indexOf("owner/tools-repo");

    // The knowledge repo should be after the knowledge header
    expect(knowledgeRepoIdx).toBeGreaterThan(knowledgeIdx);

    // The tools repo should be after tools header, but before knowledge header
    expect(toolsRepoIdx).toBeGreaterThan(toolsIdx);
    expect(toolsRepoIdx).toBeLessThan(knowledgeIdx);
  });

  test("categorizes into Tools & Code if resource_type is unknown or empty", () => {
    const repos: RepoRecord[] = [
      {
        id: "owner/unknown-repo",
        name: "unknown-repo",
        owner: "owner",
        html_url: "https://github.com/owner/unknown-repo",
        description: "An unknown repo",
        pushedAt: "2023-01-01T00:00:00Z",
        lastCommitSha: "sha",
        defaultBranch: "main",
        status: "analyzed",
        analysisResult: {
          basic: { type: "library", domain: "test", primary_language: "TypeScript", topics: [] },
          smart_idea: { smart_idea: "idea", reasoning_pattern: "pattern", transferable_patterns: [] },
          problems: { problems_addressed: [], solutions_proposed: [], real_world_evidence: "none", real_world_cases: [], evidence_sources_internal: [], evidence_sources_external: [] },
          gaps: { known_limitations: [], likely_missing_cases: [], open_questions: [] },
          ai_role: { role_in_system: "tool", llm_and_tools_mentioned: [], integration_patterns: [], related_repos: [] },
          books_reports: { resource_type: "unknown", main_concepts: [], how_to_use_as_reference: "Read it" },
          security: { security_risk_level: "low", security_risk_reasoning: "none", security_indicators: [] },
          commercial: { license_spdx: "MIT", is_open_source: "true", source_availability_notes: "", pricing_model: "free", pricing_details: "", pricing_evidence_sources: [] },
          summary: { short_markdown_snippet: "", tags_for_llm: [] },
          health: { last_commit_date: "2023", open_issues_count: 0 }
        }
      },
      {
        id: "owner/empty-repo",
        name: "empty-repo",
        owner: "owner",
        html_url: "https://github.com/owner/empty-repo",
        description: "An empty resource type repo",
        pushedAt: "2023-01-01T00:00:00Z",
        lastCommitSha: "sha",
        defaultBranch: "main",
        status: "analyzed",
        analysisResult: {
          basic: { type: "library", domain: "test", primary_language: "TypeScript", topics: [] },
          smart_idea: { smart_idea: "idea", reasoning_pattern: "pattern", transferable_patterns: [] },
          problems: { problems_addressed: [], solutions_proposed: [], real_world_evidence: "none", real_world_cases: [], evidence_sources_internal: [], evidence_sources_external: [] },
          gaps: { known_limitations: [], likely_missing_cases: [], open_questions: [] },
          ai_role: { role_in_system: "tool", llm_and_tools_mentioned: [], integration_patterns: [], related_repos: [] },
          books_reports: { resource_type: "", main_concepts: [], how_to_use_as_reference: "Read it" },
          security: { security_risk_level: "low", security_risk_reasoning: "none", security_indicators: [] },
          commercial: { license_spdx: "MIT", is_open_source: "true", source_availability_notes: "", pricing_model: "free", pricing_details: "", pricing_evidence_sources: [] },
          summary: { short_markdown_snippet: "", tags_for_llm: [] },
          health: { last_commit_date: "2023", open_issues_count: 0 }
        }
      }
    ];

    const result = generateMarkdownKB(repos);

    const toolsIdx = result.indexOf("## Tools & Code Repositories");
    const knowledgeIdx = result.indexOf("## Knowledge & Analysis Repositories");

    const unknownRepoIdx = result.indexOf("owner/unknown-repo");
    const emptyRepoIdx = result.indexOf("owner/empty-repo");

    expect(unknownRepoIdx).toBeGreaterThan(toolsIdx);
    expect(unknownRepoIdx).toBeLessThan(knowledgeIdx);

    expect(emptyRepoIdx).toBeGreaterThan(toolsIdx);
    expect(emptyRepoIdx).toBeLessThan(knowledgeIdx);
  });

  test("formats fetched-only repos properly without analysisResult", () => {
    const repos: RepoRecord[] = [
      {
        id: "owner/fetched-repo",
        name: "fetched-repo",
        owner: "owner",
        html_url: "https://github.com/owner/fetched-repo",
        description: "A description of the repo.",
        pushedAt: "2023-01-01T00:00:00Z",
        lastCommitSha: "sha",
        defaultBranch: "main",
        status: "fetched",
        metrics: { stargazers_count: 100, forks_count: 50, open_issues_count: 5 },
        fetchedContext: {
          readme: "This is a readme snippet that goes on for a bit.",
          githubTopics: ["ai", "agents"],
          githubLanguage: "TypeScript",
          githubLicense: "MIT"
        }
      }
    ];

    const result = generateMarkdownKB(repos);

    expect(result).toContain("### [owner/fetched-repo](https://github.com/owner/fetched-repo)");
    expect(result).toContain("**Type:** Unknown (Fast Sync)");
    expect(result).toContain("**Domain:** ai, agents");
    expect(result).toContain("**Stack:** TypeScript");
    expect(result).toContain("**Description:**\nA description of the repo.");
    expect(result).toContain("**Deep Context Snippet:**\n```\nThis is a readme snippet that goes on for a bit....\n```");
    expect(result).toContain("- Stars: 100");
    expect(result).toContain("- Forks: 50");
    expect(result).toContain("- License: MIT");
  });

  test("formats analyzed repos properly with full analysisResult", () => {
    const repos: RepoRecord[] = [
      {
        id: "owner/analyzed-repo",
        name: "analyzed-repo",
        owner: "owner",
        html_url: "https://github.com/owner/analyzed-repo",
        description: "An analyzed repo.",
        pushedAt: "2023-01-01T00:00:00Z",
        lastCommitSha: "sha-12345",
        defaultBranch: "main",
        status: "analyzed",
        analysisResult: {
          basic: { type: "library", domain: "test domain", primary_language: "TypeScript", topics: [] },
          smart_idea: { smart_idea: "brilliant idea", reasoning_pattern: "clever pattern", transferable_patterns: ["pattern 1", "pattern 2"] },
          problems: { problems_addressed: ["prob 1", "prob 2"], solutions_proposed: ["sol 1", "sol 2"], real_world_evidence: "strong", real_world_cases: ["case 1"], evidence_sources_internal: [], evidence_sources_external: [] },
          gaps: { known_limitations: ["limitation 1"], likely_missing_cases: [], open_questions: [] },
          ai_role: { role_in_system: "core tool", llm_and_tools_mentioned: ["GPT-4", "Claude"], integration_patterns: ["integrates with X"], related_repos: ["other/repo"] },
          security: { security_risk_level: "low", security_risk_reasoning: "seems safe", security_indicators: ["verified", "signed"] },
          commercial: { license_spdx: "MIT", is_open_source: "true", source_availability_notes: "", pricing_model: "free", pricing_details: "free forever", pricing_evidence_sources: [] },
          summary: { short_markdown_snippet: "", tags_for_llm: ["ai", "tooling space"] },
          health: { last_commit_date: "2023-10-01", open_issues_count: 0, sustainability_level: "Green", sustainability_reasoning: "very active", maintenance_score: 95 }
        }
      }
    ];

    const result = generateMarkdownKB(repos);

    expect(result).toContain("### [owner/analyzed-repo](https://github.com/owner/analyzed-repo)");
    expect(result).toContain("**Type:** library");
    expect(result).toContain("**Domain:** test domain");
    expect(result).toContain("**Stack:** TypeScript");
    expect(result).toContain("**LLM / tools mentioned:** GPT-4, Claude");
    expect(result).toContain("**Role in my system:**\ncore tool");
    expect(result).toContain("**Smart idea:**\nbrilliant idea");
    expect(result).toContain("**Reasoning pattern:**\n- clever pattern\n- pattern 1\n- pattern 2");
    expect(result).toContain("**Problems and solutions:**");
    expect(result).toContain("prob 1\\n  - prob 2");
    expect(result).toContain("sol 1\\n  - sol 2");
    expect(result).toContain("**Real-world evidence:** STRONG");
    expect(result).toContain("**Real-world cases:** case 1");
    expect(result).toContain("**Limitations:** limitation 1");
    expect(result).toContain("**How to use it (high level):**\nCan be utilized based on its primary domain.");
    expect(result).toContain("**Relationships:**");
    expect(result).toContain("- Works well with: integrates with X");
    expect(result).toContain("- Alternatives to: other/repo");
    expect(result).toContain("**Licensing & pricing:**");
    expect(result).toContain("- License: MIT");
    expect(result).toContain("- Pricing: free");
    expect(result).toContain("- Notes: free forever");
    expect(result).toContain("**Security / supply-chain notes:**");
    expect(result).toContain("- **Risk level:** low");
    expect(result).toContain("- **Indicators:** `verified`, `signed`");
    expect(result).toContain("- **Why:** seems safe");
    expect(result).toContain("**Health & Sustainability:**");
    expect(result).toContain("- **Status:** Green (very active)");
    expect(result).toContain("- **Maintenance Score:** 95/100");
    expect(result).toContain("- **Last Commit:** 2023-10-01");
    expect(result).toContain("**Tags:**\n#ai #tooling space");
  });
