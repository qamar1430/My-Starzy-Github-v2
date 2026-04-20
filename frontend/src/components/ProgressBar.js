/**
 * ProgressBar Component — Animated progress bar with label and percentage.
 */

function ProgressBar({ value, max, label, color, showPercent, size }) {
  value = value || 0;
  max = max || 100;
  color = color || '#f7c948';
  showPercent = showPercent !== false;
  size = size || 'md';

  var pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  var height = size === 'sm' ? '4px' : size === 'lg' ? '12px' : '8px';

  return React.createElement('div', { className: 'progress-bar-wrapper w-full' },
    (label || showPercent) && React.createElement('div', { className: 'flex justify-between items-center mb-1' },
      label && React.createElement('span', { className: 'text-xs text-gray-400' }, label),
      showPercent && React.createElement('span', { className: 'text-xs font-mono text-gray-300' }, pct + '%')
    ),
    React.createElement('div', {
      className: 'w-full rounded-full overflow-hidden',
      style: { height: height, background: '#1f2937' }
    },
      React.createElement('div', {
        className: 'progress-bar rounded-full transition-all duration-500',
        style: {
          width: pct + '%',
          height: '100%',
          background: 'linear-gradient(90deg, ' + color + 'cc, ' + color + ')',
          boxShadow: pct > 0 ? '0 0 8px ' + color + '60' : 'none',
        }
      })
    )
  );
}

/**
 * AgentProgressCard — Shows a single agent's progress with status icon.
 */
function AgentProgressCard({ name, status, progress, tasksCompleted, totalTasks, currentTask }) {
  progress = progress || 0;
  tasksCompleted = tasksCompleted || 0;
  totalTasks = totalTasks || 0;

  var statusIcon = {
    idle: '⏸',
    running: '⚙',
    completed: '✅',
    failed: '❌',
    skipped: '⏭',
  }[status] || '⏸';

  var statusColor = {
    idle: '#6b7280',
    running: '#f7c948',
    completed: '#10b981',
    failed: '#ef4444',
    skipped: '#6b7280',
  }[status] || '#6b7280';

  var agentLabels = {
    github_stars: '⭐ GitHub Stars',
    summarizer: '📝 Summarizer',
    categorizer: '🗂 Categorizer',
    trend_analyst: '📈 Trend Analyst',
    recommender: '💡 Recommender',
    security_audit: '🔒 Security Audit',
    readability: '📖 Readability',
    readme_generator: '📄 README Generator',
  };

  var label = agentLabels[name] || name;

  return React.createElement('div', {
    className: 'agent-card rounded-lg p-3 border ' + (
      status === 'running' ? 'border-yellow-700 bg-yellow-950' :
      status === 'completed' ? 'border-green-800 bg-green-950' :
      status === 'failed' ? 'border-red-800 bg-red-950' :
      'border-gray-800 bg-gray-900'
    )
  },
    React.createElement('div', { className: 'flex items-center justify-between mb-2' },
      React.createElement('div', { className: 'flex items-center gap-2' },
        React.createElement('span', {
          className: status === 'running' ? 'spin inline-block' : '',
          style: { fontSize: '14px' }
        }, statusIcon),
        React.createElement('span', { className: 'text-sm font-medium text-gray-200' }, label)
      ),
      totalTasks > 0 && React.createElement('span', { className: 'text-xs text-gray-500' },
        tasksCompleted + '/' + totalTasks
      )
    ),
    React.createElement(ProgressBar, {
      value: progress,
      max: 100,
      color: statusColor,
      showPercent: false,
      size: 'sm'
    }),
    status === 'running' && currentTask && React.createElement('div', {
      className: 'text-xs text-gray-500 mt-1 truncate'
    }, currentTask)
  );
}

window.ProgressBar = ProgressBar;
window.AgentProgressCard = AgentProgressCard;
