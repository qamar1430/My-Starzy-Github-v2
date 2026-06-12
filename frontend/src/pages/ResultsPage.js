/**
 * ResultsPage — Full analysis results with tabs:
 * Overview | Repos | Security | Trends | Recommendations | README
 */

var ResultsPage = (function() {
  var useState = React.useState;
  var useEffect = React.useEffect;

  return function ResultsPage({ state, dispatch }) {
    var sessionId = state.sessionId;
    var results = state.results;
    var repos = state.repos;
    var activeTab = state.activeTab || 'overview';
    var repoFilters = state.repoFilters || {};

    var loadingResults = useState(false)[0];
    var setLoadingResults = useState(false)[1];
    var loadingState = useState(false);
    loadingResults = loadingState[0]; setLoadingResults = loadingState[1];

    var searchState = useState(repoFilters.search || '');
    var searchInput = searchState[0];
    var setSearchInput = searchState[1];

    useEffect(function() {
      if (sessionId && !results) {
        loadResults();
      }
    }, [sessionId]);

    function loadResults() {
      if (!sessionId) return;
      setLoadingResults(true);
      var base = window.location.port === '8080' || window.location.port === '' ? '' : 'http://' + window.location.hostname + ':8080';
      fetch(base + '/api/sessions/' + sessionId + '/results')
        .then(function(r) { return r.json(); })
        .then(function(data) {
          dispatch({ type: 'SET_RESULTS', payload: data });
          dispatch({ type: 'SET_REPOS', payload: { repos: data.repos || [], total: (data.repos || []).length } });
          setLoadingResults(false);
        })
        .catch(function(err) {
          setLoadingResults(false);
          dispatch({ type: 'SET_ERROR', payload: 'Failed to load results: ' + err.message });
        });
    }

    function setTab(tab) {
      dispatch({ type: 'SET_ACTIVE_TAB', payload: tab });
    }

    var tabs = [
      { id: 'overview',         label: '📊 Overview' },
      { id: 'repos',            label: '📦 Repos' },
      { id: 'security',         label: '🔒 Security' },
      { id: 'trends',           label: '📈 Trends' },
      { id: 'recommendations',  label: '💡 Recommendations' },
      { id: 'readme',           label: '📄 README' },
    ];

    if (loadingResults) {
      return React.createElement('div', { className: 'page-container flex items-center justify-center' },
        React.createElement('div', { className: 'text-center' },
          React.createElement('div', { className: 'text-4xl mb-3 spin inline-block' }, '⚙'),
          React.createElement('div', { className: 'text-gray-400' }, 'Loading results...')
        )
      );
    }

    if (!results) {
      return React.createElement('div', { className: 'page-container flex items-center justify-center' },
        React.createElement('div', { className: 'text-center' },
          React.createElement('div', { className: 'text-4xl mb-3' }, '📭'),
          React.createElement('div', { className: 'text-gray-400 mb-4' }, 'No results yet'),
          React.createElement('button', {
            onClick: function() { dispatch({ type: 'SET_PAGE', payload: 'dashboard' }); },
            className: 'px-4 py-2 rounded-lg bg-yellow-600 text-gray-900 text-sm font-medium hover:bg-yellow-500'
          }, '← Start Analysis')
        )
      );
    }

    return React.createElement('div', { className: 'page-container' },
      React.createElement('div', { className: 'max-w-5xl mx-auto px-4 py-6' },

        // Header
        React.createElement('div', { className: 'flex items-center justify-between mb-5' },
          React.createElement('div', null,
            React.createElement('h1', { className: 'text-xl font-bold text-gray-100' }, '📊 Analysis Results'),
            React.createElement('p', { className: 'text-sm text-gray-500 mt-0.5' },
              (results.total_repos || 0) + ' repos analyzed · ' +
              new Date(results.completed_at || Date.now()).toLocaleDateString()
            )
          ),
          React.createElement('div', { className: 'flex gap-2' },
            React.createElement('button', {
              onClick: function() {
                var blob = new Blob([JSON.stringify(results, null, 2)], { type: 'application/json' });
                var url = URL.createObjectURL(blob);
                var a = document.createElement('a'); a.href = url; a.download = 'starzy-results.json'; a.click();
              },
              className: 'text-xs px-3 py-1.5 rounded bg-gray-800 text-gray-300 hover:bg-gray-700 border border-gray-700'
            }, '⬇ Export JSON'),
            React.createElement('button', {
              onClick: function() { dispatch({ type: 'SET_PAGE', payload: 'dashboard' }); },
              className: 'text-xs px-3 py-1.5 rounded bg-gray-800 text-gray-300 hover:bg-gray-700 border border-gray-700'
            }, '← Dashboard')
          )
        ),

        // Tabs
        React.createElement('div', { className: 'flex gap-1 mb-5 overflow-x-auto pb-1' },
          tabs.map(function(tab) {
            return React.createElement('button', {
              key: tab.id,
              onClick: function() { setTab(tab.id); },
              className: 'px-3 py-1.5 rounded-lg text-sm whitespace-nowrap transition-all ' + (
                activeTab === tab.id
                  ? 'bg-yellow-600 text-gray-900 font-medium'
                  : 'bg-gray-800 text-gray-400 hover:bg-gray-700 hover:text-gray-200'
              )
            }, tab.label);
          })
        ),

        // Tab content
        activeTab === 'overview' && renderOverview(results, dispatch),
        activeTab === 'repos' && renderRepos(repos, repoFilters, searchInput, setSearchInput, dispatch),
        activeTab === 'security' && renderSecurity(results.security),
        activeTab === 'trends' && renderTrends(results.trends),
        activeTab === 'recommendations' && renderRecommendations(results.recommendations),
        activeTab === 'readme' && renderReadme(results.readme)
      )
    );
  };

  // ── Overview Tab ──────────────────────────────────────────────────────────

  function renderOverview(results, dispatch) {
    var stats = [
      { label: 'Total Repos', value: results.total_repos || 0, icon: '📦', color: '#3b82f6' },
      { label: 'Categories', value: Object.keys(results.categories || {}).length, icon: '🗂', color: '#8b5cf6' },
      { label: 'Languages', value: Object.keys(results.languages || {}).length, icon: '💻', color: '#10b981' },
      { label: 'Security Score', value: (results.security && results.security.overall_score || 0).toFixed(1) + '/10', icon: '🔒', color: '#f59e0b' },
    ];

    return React.createElement('div', { className: 'fade-in' },
      // Stats grid
      React.createElement('div', { className: 'grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5' },
        stats.map(function(s) {
          return React.createElement('div', {
            key: s.label,
            className: 'rounded-xl border border-gray-800 bg-gray-900 p-4 text-center'
          },
            React.createElement('div', { className: 'text-2xl mb-1' }, s.icon),
            React.createElement('div', { className: 'text-2xl font-bold', style: { color: s.color } }, s.value),
            React.createElement('div', { className: 'text-xs text-gray-500 mt-0.5' }, s.label)
          );
        })
      ),

      // Top categories
      results.categories && React.createElement('div', { className: 'rounded-xl border border-gray-800 bg-gray-900 p-5 mb-4' },
        React.createElement('h3', { className: 'text-sm font-semibold text-gray-300 mb-3' }, '🗂 Top Categories'),
        React.createElement('div', { className: 'space-y-2' },
          Object.entries(results.categories || {})
            .sort(function(a, b) { return b[1] - a[1]; })
            .slice(0, 8)
            .map(function(entry) {
              var cat = entry[0]; var count = entry[1];
              var total = results.total_repos || 1;
              var pct = Math.round((count / total) * 100);
              return React.createElement('div', { key: cat },
                React.createElement('div', { className: 'flex justify-between text-xs text-gray-400 mb-1' },
                  React.createElement('span', null, cat),
                  React.createElement('span', null, count + ' repos (' + pct + '%)')
                ),
                React.createElement('div', { className: 'w-full h-1.5 rounded-full bg-gray-800' },
                  React.createElement('div', {
                    className: 'h-1.5 rounded-full bg-yellow-500',
                    style: { width: pct + '%' }
                  })
                )
              );
            })
        )
      ),

      // Top languages
      results.languages && React.createElement('div', { className: 'rounded-xl border border-gray-800 bg-gray-900 p-5' },
        React.createElement('h3', { className: 'text-sm font-semibold text-gray-300 mb-3' }, '💻 Top Languages'),
        React.createElement('div', { className: 'flex flex-wrap gap-2' },
          Object.entries(results.languages || {})
            .sort(function(a, b) { return b[1] - a[1]; })
            .slice(0, 12)
            .map(function(entry) {
              var lang = entry[0]; var count = entry[1];
              return React.createElement('span', {
                key: lang,
                className: 'px-2.5 py-1 rounded-full text-xs bg-gray-800 text-gray-300 border border-gray-700'
              }, lang + ' · ' + count);
            })
        )
      )
    );
  }

  // ── Repos Tab ─────────────────────────────────────────────────────────────

  function renderRepos(repos, filters, searchInput, setSearchInput, dispatch) {
    // ⚡ Bolt Optimization: Extract loop-invariant format transformation (like .toLowerCase())
    // outside of the filter array iteration block to prevent redundant O(N) evaluation overhead.
    var q = searchInput ? searchInput.toLowerCase() : '';
    var filtered = repos.filter(function(r) {
      if (filters.category && r.category !== filters.category) return false;
      if (filters.language && r.language !== filters.language) return false;
      if (q) {
        return (r.full_name || '').toLowerCase().includes(q) ||
               (r.description || '').toLowerCase().includes(q) ||
               (r.ai_summary || '').toLowerCase().includes(q);
      }
      return true;
    });

    return React.createElement('div', { className: 'fade-in' },
      // Search
      React.createElement('div', { className: 'mb-4' },
        React.createElement('input', {
          type: 'text',
          value: searchInput,
          onChange: function(e) { setSearchInput(e.target.value); },
          placeholder: '🔍 Search repos...',
          className: 'w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:border-yellow-600'
        })
      ),
      React.createElement('div', { className: 'text-xs text-gray-600 mb-3' }, filtered.length + ' repos'),
      React.createElement('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-3' },
        filtered.slice(0, 50).map(function(repo) {
          return window.RepoCard && React.createElement(window.RepoCard, { key: repo.full_name || repo.name, repo: repo });
        })
      )
    );
  }

  // ── Security Tab ──────────────────────────────────────────────────────────

  function renderSecurity(security) {
    if (!security) return React.createElement('div', { className: 'text-gray-500 text-center py-8' }, 'No security data');
    return React.createElement('div', { className: 'fade-in' },
      window.SecuritySummaryCard && React.createElement(window.SecuritySummaryCard, { securityData: security }),
      security.high_risk_repos && security.high_risk_repos.length > 0 && React.createElement('div', {
        className: 'mt-4 rounded-xl border border-red-900 bg-red-950 p-5'
      },
        React.createElement('h3', { className: 'text-sm font-semibold text-red-300 mb-3' }, '🚨 High Risk Repos'),
        React.createElement('div', { className: 'space-y-2' },
          security.high_risk_repos.map(function(r) {
            return React.createElement('div', { key: r.full_name, className: 'flex items-start justify-between gap-3 p-2 rounded bg-red-900' },
              React.createElement('div', null,
                React.createElement('div', { className: 'text-sm text-red-200 font-medium' }, r.full_name),
                React.createElement('div', { className: 'text-xs text-red-400 mt-0.5' }, r.recommendation || '')
              ),
              React.createElement('span', { className: 'text-xs text-red-300 shrink-0' }, (r.security_score || 0).toFixed(1) + '/10')
            );
          })
        )
      )
    );
  }

  // ── Trends Tab ────────────────────────────────────────────────────────────

  function renderTrends(trends) {
    if (!trends) return React.createElement('div', { className: 'text-gray-500 text-center py-8' }, 'No trend data');
    return React.createElement('div', { className: 'fade-in space-y-4' },
      trends.summary && React.createElement('div', { className: 'rounded-xl border border-gray-800 bg-gray-900 p-5' },
        React.createElement('h3', { className: 'text-sm font-semibold text-gray-300 mb-2' }, '📈 Trend Summary'),
        React.createElement('p', { className: 'text-sm text-gray-400' }, trends.summary)
      ),
      trends.top_trends && React.createElement('div', { className: 'rounded-xl border border-gray-800 bg-gray-900 p-5' },
        React.createElement('h3', { className: 'text-sm font-semibold text-gray-300 mb-3' }, '🔥 Top Trends'),
        React.createElement('div', { className: 'space-y-2' },
          (trends.top_trends || []).map(function(t, i) {
            return React.createElement('div', { key: i, className: 'flex items-center gap-3 p-2 rounded bg-gray-800' },
              React.createElement('span', { className: 'text-yellow-400 font-bold text-sm w-5' }, '#' + (i + 1)),
              React.createElement('div', null,
                React.createElement('div', { className: 'text-sm text-gray-200' }, t.name || t),
                t.description && React.createElement('div', { className: 'text-xs text-gray-500' }, t.description)
              )
            );
          })
        )
      )
    );
  }

  // ── Recommendations Tab ───────────────────────────────────────────────────

  function renderRecommendations(recs) {
    if (!recs || !recs.recommendations) return React.createElement('div', { className: 'text-gray-500 text-center py-8' }, 'No recommendations');
    return React.createElement('div', { className: 'fade-in' },
      React.createElement('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-3' },
        (recs.recommendations || []).map(function(rec, i) {
          return React.createElement('div', { key: i, className: 'rounded-xl border border-gray-800 bg-gray-900 p-4' },
            React.createElement('div', { className: 'flex items-start gap-3' },
              React.createElement('span', { className: 'text-2xl' }, rec.icon || '💡'),
              React.createElement('div', null,
                React.createElement('a', {
                  href: rec.url || '#',
                  target: '_blank',
                  rel: 'noopener noreferrer',
                  className: 'text-sm font-semibold text-blue-400 hover:text-blue-300'
                }, rec.name || rec.full_name),
                React.createElement('p', { className: 'text-xs text-gray-400 mt-1' }, rec.reason || rec.description || ''),
                rec.stars && React.createElement('div', { className: 'text-xs text-yellow-400 mt-1' }, '⭐ ' + rec.stars.toLocaleString())
              )
            )
          );
        })
      )
    );
  }

  // ── README Tab ────────────────────────────────────────────────────────────

  function renderReadme(readme) {
    if (!readme) return React.createElement('div', { className: 'text-gray-500 text-center py-8' }, 'No README generated');
    var content = typeof readme === 'string' ? readme : (readme.content || '');
    return React.createElement('div', { className: 'fade-in' },
      React.createElement('div', { className: 'flex justify-end mb-3' },
        React.createElement('button', {
          onClick: function() {
            var blob = new Blob([content], { type: 'text/markdown' });
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a'); a.href = url; a.download = 'starred-repos.md'; a.click();
          },
          className: 'text-xs px-3 py-1.5 rounded bg-gray-800 text-gray-300 hover:bg-gray-700 border border-gray-700'
        }, '⬇ Download README.md')
      ),
      React.createElement('div', {
        className: 'rounded-xl border border-gray-800 bg-gray-900 p-5 font-mono text-xs text-gray-300 whitespace-pre-wrap overflow-x-auto',
        style: { maxHeight: '500px', overflowY: 'auto' }
      }, content)
    );
  }

})();

window.ResultsPage = ResultsPage;
