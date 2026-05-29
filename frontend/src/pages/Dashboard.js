/**
 * Dashboard Page — Landing page with GitHub token input, session list,
 * provider status overview, and "Start Analysis" button.
 */

var Dashboard = (function() {
  var useState = React.useState;
  var useEffect = React.useEffect;

  return function Dashboard({ state, dispatch }) {
    var githubToken = state.githubToken;
    var githubUsername = state.githubUsername;
    var providers = state.providers;
    var existingSessions = state.existingSessions;
    var loading = state.loading;
    var error = state.error;

    var localToken = useState(githubToken)[0];
    var setLocalToken = useState(githubToken)[1];
    var localUsername = useState(githubUsername)[0];
    var setLocalUsername = useState(githubUsername)[1];
    var showToken = useState(false)[0];
    var setShowToken = useState(false)[1];

    // Fix: use separate useState calls
    var tokenState = useState(githubToken);
    localToken = tokenState[0]; setLocalToken = tokenState[1];
    var usernameState = useState(githubUsername);
    localUsername = usernameState[0]; setLocalUsername = usernameState[1];
    var showTokenState = useState(false);
    showToken = showTokenState[0]; setShowToken = showTokenState[1];

    var availableProviders = providers.filter(function(p) { return p.available; }).length;

    function handleStart() {
      if (!localToken.trim()) {
        dispatch({ type: 'SET_ERROR', payload: 'Please enter your GitHub Personal Access Token.' });
        return;
      }
      dispatch({ type: 'SET_CREDENTIALS', payload: { token: localToken.trim(), username: localUsername.trim() } });
      dispatch({ type: 'SET_PAGE', payload: 'analysis' });
    }

    function handleResume(sessionId) {
      dispatch({ type: 'SET_SESSION', payload: sessionId });
      dispatch({ type: 'SET_PAGE', payload: 'analysis' });
    }

    function handleViewResults(sessionId) {
      dispatch({ type: 'SET_SESSION', payload: sessionId });
      dispatch({ type: 'SET_PAGE', payload: 'results' });
    }

    return React.createElement('div', { className: 'page-container' },
      React.createElement('div', { className: 'max-w-4xl mx-auto px-4 py-8' },

        // Hero
        React.createElement('div', { className: 'text-center mb-10 fade-in' },
          React.createElement('div', { className: 'text-5xl mb-3' }, '⭐'),
          React.createElement('h1', { className: 'text-3xl font-bold text-gray-100 mb-2' }, 'My-Starzy-Github-'),
          React.createElement('p', { className: 'text-gray-400 text-lg' },
            'AI-powered analysis of your GitHub starred repositories'
          ),
          React.createElement('div', { className: 'flex items-center justify-center gap-4 mt-4 text-sm text-gray-500' },
            React.createElement('span', null, '🤖 11 Free AI Providers'),
            React.createElement('span', null, '·'),
            React.createElement('span', null, '8 Specialized Agents'),
            React.createElement('span', null, '·'),
            React.createElement('span', null, '💾 Auto-save Progress')
          )
        ),

        // Error
        error && React.createElement('div', {
          className: 'mb-4 p-3 rounded-lg bg-red-950 border border-red-800 text-red-300 text-sm flex items-center gap-2'
        },
          React.createElement('span', null, '❌'),
          error,
          React.createElement('button', {
            className: 'ml-auto text-red-500 hover:text-red-300',
            onClick: function() { dispatch({ type: 'CLEAR_ERROR' }); },
            'aria-label': 'Dismiss error',
            title: 'Dismiss error'
          }, '✕')
        ),

        // Main card
        React.createElement('div', { className: 'rounded-xl border border-gray-800 bg-gray-900 p-6 mb-6 fade-in' },
          React.createElement('h2', { className: 'text-base font-semibold text-gray-100 mb-4' }, '🔑 GitHub Access'),

          // Token input
          React.createElement('div', { className: 'mb-4' },
            React.createElement('label', { className: 'block text-sm text-gray-400 mb-1.5' },
              'Personal Access Token ',
              React.createElement('a', {
                href: 'https://github.com/settings/tokens/new?scopes=read:user,public_repo',
                target: '_blank',
                rel: 'noopener noreferrer',
                className: 'text-blue-400 hover:text-blue-300 text-xs'
              }, '(create one →)')
            ),
            React.createElement('div', { className: 'relative' },
              React.createElement('input', {
                type: showToken ? 'text' : 'password',
                value: localToken,
                onChange: function(e) { setLocalToken(e.target.value); },
                placeholder: 'ghp_xxxxxxxxxxxxxxxxxxxx',
                className: 'w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:border-yellow-600 pr-10'
              }),
              React.createElement('button', {
                type: 'button',
                onClick: function() { setShowToken(!showToken); },
                className: 'absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300 text-xs',
                'aria-label': showToken ? 'Hide token' : 'Show token',
                title: showToken ? 'Hide token' : 'Show token'
              }, showToken ? '🙈' : '👁')
            ),
            React.createElement('p', { className: 'text-xs text-gray-600 mt-1' },
              'Needs: read:user, public_repo scopes. Token is stored locally only.'
            )
          ),

          // Username input
          React.createElement('div', { className: 'mb-5' },
            React.createElement('label', { className: 'block text-sm text-gray-400 mb-1.5' },
              'GitHub Username ',
              React.createElement('span', { className: 'text-gray-600 text-xs' }, '(optional — auto-detected from token)')
            ),
            React.createElement('input', {
              type: 'text',
              value: localUsername,
              onChange: function(e) { setLocalUsername(e.target.value); },
              placeholder: 'your-github-username',
              className: 'w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:border-yellow-600'
            })
          ),

          // Provider warning
          availableProviders === 0 && React.createElement('div', {
            className: 'mb-4 p-3 rounded-lg bg-yellow-950 border border-yellow-800 text-yellow-300 text-sm'
          },
            React.createElement('strong', null, '⚠ No AI providers configured. '),
            React.createElement('button', {
              onClick: function() { dispatch({ type: 'SET_PAGE', payload: 'settings' }); },
              className: 'underline hover:text-yellow-200'
            }, 'Add API keys in Settings →')
          ),

          // Start button
          React.createElement('button', {
            onClick: handleStart,
            disabled: loading || !localToken.trim(),
            className: 'w-full py-3 rounded-lg font-semibold text-sm transition-all ' + (
              localToken.trim()
                ? 'bg-yellow-500 hover:bg-yellow-400 text-gray-900 glow'
                : 'bg-gray-800 text-gray-600 cursor-not-allowed'
            )
          }, loading ? '⏳ Starting...' : '🚀 Start Analysis')
        ),

        // Existing sessions
        existingSessions.length > 0 && React.createElement('div', { className: 'rounded-xl border border-gray-800 bg-gray-900 p-5 mb-6 fade-in' },
          React.createElement('h2', { className: 'text-base font-semibold text-gray-100 mb-3' }, '📂 Previous Sessions'),
          React.createElement('div', { className: 'space-y-2' },
            existingSessions.slice(0, 5).map(function(session) {
              return React.createElement('div', {
                key: session.id,
                className: 'flex items-center justify-between p-3 rounded-lg bg-gray-800 border border-gray-700'
              },
                React.createElement('div', null,
                  React.createElement('div', { className: 'text-sm text-gray-200' },
                    session.username || 'Unknown user'
                  ),
                  React.createElement('div', { className: 'text-xs text-gray-500' },
                    new Date(session.created_at).toLocaleDateString() + ' · ' +
                    (session.total_repos || 0) + ' repos · ' +
                    React.createElement('span', {
                      className: session.status === 'completed' ? 'text-green-400' :
                                 session.status === 'running' ? 'text-yellow-400' : 'text-gray-400'
                    }, session.status)
                  )
                ),
                React.createElement('div', { className: 'flex gap-2' },
                  session.status === 'completed'
                    ? React.createElement('button', {
                        onClick: function() { handleViewResults(session.id); },
                        className: 'text-xs px-3 py-1.5 rounded bg-green-900 text-green-300 hover:bg-green-800'
                      }, '📊 View Results')
                    : React.createElement('button', {
                        onClick: function() { handleResume(session.id); },
                        className: 'text-xs px-3 py-1.5 rounded bg-yellow-900 text-yellow-300 hover:bg-yellow-800'
                      }, '▶ Resume')
                )
              );
            })
          )
        ),

        // Provider status
        React.createElement('div', { className: 'rounded-xl border border-gray-800 bg-gray-900 p-5 fade-in' },
          React.createElement(window.ProviderStatus, { providers: providers })
        )
      )
    );
  };
})();

window.Dashboard = Dashboard;
