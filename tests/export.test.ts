import { expect, test, describe } from "bun:test";
import { generateMarkdownKB } from "../lib/export";
import { RepoRecord } from "../lib/db";

describe("generateMarkdownKB", () => {
  const getMockRepo = (id: string, status: RepoRecord['status'], overrides: Partial<RepoRecord> = {}): RepoRecord => ({
    id,
    name: `repo-${id}`,
    owner: "user",
    html_url: `https://github.com/user/repo-${id}`,
    description: `Description for ${id}`,
    pushedAt: "2023-01-01T00:00:00Z",
    lastCommitSha: "sha",
    defaultBranch: "main",
    status,
    ...overrides
  });

  test("should filter out repos that are not fetched or analyzed", () => {
    const repos: RepoRecord[] = [
      getMockRepo("pending-1", "pending"),
      getMockRepo("fetched-1", "fetched"),
      getMockRepo("analyzed-1", "analyzed"),
      getMockRepo("failed-1", "failed"),
    ];

    const md = generateMarkdownKB(repos);

    expect(md).not.toContain("pending-1");
    expect(md).toContain("fetched-1");
    expect(md).toContain("analyzed-1");
    expect(md).not.toContain("failed-1");
  });

  test("should include YAML frontmatter and global summary", () => {
    const md = generateMarkdownKB([]);

    expect(md).toContain("---");
    expect(md).toContain("title: GitHub Stars Knowledge Base");
    expect(md).toContain("version: 1");
    expect(md).toContain("# Global Summary");
    expect(md).toContain("## Tools & Code Repositories");
    expect(md).toContain("## Knowledge & Analysis Repositories");
  });

  test("should categorize into Knowledge & Analysis if books_reports is valid", () => {
    const toolsRepo = getMockRepo("tool-1", "analyzed", {
      analysisResult: {
        basic: { type: "library", domain: "AI", primary_language: "TypeScript", topics: [] },
        smart_idea: { smart_idea: "idea", reasoning_pattern: "pattern", transferable_patterns: [] },
        problems: { problems_addressed: [], solutions_proposed: [], real_world_evidence: "none", real_world_cases: [], evidence_sources_internal: [], evidence_sources_external: [] },
        gaps: { known_limitations: [], likely_missing_cases: [], open_questions: [] },
        ai_role: { role_in_system: "role", llm_and_tools_mentioned: [], integration_patterns: [], related_repos: [] },
        security: { security_risk_level: "none", security_risk_reasoning: "none", security_indicators: [] },
        commercial: { license_spdx: "MIT", is_open_source: "true", source_availability_notes: "notes", pricing_model: "free", pricing_details: "free", pricing_evidence_sources: [] },
        summary: { short_markdown_snippet: "snippet", tags_for_llm: [] },
        health: { last_commit_date: "date", open_issues_count: 0 }
      }
    });

    const knowledgeRepo = getMockRepo("knowledge-1", "analyzed", {
      analysisResult: {
        basic: { type: "book", domain: "AI", primary_language: "English", topics: [] },
        smart_idea: { smart_idea: "idea", reasoning_pattern: "pattern", transferable_patterns: [] },
        problems: { problems_addressed: [], solutions_proposed: [], real_world_evidence: "none", real_world_cases: [], evidence_sources_internal: [], evidence_sources_external: [] },
        gaps: { known_limitations: [], likely_missing_cases: [], open_questions: [] },
        ai_role: { role_in_system: "role", llm_and_tools_mentioned: [], integration_patterns: [], related_repos: [] },
        books_reports: { resource_type: "book", main_concepts: [], how_to_use_as_reference: "reference" },
        security: { security_risk_level: "none", security_risk_reasoning: "none", security_indicators: [] },
        commercial: { license_spdx: "MIT", is_open_source: "true", source_availability_notes: "notes", pricing_model: "free", pricing_details: "free", pricing_evidence_sources: [] },
        summary: { short_markdown_snippet: "snippet", tags_for_llm: [] },
        health: { last_commit_date: "date", open_issues_count: 0 }
      }
    });

    const md = generateMarkdownKB([toolsRepo, knowledgeRepo]);

    const toolsSectionIndex = md.indexOf("## Tools & Code Repositories");
    const knowledgeSectionIndex = md.indexOf("## Knowledge & Analysis Repositories");

    const toolsRepoIndex = md.indexOf("tool-1");
    const knowledgeRepoIndex = md.indexOf("knowledge-1");

    expect(toolsRepoIndex).toBeGreaterThan(toolsSectionIndex);
    expect(toolsRepoIndex).toBeLessThan(knowledgeSectionIndex);

    expect(knowledgeRepoIndex).toBeGreaterThan(knowledgeSectionIndex);
  });

  test("should format fallback structure without analysis result correctly", () => {
    const repo = getMockRepo("un-analyzed", "fetched", {
      fetchedContext: {
        readme: "This is a long readme string that should be truncated to test the deep context snippet feature...",
        githubTopics: ["ai", "react"],
        githubLanguage: "TypeScript",
        githubLicense: "MIT"
      },
      metrics: {
        open_issues_count: 10,
        stargazers_count: 42,
        forks_count: 5
      }
    });

    const md = generateMarkdownKB([repo]);

    expect(md).toContain("### [un-analyzed](https://github.com/user/repo-un-analyzed)");
    expect(md).toContain("**Type:** Unknown (Fast Sync)");
    expect(md).toContain("**Domain:** ai, react");
    expect(md).toContain("**Stack:** TypeScript");
    expect(md).toContain("**Description:**\nDescription for un-analyzed");
    expect(md).toContain("This is a long readme string");
    expect(md).toContain("- Stars: 42");
    expect(md).toContain("- Forks: 5");
    expect(md).toContain("- License: MIT");
  });

  test("should format rich structure with analysis result correctly", () => {
    const repo = getMockRepo("analyzed-rich", "analyzed", {
      analysisResult: {
        basic: { type: "agent-framework", domain: "LLM Orchestration", primary_language: "Python", topics: [] },
        smart_idea: { smart_idea: "Genius idea", reasoning_pattern: "Deductive", transferable_patterns: ["Pattern A", "Pattern B"] },
        problems: { problems_addressed: ["Problem 1"], solutions_proposed: ["Solution 1"], real_world_evidence: "strong", real_world_cases: ["Case 1"], evidence_sources_internal: [], evidence_sources_external: [] },
        gaps: { known_limitations: ["Limitation 1"], likely_missing_cases: [], open_questions: [] },
        ai_role: { role_in_system: "Core orchestrator", llm_and_tools_mentioned: ["GPT-4", "Search"], integration_patterns: ["LangChain"], related_repos: ["AutoGPT"] },
        security: { security_risk_level: "low", security_risk_reasoning: "Looks safe", security_indicators: ["Has CI", "Signed commits"] },
        commercial: { license_spdx: "Apache-2.0", is_open_source: "true", source_availability_notes: "notes", pricing_model: "free", pricing_details: "Completely free", pricing_evidence_sources: [] },
        summary: { short_markdown_snippet: "snippet", tags_for_llm: ["agent", "python"] },
        health: { last_commit_date: "2023-10-01", open_issues_count: 0, sustainability_level: "Green", sustainability_reasoning: "Active community", maintenance_score: 95 }
      }
    });

    const md = generateMarkdownKB([repo]);

    expect(md).toContain("### [analyzed-rich](https://github.com/user/repo-analyzed-rich)");
    expect(md).toContain("**Type:** agent-framework");
    expect(md).toContain("**Domain:** LLM Orchestration");
    expect(md).toContain("**Stack:** Python");
    expect(md).toContain("**LLM / tools mentioned:** GPT-4, Search");
    expect(md).toContain("Core orchestrator");
    expect(md).toContain("Genius idea");
    expect(md).toContain("- Deductive");
    expect(md).toContain("- Pattern A\n- Pattern B");
    expect(md).toContain("- Problem 1");
    expect(md).toContain("- Solution 1");
    expect(md).toContain("**Real-world evidence:** STRONG");
    expect(md).toContain("**Real-world cases:** Case 1");
    expect(md).toContain("**Limitations:** Limitation 1");
    expect(md).toContain("Works well with: LangChain");
    expect(md).toContain("Alternatives to: AutoGPT");
    expect(md).toContain("- License: Apache-2.0");
    expect(md).toContain("- Pricing: free");
    expect(md).toContain("- Notes: Completely free");
    expect(md).toContain("**Risk level:** low");
    expect(md).toContain("`Has CI`, `Signed commits`");
    expect(md).toContain("**Why:** Looks safe");
    expect(md).toContain("**Status:** Green (Active community)");
    expect(md).toContain("**Maintenance Score:** 95/100");
    expect(md).toContain("#agent #python");
  });
});
