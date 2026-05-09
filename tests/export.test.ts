import { expect, test, describe, beforeAll, afterAll } from "bun:test";
import { setSystemTime } from "bun:test";
import { generateMarkdownKB } from "../lib/export";
import { RepoRecord } from "../lib/db";

describe("generateMarkdownKB", () => {
    beforeAll(() => {
        setSystemTime(new Date("2025-05-09T15:00:00.000Z"));
    });

    afterAll(() => {
        setSystemTime(); // Reset
    });

    const mockToolRepo: RepoRecord = {
        id: "owner/tool-repo",
        name: "tool-repo",
        owner: "owner",
        html_url: "https://github.com/owner/tool-repo",
        description: "A great tool",
        pushedAt: "2025-01-01T00:00:00Z",
        lastCommitSha: "sha123",
        defaultBranch: "main",
        status: "analyzed",
        metrics: {
            stargazers_count: 100,
            forks_count: 50,
            open_issues_count: 5
        },
        analysisResult: {
            basic: {
                type: "Tool",
                domain: "AI",
                primary_language: "TypeScript",
                topics: ["ai", "agents"]
            },
            ai_role: {
                role_in_system: "Core component",
                llm_and_tools_mentioned: ["GPT-4"],
                integration_patterns: ["SDK"],
                related_repos: ["other/repo"]
            },
            smart_idea: {
                smart_idea: "Use agents for everything",
                reasoning_pattern: "Chain of thought",
                transferable_patterns: ["Recursive tasks"]
            },
            problems: {
                problems_addressed: ["Complexity"],
                solutions_proposed: ["Simplicity"],
                real_world_evidence: "strong",
                real_world_cases: ["Company X"],
                evidence_sources_internal: [],
                evidence_sources_external: []
            },
            gaps: {
                known_limitations: ["Slow"],
                likely_missing_cases: [],
                open_questions: []
            },
            security: {
                security_risk_level: "low",
                security_risk_reasoning: "Safe",
                security_indicators: ["audit"]
            },
            commercial: {
                license_spdx: "MIT",
                is_open_source: "true",
                source_availability_notes: "",
                pricing_model: "free",
                pricing_details: "Always free",
                pricing_evidence_sources: []
            },
            summary: {
                short_markdown_snippet: "Snippet",
                tags_for_llm: ["ai", "fast-tool"]
            },
            health: {
                last_commit_date: "2025-01-01",
                maintenance_score: 90,
                sustainability_level: "Green",
                sustainability_reasoning: "Healthy",
                open_issues_count: 5
            }
        }
    };

    const mockKnowledgeRepo: RepoRecord = {
        id: "owner/knowledge-repo",
        name: "knowledge-repo",
        owner: "owner",
        html_url: "https://github.com/owner/knowledge-repo",
        description: "A great report",
        pushedAt: "2025-01-01T00:00:00Z",
        lastCommitSha: "sha456",
        defaultBranch: "main",
        status: "analyzed",
        analysisResult: {
            basic: {
                type: "Research",
                domain: "LLMs",
                primary_language: "Markdown",
                topics: ["research"]
            },
            ai_role: {
                role_in_system: "Knowledge source",
                llm_and_tools_mentioned: [],
                integration_patterns: [],
                related_repos: []
            },
            smart_idea: {
                smart_idea: "Data is all you need",
                reasoning_pattern: "Empirical",
                transferable_patterns: []
            },
            problems: {
                problems_addressed: ["Lack of data"],
                solutions_proposed: ["More data"],
                real_world_evidence: "weak",
                real_world_cases: [],
                evidence_sources_internal: [],
                evidence_sources_external: []
            },
            gaps: {
                known_limitations: [],
                likely_missing_cases: [],
                open_questions: []
            },
            security: {
                security_risk_level: "none",
                security_risk_reasoning: "Data only",
                security_indicators: []
            },
            commercial: {
                license_spdx: "CC-BY-4.0",
                is_open_source: "true",
                source_availability_notes: "",
                pricing_model: "free",
                pricing_details: "",
                pricing_evidence_sources: []
            },
            summary: {
                short_markdown_snippet: "Paper snippet",
                tags_for_llm: ["research", "data"]
            },
            health: {
                last_commit_date: "2025-02-01",
                maintenance_score: 100,
                sustainability_level: "Green",
                sustainability_reasoning: "Static",
                open_issues_count: 0
            },
            books_reports: {
                resource_type: "Research Paper",
                main_concepts: ["Concept A"],
                how_to_use_as_reference: "Read it carefully"
            }
        }
    };

    const mockFetchedRepo: RepoRecord = {
        id: "owner/fast-sync-repo",
        name: "fast-sync-repo",
        owner: "owner",
        html_url: "https://github.com/owner/fast-sync-repo",
        description: "Not analyzed yet",
        pushedAt: "2025-01-01T00:00:00Z",
        lastCommitSha: "sha789",
        defaultBranch: "main",
        status: "fetched",
        fetchedContext: {
            readme: "This is a README content",
            githubTopics: ["topic1"],
            githubLanguage: "Go",
            githubLicense: "Apache-2.0"
        },
        metrics: {
            stargazers_count: 10,
            forks_count: 2,
            open_issues_count: 1
        }
    };

    const mockPendingRepo: RepoRecord = {
        id: "owner/pending-repo",
        name: "pending-repo",
        owner: "owner",
        html_url: "https://github.com/owner/pending-repo",
        description: "Pending",
        pushedAt: "2025-01-01T00:00:00Z",
        lastCommitSha: "sha000",
        defaultBranch: "main",
        status: "pending"
    };

    test("should correctly group and format repos", () => {
        const repos = [mockToolRepo, mockKnowledgeRepo, mockFetchedRepo, mockPendingRepo];
        const result = generateMarkdownKB(repos);

        // Check YAML frontmatter
        expect(result).toContain("generated_at: 2025-05-09T15:00:00.000Z");

        // Check sections
        expect(result).toContain("## Tools & Code Repositories");
        expect(result).toContain("## Knowledge & Analysis Repositories");

        // Tool repo should be in Tools & Code
        const toolsSection = result.split("## Tools & Code Repositories")[1].split("## Knowledge & Analysis Repositories")[0];
        expect(toolsSection).toContain("### [owner/tool-repo]");
        expect(toolsSection).toContain("**Type:** Tool");
        expect(toolsSection).toContain("**Stack:** TypeScript");

        // Knowledge repo should be in Knowledge & Analysis
        const knowledgeSection = result.split("## Knowledge & Analysis Repositories")[1];
        expect(knowledgeSection).toContain("### [owner/knowledge-repo]");
        expect(knowledgeSection).toContain("**Type:** Research");
        expect(knowledgeSection).toContain("**How to use it (high level):**\nRead it carefully");

        // Fetched repo (no analysis) should be in Tools & Code (default)
        expect(toolsSection).toContain("### [owner/fast-sync-repo]");
        expect(toolsSection).toContain("**Type:** Unknown (Fast Sync)");
        expect(toolsSection).toContain("**Stack:** Go");

        // Pending repo should be filtered out
        expect(result).not.toContain("owner/pending-repo");
    });

    test("should handle empty repo list", () => {
        const result = generateMarkdownKB([]);
        expect(result).toContain("GitHub Stars Knowledge Base");
        expect(result).toContain("## Tools & Code Repositories\n\n## Knowledge & Analysis Repositories\n\n");
    });

    test("should handle missing analysis fields gracefully", () => {
        const incompleteRepo: RepoRecord = {
            ...mockToolRepo,
            id: "owner/incomplete",
            analysisResult: {
                ...mockToolRepo.analysisResult!,
                ai_role: {} as any,
                smart_idea: {} as any,
                problems: {} as any,
                security: {} as any,
                health: {} as any,
                summary: {} as any,
                commercial: {} as any,
                basic: {} as any
            }
        };

        const result = generateMarkdownKB([incompleteRepo]);
        expect(result).toContain("### [owner/incomplete]");
        // It shouldn't crash
    });

    test("should check for suspected escaping bugs", () => {
        const repos = [mockToolRepo];
        const result = generateMarkdownKB(repos);

        // Checking for literal \n (two characters: backslash and n) in the output
        // In the received string it looked like \\n but it was likely escaped for display or it was literal \n.
        // If I want to ensure it's a REAL newline and not the characters \ and n:
        expect(result).not.toMatch(/\\n/);

        // Checking for literal \\s in tags
        // Based on code: .map(t => `#${t.replace(/\\s+/g, '-')}`)
        // If the tag has a space, and the regex is literally \s (backslash and s), it won't match the space.
        const tagRepo: RepoRecord = {
            ...mockToolRepo,
            id: "owner/tag-repo",
            analysisResult: {
                ...mockToolRepo.analysisResult!,
                summary: {
                    ...mockToolRepo.analysisResult!.summary,
                    tags_for_llm: ["tag with space"]
                }
            }
        };
        const tagResult = generateMarkdownKB([tagRepo]);
        // If replace worked correctly (with \s), it should be #tag-with-space
        // If it used literal \s, it would be #tag with space
        expect(tagResult).toContain("#tag-with-space");
    });
});
