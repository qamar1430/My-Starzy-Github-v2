/**
 * AnalysisPage — Real-time analysis progress page.
 * Shows 8 agent cards with live progress, SSE feed, and resume support.
 */

var AnalysisPage = (function() {
  var useState = React.useState;
  var useEffect = React.useEffect;

  var AGENT_ORDER = [
    'github_stars', 'summarizer', 'categorizer',
    'trend_analyst', 'recommender', 'security_audit',
    'readability', 'readme_generator'
  ];

  var AGENT_LABELS = {
    github_stars:     { icon: '⭐', label: 'GitHub Stars',     desc: 'Fetching your starred repositories' },
    summarizer:       { icon: '📝', label: 'Summarizer',        desc: 'Generating AI summaries for each repo' },
    categorizer:      { icon: '🗂',  label: 'Categorizer',       desc: 'Clustering repos by topic and language' },
    trend_analyst:    { icon: '📈', label: 'Trend Analyst',     desc: 'Analyzing technology trends in your stars' },
    recommender:      { icon: '💡', label: 'Recommender',       desc: 'Finding repos you might like' },
    security_audit:   { icon: '🔒', label: 'Security Audit',    desc: 'Scanning for security risks and CVEs' },
    readability:      { icon: '📖', label: 'Readability',       desc: 'Scoring documentation quality' },
    readme_generator: { icon: '📄', label: 'README Generator',  desc: 'Creating your curated README' },
  };

  return function AnalysisPage({ state, dispatch }) {
    var sessionId = state.sessionId;
    var githubToken = state.githubToken;
    var githubUsername = state.githubUsername;
    var progress = state.progress;
    var sessionStatus = state.sessionStatus;
    var providers = state.providers;

    var eventSourceRef = { current: null };
    var activityLog = useState([])[0];
    var setActivityLog = useState([])[1];
    var activityState = useState([]);
    activityLog = activityState[0]; setActivityLog = activityState[1];

    // Start or resume session on mount
    useEffect(function() {
      if (sessionStatus === 'idle' || sessionStatus === 'failed') {
        startSession();
      } else if (sessionStatus === 'running' && sessionId) {
        connectSSE(sessionId);
      }
      return function() {
        if (eventSourceRef.current) eventSourceRef.current.close();
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    function addLog(msg) {
      setActivityLog(function(prev) {
        var entry = { time: new Date().toLocaleTimeString(), msg: msg };
        return [entry].concat(prev.slice(0, 49));
      });
    }

    function startSession() {
      dispatch({ type: 'SET_LOADING', payload: true });
      dispatch({ type: 'SET_SESSION_STATUS', payload: 'running' });

      var url = (window.location.port === '8080' || window.location.port === '' ? '' : 'http://' + window.location.hostname + ':8080') + '/api/sessions';

      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ github_token: githubToken, username: githubUsername })
      })
      .then(function(r) { return r.json(); })
      .then(function(data) {
        dispatch({ type: 'SET_LOADING', payload: false });
        if (data.session_id) {
          dispatch({ type: 'SET_SESSION', payload: data.session_id });
          addLog('✅ Session started: ' + data.session_id.slice(0, 8) + '...');
          connectSSE(data.session_id);
        } else {
          throw new Error(data.detail || 'Failed to start session');
        }
      })
      .catch(function(err) {
        dispatch({ type: 'SET_LOADING', payload: false });
        dispatch({ type: 'SET_SESSION_STATUS', payload: 'failed' });
        dispatch({ type: 'SET_ERROR', payload: err.message });
        addLog('❌ Error: ' + err.message);
      });
    }

    function connectSSE(sid) {
      var base = window.location.port === '8080' || window.location.port === '' ? '' : 'http://' + window.location.hostname + ':8080';
      var es = new EventSource(base + '/api/sessions/' + sid + '/stream');
      eventSourceRef.current = es;

      es.addEventListener('progress', function(e) {
        try {
          var data = JSON.parse(e.data);
          dispatch({ type: 'UPDATE_PROGRESS', payload: {
            overall: data.overall || 0,
            currentAgent: data.current_agent,
            currentTask: data.current_task || '',
            reposProcessed: data.repos_processed || 0,
            totalRepos: data.total_repos || 0,
            estimatedETA: data.eta_seconds,
          }});
          if (data.current_task) addLog('⚙ ' + data.current_task);
        } catch(err) {}
      });

      es.addEventListener('agent_update', function(e) {
        try {
          var data = JSON.parse(e.data);
          dispatch({ type: 'UPDATE_AGENT', payload: data });
          if (data.status === 'completed') {
            addLog('✅ ' + (AGENT_LABELS[data.name] || { label: data.name }).label + ' completed');
          } else if (data.status === 'running') {
            addLog('🔄 ' + (AGENT_LABELS[data.name] || { label: data.name }).label + ' started');
          }
        } catch(err) {}
      });

      es.addEventListener('complete', function(e) {
        try {
          var data = JSON.parse(e.data);
          dispatch({ type: 'SET_SESSION_STATUS', payload: 'completed' });
          dispatch({ type: 'UPDATE_PROGRESS', payload: { overall: 100 } });
          addLog('🎉 Analysis complete! ' + (data.total_repos || '') + ' repos analyzed.');
          es.close();
          setTimeout(function() {
            dispatch({ type: 'SET_PAGE', payload: 'results' });
          }, 1500);
        } catch(err) {}
      });

      es.addEventListener('error', function(e) {
        addLog('⚠ Connection error — retrying...');
      });
    }

    var overallPct = progress.overall || 0;
    var agentStats = progress.agentStats || {};
    var isRunning = sessionStatus === 'running';
    var isCompleted = sessionStatus === 'completed';

    return React.createElement('div', { className: 'page-container' },
      React.createElement('div', { className: 'max-w-4xl mx-auto px-4 py-8' },

        // Header
        React.createElement('div', { className: 'flex items-center justify-between mb-6' },
          React.createElement('div', null,
            React.createElement('h1', { className: 'text-xl font-bold text-gray-100' }, '🤖 Analysis in Progress'),
            React.createElement('p', { className: 'text-sm text-gray-500 mt-0.5' },
              progress.totalRepos > 0
                ? progress.reposProcessed + ' / ' + progress.totalRepos + ' repos processed'
                : 'Starting up...'
            )
          ),
          React.createElement('div', { className: 'flex items-center gap-3' },
            window.ProviderStatus && React.createElement(window.ProviderStatus, { providers: providers, compact: true }),
            isRunning && React.createElement('div', { className: 'flex items-center gap-1.5 text-sm text-yellow-400' },
              React.createElement('div', { className: 'w-2 h-2 rounded-full bg-yellow-400 spin' }),
              'Running'
            )
          )
        ),

        // Overall progress
        React.createElement('div', { className: 'rounded-xl border border-gray-800 bg-gray-900 p-5 mb-5' },
          React.createElement('div', { className: 'flex items-center justify-between mb-3' },
            React.createElement('span', { className: 'text-sm font-medium text-gray-300' }, 'Overall Progress'),
            React.createElement('span', { className: 'text-sm font-mono text-yellow-400' }, overallPct + '%')
          ),
          window.ProgressBar && React.createElement(window.ProgressBar, {
            value: overallPct, max: 100, color: '#f7c948', showPercent: false, size: 'lg'
          }),
          progress.estimatedETA && React.createElement('div', { className: 'text-xs text-gray-600 mt-2' },
            'ETA: ~' + Math.ceil(progress.estimatedETA / 60) + ' min remaining'
          )
        ),

        // Agent grid
        React.createElement('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5' },
          AGENT_ORDER.map(function(agentName) {
            var meta = AGENT_LABELS[agentName] || { icon: '🤖', label: agentName, desc: '' };
            var stats = agentStats[agentName] || { status: 'idle', progress: 0 };
            return window.AgentProgressCard && React.createElement(window.AgentProgressCard, {
              key: agentName,
              name: agentName,
              status: stats.status || 'idle',
              progress: stats.progress || 0,
              tasksCompleted: stats.tasks_completed || 0,
              totalTasks: stats.total_tasks || 0,
              currentTask: stats.current_task || ''
            });
          })
        ),

        // Activity log
        React.createElement('div', { className: 'rounded-xl border border-gray-800 bg-gray-900 p-4' },
          React.createElement('div', { className: 'flex items-center justify-between mb-3' },
            React.createElement('h3', { className: 'text-sm font-medium text-gray-400' }, '📋 Activity Log'),
            React.createElement('span', { className: 'text-xs text-gray-600' }, activityLog.length + ' events')
          ),
          React.createElement('div', { className: 'space-y-1 max-h-48 overflow-y-auto' },
            activityLog.length === 0
              ? React.createElement('div', { className: 'text-xs text-gray-600 text-center py-4' }, 'Waiting for activity...')
              : activityLog.map(function(entry, i) {
                  return React.createElement('div', { key: i, className: 'flex gap-2 text-xs slide-in' },
                    React.createElement('span', { className: 'text-gray-600 shrink-0' }, entry.time),
                    React.createElement('span', { className: 'text-gray-400' }, entry.msg)
                  );
                })
          )
        ),

        // Completed state
        isCompleted && React.createElement('div', {
          className: 'mt-4 p-4 rounded-xl bg-green-950 border border-green-800 text-center'
        },
          React.createElement('div', { className: 'text-2xl mb-2' }, '🎉'),
          React.createElement('div', { className: 'text-green-300 font-semibold' }, 'Analysis Complete!'),
          React.createElement('div', { className: 'text-green-500 text-sm mt-1' }, 'Redirecting to results...'),
          React.createElement('button', {
            onClick: function() { dispatch({ type: 'SET_PAGE', payload: 'results' }); },
            className: 'mt-3 px-4 py-2 rounded-lg bg-green-700 text-green-100 text-sm hover:bg-green-600'
          }, '📊 View Results Now')
        )
      )
    );
  };
})();

window.AnalysisPage = AnalysisPage;
