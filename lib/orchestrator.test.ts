import { expect, test, describe } from 'bun:test';
import { filterSemanticallyRelevantRepos } from './orchestrator';
import { RepoRecord } from './db';
import { ProviderConfig } from './ai';

function createDummyRepo(id: number, overrides?: Partial<RepoRecord>): RepoRecord {
    return {
        id: `owner/repo-${id}`,
        name: `repo-${id}`,
        owner: 'owner',
        html_url: `https://github.com/owner/repo-${id}`,
        description: `This is dummy repo ${id}`,
        pushedAt: new Date().toISOString(),
        lastCommitSha: 'abcdef1234567890',
        defaultBranch: 'main',
        status: 'analyzed',
        ...overrides
    };
}

const dummyProviderConfig: ProviderConfig = {
    provider: 'test-provider',
    key: 'test-key'
};

describe('filterSemanticallyRelevantRepos', () => {
    test('returns original array if length <= 30 without filtering', async () => {
        // Create 5 repos
        const repos = Array.from({ length: 5 }, (_, i) => createDummyRepo(i));

        const result = await filterSemanticallyRelevantRepos(
            repos,
            "Build a react app",
            dummyProviderConfig
        );

        expect(result.length).toBe(5);
        expect(result).toEqual(repos);
    });

    test('scores and ranks analyzed repositories based on match, health, and ai_role', async () => {
        // Create 35 dummy repos with some basic text
        const repos = Array.from({ length: 35 }, (_, i) => createDummyRepo(i));

        // Repo 5: Match in description and domain
        repos[5].analysisResult = {
            basic: { domain: 'React framework', type: 'library', primary_language: 'ts', topics: [] },
            smart_idea: { smart_idea: '', reasoning_pattern: '', transferable_patterns: [] },
            problems: { problems_addressed: ['frontend mapping'], solutions_proposed: [], real_world_evidence: 'none', real_world_cases: [], evidence_sources_internal: [], evidence_sources_external: [] },
            gaps: { known_limitations: [], likely_missing_cases: [], open_questions: [] },
            ai_role: { role_in_system: '', llm_and_tools_mentioned: [], integration_patterns: [], related_repos: [] },
            security: { security_risk_level: 'none', security_risk_reasoning: '', security_indicators: [] },
            commercial: { license_spdx: '', is_open_source: 'true', source_availability_notes: '', pricing_model: 'free', pricing_details: '', pricing_evidence_sources: [] },
            summary: { short_markdown_snippet: '', tags_for_llm: [] },
            health: { sustainability_level: 'Amber' }
        } as any;
        repos[5].description = 'Building mapping tools';

        // Repo 10: Match in smart_idea + high health boost
        repos[10].analysisResult = {
            basic: { domain: '', type: '', primary_language: '', topics: [] },
            smart_idea: { smart_idea: 'advanced mapping for react', reasoning_pattern: '', transferable_patterns: [] },
            problems: { problems_addressed: [], solutions_proposed: [], real_world_evidence: 'none', real_world_cases: [], evidence_sources_internal: [], evidence_sources_external: [] },
            gaps: { known_limitations: [], likely_missing_cases: [], open_questions: [] },
            ai_role: { role_in_system: '', llm_and_tools_mentioned: [], integration_patterns: [], related_repos: [] },
            security: { security_risk_level: 'none', security_risk_reasoning: '', security_indicators: [] },
            commercial: { license_spdx: '', is_open_source: 'true', source_availability_notes: '', pricing_model: 'free', pricing_details: '', pricing_evidence_sources: [] },
            summary: { short_markdown_snippet: '', tags_for_llm: [] },
            health: { sustainability_level: 'Green' } // +2 boost
        } as any;

        // Repo 20: Match in problems_addressed + ai_role boost
        repos[20].analysisResult = {
            basic: { domain: '', type: '', primary_language: '', topics: [] },
            smart_idea: { smart_idea: '', reasoning_pattern: '', transferable_patterns: [] },
            problems: { problems_addressed: ['mapping data efficiently'], solutions_proposed: [], real_world_evidence: 'none', real_world_cases: [], evidence_sources_internal: [], evidence_sources_external: [] },
            gaps: { known_limitations: [], likely_missing_cases: [], open_questions: [] },
            ai_role: { role_in_system: 'Handles geospatial mapping data', llm_and_tools_mentioned: [], integration_patterns: [], related_repos: [] }, // +1 boost
            security: { security_risk_level: 'none', security_risk_reasoning: '', security_indicators: [] },
            commercial: { license_spdx: '', is_open_source: 'true', source_availability_notes: '', pricing_model: 'free', pricing_details: '', pricing_evidence_sources: [] },
            summary: { short_markdown_snippet: '', tags_for_llm: [] },
            health: { sustainability_level: 'Amber' }
        } as any;

        // Repo 30: Massive match + boosts
        repos[30].analysisResult = {
            basic: { domain: 'react map', type: '', primary_language: '', topics: [] },
            smart_idea: { smart_idea: 'react mapping', reasoning_pattern: '', transferable_patterns: [] },
            problems: { problems_addressed: ['react mapping'], solutions_proposed: [], real_world_evidence: 'none', real_world_cases: [], evidence_sources_internal: [], evidence_sources_external: [] },
            gaps: { known_limitations: [], likely_missing_cases: [], open_questions: [] },
            ai_role: { role_in_system: 'mapping', llm_and_tools_mentioned: [], integration_patterns: [], related_repos: [] }, // +1 boost
            security: { security_risk_level: 'none', security_risk_reasoning: '', security_indicators: [] },
            commercial: { license_spdx: '', is_open_source: 'true', source_availability_notes: '', pricing_model: 'free', pricing_details: '', pricing_evidence_sources: [] },
            summary: { short_markdown_snippet: '', tags_for_llm: [] },
            health: { sustainability_level: 'Green' } // +2 boost
        } as any;
        repos[30].description = 'react mapping tool';


        const projectIdea = "Build a React component for mapping";
        // ideaWords (> 3): "build", "react", "component", "mapping"

        const result = await filterSemanticallyRelevantRepos(
            repos,
            projectIdea,
            dummyProviderConfig
        );

        // Result should be truncated to 30 items
        expect(result.length).toBe(30);

        // The most highly matched repo (30) should be first
        expect(result[0].id).toBe('owner/repo-30');

        // Other matched repos should be near the top
        const topIds = result.slice(0, 4).map(r => r.id);
        expect(topIds).toContain('owner/repo-5');
        expect(topIds).toContain('owner/repo-10');
        expect(topIds).toContain('owner/repo-20');
        expect(topIds).toContain('owner/repo-30');
    });
    test('scores unanalyzed repositories based on fallback fields (description, name, topics, readme)', async () => {
        const repos = Array.from({ length: 35 }, (_, i) => createDummyRepo(i, { status: 'fetched', analysisResult: undefined }));

        // Repo 1: match in name
        repos[1].name = 'react-mapping-lib';

        // Repo 2: match in description
        repos[2].description = 'A react component for mapping';

        // Repo 3: match in topics
        repos[3].fetchedContext = {
            githubTopics: ['react', 'mapping', 'component'],
            readme: 'Some random readme',
        };

        // Repo 4: match in readme
        repos[4].fetchedContext = {
            readme: 'This library lets you build a react component for mapping very easily. We focus on mapping and react components.',
        };

        const projectIdea = "Build a React component for mapping";

        const result = await filterSemanticallyRelevantRepos(
            repos,
            projectIdea,
            dummyProviderConfig
        );

        expect(result.length).toBe(30);

        const topIds = result.slice(0, 4).map(r => r.id);
        expect(topIds).toContain('owner/repo-1'); // Actually, name matches 2 words
        expect(topIds).toContain('owner/repo-2'); // Description matches
        expect(topIds).toContain('owner/repo-3'); // Topics match
        expect(topIds).toContain('owner/repo-4'); // Readme matches
    });

    test('handles case-insensitivity and words > 3 characters', async () => {
        const repos = Array.from({ length: 35 }, (_, i) => createDummyRepo(i));

        // Set one repo to match short words only
        repos[1].description = 'The and for the but';

        // Set one repo to match a long word in a different case
        repos[2].description = 'ExTRemely SpeCIalized mAPpiNG';

        const projectIdea = 'the and for extremely specialized mapping';
        // Words > 3 chars: "extremely", "specialized", "mapping"

        const result = await filterSemanticallyRelevantRepos(
            repos,
            projectIdea,
            dummyProviderConfig
        );

        // Repo 2 should be ranked high because it matches 3 long words regardless of case
        expect(result[0].id).toBe('owner/repo-2');

        // Repo 1 matches short words ("the", "and", "for"), which should be ignored by the filter
        // Meaning its score will be 0, so it shouldn't be specifically boosted above repo 3, 4, etc.
        // Let's just ensure it's not the top result
        expect(result[0].id).not.toBe('owner/repo-1');
    });

    test('calls saveOrchestratorProgress with filtering and filtered stages', async () => {
        // Because of the way exports and spyOn work in bun, we actually just mock the localStorage
        // Since the orchestrator calls `saveOrchestratorProgress` directly (not via an object), spying on it
        // from outside might not catch internal calls if it's imported in the same module.
        // However, the function accesses `localStorage.setItem`.

        let savedData: any = {};
        const mockSetItem = (key: string, value: string) => {
            savedData[key] = value;
        };

        const originalSetItem = globalThis.localStorage?.setItem;

        // Setup mock
        Object.defineProperty(globalThis, 'localStorage', {
            value: { setItem: mockSetItem, getItem: () => null },
            writable: true
        });

        const repos = Array.from({ length: 35 }, (_, i) => createDummyRepo(i));
        const projectIdea = 'Test project idea';

        const result = await filterSemanticallyRelevantRepos(
            repos,
            projectIdea,
            dummyProviderConfig
        );

        expect(savedData['orchestrator_progress']).toBeDefined();

        const parsed = JSON.parse(savedData['orchestrator_progress']);
        // The last save should be the 'filtered' stage because length > 30
        expect(parsed.stage).toBe('filtered');
        expect(parsed.projectIdea).toBe(projectIdea);
        expect(parsed.filteredRepoIds.length).toBe(30);

        // Restore mock
        if (originalSetItem) {
            Object.defineProperty(globalThis, 'localStorage', {
                value: { setItem: originalSetItem },
                writable: true
            });
        }
    });
});
