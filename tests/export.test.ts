import { describe, expect, test } from "bun:test";
import { generateMarkdownKB } from "../lib/export";
import type { RepoRecord } from "../lib/db";

describe("generateMarkdownKB", () => {
    test("should generate a KB with no repos", () => {
        const md = generateMarkdownKB([]);

        expect(md).toContain("---");
        expect(md).toContain("title: GitHub Stars Knowledge Base");
        expect(md).toContain("# Global Summary");
        expect(md).toContain("## Tools & Code Repositories");
        expect(md).toContain("## Knowledge & Analysis Repositories");
    });

    test("should ignore repos that are not 'analyzed' or 'fetched'", () => {
        const repos: RepoRecord[] = [
            { id: "owner/repo1", name: "repo1", owner: "owner", html_url: "url1", description: "desc", pushedAt: "2023", lastCommitSha: "sha", defaultBranch: "main", status: "pending" },
            { id: "owner/repo2", name: "repo2", owner: "owner", html_url: "url2", description: "desc", pushedAt: "2023", lastCommitSha: "sha", defaultBranch: "main", status: "failed" },
            { id: "owner/repo3", name: "repo3", owner: "owner", html_url: "url3", description: "desc", pushedAt: "2023", lastCommitSha: "sha", defaultBranch: "main", status: "analyzing" },
        ];

        const md = generateMarkdownKB(repos);

        // Ensure no repos are rendered
        expect(md).not.toContain("owner/repo1");
        expect(md).not.toContain("owner/repo2");
        expect(md).not.toContain("owner/repo3");
    });

    test("should categorize a fetched repo as Tools & Code", () => {
        const repos: RepoRecord[] = [
            {
                id: "owner/repo1",
                name: "repo1",
                owner: "owner",
                html_url: "https://github.com/owner/repo1",
                description: "Test description",
                pushedAt: "2023",
                lastCommitSha: "sha",
                defaultBranch: "main",
                status: "fetched",
                metrics: { stargazers_count: 10, forks_count: 2, open_issues_count: 0 },
                fetchedContext: { readme: "This is a readme", githubTopics: ["test"], githubLanguage: "TypeScript", githubLicense: "MIT" }
            }
        ];

        const md = generateMarkdownKB(repos);

        expect(md).toContain("## Tools & Code Repositories\n\n### [owner/repo1]");
        expect(md).not.toContain("## Knowledge & Analysis Repositories\n\n### [owner/repo1]");
        expect(md).toContain("**Type:** Unknown (Fast Sync)");
        expect(md).toContain("**Domain:** test");
        expect(md).toContain("**Stack:** TypeScript");
        expect(md).toContain("- Stars: 10");
    });

    test("should categorize as Knowledge & Analysis when books_reports specifies it", () => {
        const repos: RepoRecord[] = [
            {
                id: "owner/repo-knowledge",
                name: "repo-knowledge",
                owner: "owner",
                html_url: "https://github.com/owner/repo-knowledge",
                description: "Book repo",
                pushedAt: "2023",
                lastCommitSha: "sha",
                defaultBranch: "main",
                status: "analyzed",
                analysisResult: {
                    basic: { domain: "AI", type: "Book", primary_language: "Markdown", topics: [] },
                    smart_idea: { smart_idea: "idea", reasoning_pattern: "pattern", transferable_patterns: [] },
                    problems: { problems_addressed: [], solutions_proposed: [], real_world_evidence: "none", real_world_cases: [], evidence_sources_internal: [], evidence_sources_external: [] },
                    gaps: { known_limitations: [], likely_missing_cases: [], open_questions: [] },
                    ai_role: { role_in_system: "none", llm_and_tools_mentioned: [], integration_patterns: [], related_repos: [] },
                    books_reports: { resource_type: "book", main_concepts: [], how_to_use_as_reference: "Read it" },
                    security: { security_risk_level: "none", security_risk_reasoning: "none", security_indicators: [] },
                    commercial: { license_spdx: "MIT", is_open_source: "true", source_availability_notes: "", pricing_model: "free", pricing_details: "", pricing_evidence_sources: [] },
                    summary: { short_markdown_snippet: "", tags_for_llm: ["book"] },
                    health: { last_commit_date: "2023", open_issues_count: 0, sustainability_level: "Green", maintenance_score: 100 }
                }
            }
        ];

        const md = generateMarkdownKB(repos);

        expect(md).toContain("## Knowledge & Analysis Repositories\n\n### [owner/repo-knowledge]");
        expect(md).not.toContain("## Tools & Code Repositories\n\n### [owner/repo-knowledge]");
        expect(md).toContain("**Type:** Book");
        expect(md).toContain("**Domain:** AI");
        expect(md).toContain("#book");
    });

    test("should default to Tools & Code when resource_type is unknown or empty", () => {
        const repos: RepoRecord[] = [
            {
                id: "owner/repo-tools",
                name: "repo-tools",
                owner: "owner",
                html_url: "https://github.com/owner/repo-tools",
                description: "Tool repo",
                pushedAt: "2023",
                lastCommitSha: "sha",
                defaultBranch: "main",
                status: "analyzed",
                analysisResult: {
                    basic: { domain: "AI", type: "Tool", primary_language: "TS", topics: [] },
                    smart_idea: { smart_idea: "idea", reasoning_pattern: "pattern", transferable_patterns: [] },
                    problems: { problems_addressed: [], solutions_proposed: [], real_world_evidence: "none", real_world_cases: [], evidence_sources_internal: [], evidence_sources_external: [] },
                    gaps: { known_limitations: [], likely_missing_cases: [], open_questions: [] },
                    ai_role: { role_in_system: "none", llm_and_tools_mentioned: [], integration_patterns: [], related_repos: [] },
                    books_reports: { resource_type: "unknown", main_concepts: [], how_to_use_as_reference: "" },
                    security: { security_risk_level: "none", security_risk_reasoning: "none", security_indicators: [] },
                    commercial: { license_spdx: "MIT", is_open_source: "true", source_availability_notes: "", pricing_model: "free", pricing_details: "", pricing_evidence_sources: [] },
                    summary: { short_markdown_snippet: "", tags_for_llm: ["tool"] },
                    health: { last_commit_date: "2023", open_issues_count: 0, sustainability_level: "Green", maintenance_score: 100 }
                }
            }
        ];

        const md = generateMarkdownKB(repos);

        expect(md).toContain("## Tools & Code Repositories\n\n### [owner/repo-tools]");
        expect(md).not.toContain("## Knowledge & Analysis Repositories\n\n### [owner/repo-tools]");
    });

    test("formats detailed analyzed repo correctly", () => {
        const repos: RepoRecord[] = [
            {
                id: "full/repo",
                name: "repo",
                owner: "full",
                html_url: "https://github.com/full/repo",
                description: "A full repo",
                pushedAt: "2023",
                lastCommitSha: "sha",
                defaultBranch: "main",
                status: "analyzed",
                analysisResult: {
                    basic: { domain: "Web", type: "Framework", primary_language: "TypeScript", topics: [] },
                    smart_idea: { smart_idea: "Brilliant idea", reasoning_pattern: "Pattern X", transferable_patterns: ["Pattern Y"] },
                    problems: { problems_addressed: ["Problem 1"], solutions_proposed: ["Solution 1"], real_world_evidence: "strong", real_world_cases: ["Case 1"], evidence_sources_internal: [], evidence_sources_external: [] },
                    gaps: { known_limitations: ["Limit 1"], likely_missing_cases: [], open_questions: [] },
                    ai_role: { role_in_system: "Core", llm_and_tools_mentioned: ["GPT-4"], integration_patterns: ["Integrates with X"], related_repos: ["Other repo"] },
                    security: { security_risk_level: "low", security_risk_reasoning: "Looks safe", security_indicators: ["Indicator 1"] },
                    commercial: { license_spdx: "Apache-2.0", is_open_source: "true", source_availability_notes: "", pricing_model: "free", pricing_details: "Free forever", pricing_evidence_sources: [] },
                    summary: { short_markdown_snippet: "", tags_for_llm: ["web framework"] },
                    health: { last_commit_date: "2023-01-01", open_issues_count: 10, sustainability_level: "Green", sustainability_reasoning: "Good", maintenance_score: 90 }
                }
            }
        ];

        const md = generateMarkdownKB(repos);

        expect(md).toContain("### [full/repo](https://github.com/full/repo)");
        expect(md).toContain("**Type:** Framework");
        expect(md).toContain("**Domain:** Web");
        expect(md).toContain("**Stack:** TypeScript");
        expect(md).toContain("**LLM / tools mentioned:** GPT-4");
        expect(md).toContain("Brilliant idea");
        expect(md).toContain("- Pattern Y");
        expect(md).toContain("- **Problems addressed:** \\n  - Problem 1");
        expect(md).toContain("- **Solutions proposed:** \\n  - Solution 1");
        expect(md).toContain("- **Real-world evidence:** STRONG");
        expect(md).toContain("- **Real-world cases:** Case 1");
        expect(md).toContain("- **Limitations:** Limit 1");
        expect(md).toContain("- Works well with: Integrates with X");
        expect(md).toContain("- Alternatives to: Other repo");
        expect(md).toContain("- License: Apache-2.0");
        expect(md).toContain("- Pricing: free");
        expect(md).toContain("- Notes: Free forever");
        expect(md).toContain("- **Risk level:** low");
        expect(md).toContain("- **Indicators:** `Indicator 1`");
        expect(md).toContain("- **Status:** Green (Good)");
        expect(md).toContain("- **Maintenance Score:** 90/100");
        expect(md).toContain("#web\ framework");
    });
});
