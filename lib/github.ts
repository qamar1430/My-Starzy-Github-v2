import { db, RepoRecord } from './db';
import { Octokit } from 'octokit';
import pLimit from 'p-limit';

export async function fetchStarredRepos(token: string, onProgress: (count: number) => void): Promise<RepoRecord[]> {
  const octokit = new Octokit({ auth: token });
  const iterator = octokit.paginate.iterator(octokit.rest.activity.listReposStarredByAuthenticatedUser, {
    per_page: 100,
  });

  let totalSaved = 0;
  const allSaved: RepoRecord[] = [];
  
  for await (const { data: repos } of iterator) {
    if (repos.length === 0) break;

    const records = repos.map((r: any) => ({
      id: r.full_name,
      name: r.name,
      owner: r.owner.login,
      html_url: r.html_url,
      description: r.description || '',
      pushedAt: r.pushed_at || r.updated_at || '',
      defaultBranch: r.default_branch || 'main',
      status: 'pending' as const,
      lastCommitSha: '', // Will be fetched during deep context phase
      metrics: {
        open_issues_count: r.open_issues_count,
        stargazers_count: r.stargazers_count,
        forks_count: r.forks_count,
      },
      fetchedContext: {
        readme: '',
        githubTopics: r.topics || [],
        githubLanguage: r.language || 'unknown',
        githubLicense: r.license?.spdx_id || 'unknown'
      }
    }));

    const existing = await db.repos.bulkGet(records.map((r: any) => r.id));
    const toPut: RepoRecord[] = records.map((r: any, i: number) => {
        const ex = existing[i];
        if (ex) {
            // Keep analyzed status if nothing changed functionally, but we upgrade DB model.
            // If the user wants to force re-fetch, we'll let deep context check the SHA.
            return {
                ...ex,
                description: r.description,
                pushedAt: r.pushedAt,
                defaultBranch: r.defaultBranch,
                metrics: r.metrics,
                fetchedContext: {
                  ...ex?.fetchedContext,
                  githubTopics: r.fetchedContext.githubTopics,
                  githubLanguage: r.fetchedContext.githubLanguage,
                  githubLicense: r.fetchedContext.githubLicense,
                  readme: ex?.fetchedContext?.readme || ''
                }
            };
        }
        return r;
    });

    await db.repos.bulkPut(toPut);
    allSaved.push(...toPut);
    totalSaved += toPut.length;
    onProgress(totalSaved);
  }
  return allSaved;
}

// Concurrency limiter for fetching raw context files
const fetchLimit = pLimit(3); // Reduced concurrency to be gentler on secondary rate limits

// Safely fetches file content or returns undef if missing
async function fetchRawFile(owner: string, name: string, token: string, path: string): Promise<string | undefined> {
  const res = await fetch(`https://api.github.com/repos/${owner}/${name}/contents/${path}`, {
       headers: {
           'Authorization': `Bearer ${token}`,
           'Accept': 'application/vnd.github.v3.raw'
       }
  });
  if (!res.ok) {
     if (res.status === 403 || res.status === 429) {
         throw new Error('RATE_LIMIT_EXCEEDED');
     }
     return undefined;
  }
  return await res.text();
}

async function fetchLatestCommitSha(octokit: Octokit, owner: string, name: string, branch: string): Promise<string> {
    try {
        const { data } = await octokit.rest.repos.getCommit({
            owner,
            repo: name,
            ref: branch
        });
        return data.sha;
    } catch(e: any) {
        if (e.status === 403 || e.status === 429) {
            throw new Error('RATE_LIMIT_EXCEEDED');
        }
        return '';
    }
}

export async function fetchRepoDeepContext(repo: RepoRecord, token: string): Promise<RepoRecord> {
   return fetchLimit(async () => {
      const octokit = new Octokit({ auth: token });
      
      const [sha, readme, dockerfile, packageJson, installScript, defaultWorkflow] = await Promise.all([
          fetchLatestCommitSha(octokit, repo.owner, repo.name, repo.defaultBranch),
          fetchRawFile(repo.owner, repo.name, token, 'README.md').then(r => r || fetchRawFile(repo.owner, repo.name, token, 'readme.md')).then(r => r || ''),
          fetchRawFile(repo.owner, repo.name, token, 'Dockerfile'),
          fetchRawFile(repo.owner, repo.name, token, 'package.json'),
          fetchRawFile(repo.owner, repo.name, token, 'install.sh'),
          fetchRawFile(repo.owner, repo.name, token, '.github/workflows/main.yml').then(r => r || fetchRawFile(repo.owner, repo.name, token, '.github/workflows/ci.yml'))
      ]);

      const updatedRecord: RepoRecord = {
          ...repo,
          lastCommitSha: sha,
          status: 'fetched', // Mark as fetched so it skips next time
          fetchedContext: {
              ...repo.fetchedContext,
              readme,
              dockerfile,
              packageJson,
              installScript,
              ciWorkflow: defaultWorkflow
          }
      };
      
      await db.repos.put(updatedRecord);
      return updatedRecord;
   });
}

// Batch processor that resumes from dexie where it left off
export async function processDeepContextBatch(token: string, onProgress: (done: number, total: number) => void): Promise<void> {
    const pendingRepos = await db.repos.where('status').equals('pending').toArray();
    let done = 0;
    const total = pendingRepos.length;
    
    if (total === 0) {
        onProgress(0, 0);
        return;
    }
    
    onProgress(done, total);

    const promises = pendingRepos.map(repo => {
        return fetchRepoDeepContext(repo, token).then(() => {
            done++;
            onProgress(done, total);
        });
    });

    try {
        await Promise.all(promises);
    } catch (e: any) {
        if (e.message === 'RATE_LIMIT_EXCEEDED') {
            console.warn("GitHub API rate limit exceeded. Pausing deeper fetch.");
            throw e; // Throw it up so UI can handle and inform user they can resume later
        }
        // Other errors can just let it continue or log it
    }
}
