/**
 * RepoCard Component — Displays a single GitHub repo with AI summary,
 * category, language, stars, and readability score.
 */

function RepoCard({ repo, onClick }) {
  var name = repo.name || repo.full_name || 'Unknown';
  var fullName = repo.full_name || name;
  var description = repo.description || repo.ai_summary || '';
  var language = repo.language || '';
  var stars = repo.stars || repo.stargazers_count || 0;
  var category = repo.category || '';
  var readabilityScore = repo.readability_score;
  var securityScore = repo.security_score;
  var url = repo.html_url || ('https://github.com/' + fullName);

  var langColors = {
    Python: '#3572A5', JavaScript: '#f1e05a', TypeScript: '#2b7489',
    Go: '#00ADD8', Rust: '#dea584', Java: '#b07219', 'C++': '#f34b7d',
    C: '#555555', Ruby: '#701516', PHP: '#4F5D95', Swift: '#ffac45',
    Kotlin: '#F18E33', Dart: '#00B4AB', Shell: '#89e051', HTML: '#e34c26',
    CSS: '#563d7c', Vue: '#41b883', Svelte: '#ff3e00',
  };

  var langColor = langColors[language] || '#6b7280';

  var categoryColors = {
    'AI/ML': '#8b5cf6', 'Web Dev': '#3b82f6', 'DevOps': '#10b981',
    'Security': '#ef4444', 'Data': '#f59e0b', 'Mobile': '#06b6d4',
    'CLI Tools': '#84cc16', 'Libraries': '#f97316', 'Frameworks': '#ec4899',
    'Other': '#6b7280',
  };
  var catColor = categoryColors[category] || '#6b7280';

  function handleClick(e) {
    if (e.target.tagName === 'A') return;
    onClick && onClick(repo);
  }

  return React.createElement('div', {
    className: 'repo-card rounded-lg border border-gray-800 bg-gray-900 p-4 hover:border-gray-600 transition-all cursor-pointer fade-in',
    onClick: handleClick
  },
    // Header
    React.createElement('div', { className: 'flex items-start justify-between gap-2 mb-2' },
      React.createElement('div', { className: 'flex-1 min-w-0' },
        React.createElement('a', {
          href: url,
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'text-sm font-semibold text-blue-400 hover:text-blue-300 truncate block'
        }, fullName)
      ),
      React.createElement('div', { className: 'flex items-center gap-1 text-xs text-yellow-400 shrink-0' },
        React.createElement('span', null, '⭐'),
        React.createElement('span', null, stars >= 1000 ? (stars / 1000).toFixed(1) + 'k' : stars)
      )
    ),

    // Description / AI Summary
    description && React.createElement('p', {
      className: 'text-xs text-gray-400 mb-3 line-clamp-2',
      style: { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }
    }, description),

    // Footer: language + category + scores
    React.createElement('div', { className: 'flex items-center gap-2 flex-wrap' },
      language && React.createElement('div', { className: 'flex items-center gap-1' },
        React.createElement('div', {
          className: 'w-2.5 h-2.5 rounded-full',
          style: { background: langColor }
        }),
        React.createElement('span', { className: 'text-xs text-gray-400' }, language)
      ),
      category && React.createElement('span', {
        className: 'text-xs px-1.5 py-0.5 rounded',
        style: { background: catColor + '20', color: catColor }
      }, category),
      readabilityScore != null && React.createElement('span', {
        className: 'text-xs px-1.5 py-0.5 rounded bg-blue-900 text-blue-300',
        title: 'Readability score'
      }, '📖 ' + readabilityScore.toFixed(1)),
      securityScore != null && React.createElement('span', {
        className: 'text-xs px-1.5 py-0.5 rounded ' + (
          securityScore >= 7 ? 'bg-green-900 text-green-300' :
          securityScore >= 4 ? 'bg-yellow-900 text-yellow-300' :
          'bg-red-900 text-red-300'
        ),
        title: 'Security score'
      }, '🔒 ' + securityScore.toFixed(1))
    )
  );
}

window.RepoCard = RepoCard;
