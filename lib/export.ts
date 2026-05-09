import { RepoRecord } from "./db";

export function generateMarkdownKB(repos: RepoRecord[]): string {
    const fetchedRepos = repos.filter(r => r.status === 'analyzed' || r.status === 'fetched');

    // Grouping by type (Tools & Code vs Knowledge & Analysis)
    const toolsAndCode: RepoRecord[] = [];
    const knowledgeAndAnalysis: RepoRecord[] = [];

    for (const r of fetchedRepos) {
        // Simple heuristic: if books_reports is populated and relevant resource type, classify as Knowledge
        const isKnowledge = r.analysisResult?.books_reports?.resource_type && r.analysisResult.books_reports.resource_type !== 'unknown' && r.analysisResult.books_reports.resource_type !== '';
        
        if (isKnowledge) {
            knowledgeAndAnalysis.push(r);
        } else {
            toolsAndCode.push(r);
        }
    }

    const yamlFrontmatter = `---
title: GitHub Stars Knowledge Base
description: Curated map of my starred repositories for AI agents and multi-agent systems.
version: 1
generated_at: ${new Date().toISOString()}
sections:
  - tools_and_code
  - knowledge_and_analysis
---`;

    const globalSummary = `
# Global Summary

This knowledge base is an automatically generated, AI-curated index of GitHub stars. 
It maps tools, frameworks, and analyses into a structured format optimized for AI agents and RAG memory systems. 
It categorizes repos into Tools & Code vs Knowledge & Analysis, extracting smart ideas, integration patterns, security indicators, and evidence of real-world usage.

## Global Index

### Tools & Code
- [AI Proxies & Bridges](#ai-proxies--bridges)
- [Browser Extensions & Exporters](#browser-extensions--exporters)
- [Agent Frameworks & Runtimes](#agent-frameworks--runtimes)
- [Prompt & Skill Libraries](#prompt--skill-libraries)
- [Security & Tooling](#security--tooling)

### Knowledge & Analysis
- [Books & Handbooks](#books--handbooks)
- [Research Papers & Benchmarks](#research-papers--benchmarks)
- [Surveys & Overviews](#surveys--overviews)
- [Practical Guides & Analyses](#practical-guides--analyses)
`;

    let md = yamlFrontmatter + '\n' + globalSummary + '\n';

    md += `## Tools & Code Repositories\n\n`;
    for (const r of toolsAndCode) {
        md += generateRepoSection(r);
    }

    md += `## Knowledge & Analysis Repositories\n\n`;
    for (const r of knowledgeAndAnalysis) {
        md += generateRepoSection(r);
    }

    return md;
}

function generateRepoSection(r: RepoRecord): string {
    const res = r.analysisResult;
    
    if (!res) {
        return `### [${r.id}](${r.html_url})

**Type:** Unknown (Fast Sync)
**Domain:** ${r.fetchedContext?.githubTopics?.join(', ') || 'Unknown'}
**Stack:** ${r.fetchedContext?.githubLanguage || 'Unknown'}

**Description:**
${r.description || 'No description provided.'}

**Deep Context Snippet:**
\`\`\`
${(r.fetchedContext?.readme || '').slice(0, 500)}...
\`\`\`

**Metrics:**
- Stars: ${r.metrics?.stargazers_count || 0}
- Forks: ${r.metrics?.forks_count || 0}
- License: ${r.fetchedContext?.githubLicense || 'Unknown'}
`;
    }

    return `### [${r.id}](${r.html_url})

**Type:** ${res.basic.type}
**Domain:** ${res.basic.domain}
**Stack:** ${res.basic.primary_language}
**LLM / tools mentioned:** ${res.ai_role.llm_and_tools_mentioned?.join(', ')}

**Role in my system:**
${res.ai_role.role_in_system}

**Smart idea:**
${res.smart_idea.smart_idea}

**Reasoning pattern:**
- ${res.smart_idea.reasoning_pattern}
${res.smart_idea.transferable_patterns?.map(p => `- ${p}`).join('\n') || ''}

**Problems and solutions:**
- **Problems addressed:** \n  - ${res.problems.problems_addressed?.join('\n  - ')}
- **Solutions proposed:** \n  - ${res.problems.solutions_proposed?.join('\n  - ')}
- **Real-world evidence:** ${res.problems.real_world_evidence?.toUpperCase() || 'UNKNOWN'}
- **Real-world cases:** ${res.problems.real_world_cases?.join(', ') || 'None'}
- **Limitations:** ${res.gaps.known_limitations?.join(', ')}

**How to use it (high level):**
${res.books_reports?.how_to_use_as_reference || 'Can be utilized based on its primary domain.'}

**Relationships:**
- Works well with: ${res.ai_role.integration_patterns?.join(', ')}
- Alternatives to: ${res.ai_role.related_repos?.join(', ')}

**Licensing & pricing:**
- License: ${res.commercial.license_spdx || 'Unknown'}
- Pricing: ${res.commercial.pricing_model || 'Unknown'}
- Notes: ${res.commercial.pricing_details || ''}

**Security / supply-chain notes:**
- **Risk level:** ${res.security.security_risk_level || 'unknown'}
- **Indicators:** \`${(res.security.security_indicators || []).join('\`, \`') || 'none'}\`
- **Why:** ${res.security.security_risk_reasoning || 'No specific indicators identified.'}

**Health & Sustainability:**
- **Status:** ${res.health?.sustainability_level || 'Unknown'} (${res.health?.sustainability_reasoning || ''})
- **Maintenance Score:** ${res.health?.maintenance_score || 0}/100 
- **Last Commit:** ${res.health?.last_commit_date || r.lastCommitSha || 'Unknown'}

**Tags:**
${(res.summary.tags_for_llm || []).map(t => `#${t.replace(/\s+/g, '-')}`).join(' ')}

---

`;
}
