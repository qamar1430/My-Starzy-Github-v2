/**
 * SecurityBadge Component — Displays security risk level as a colored badge.
 */

function SecurityBadge({ score, riskLevel, size }) {
  size = size || 'md';

  var level = riskLevel || (
    score >= 7 ? 'low' :
    score >= 4 ? 'medium' : 'high'
  );

  var config = {
    low:     { label: 'Low Risk',    icon: '🛡',  bg: 'bg-green-900',  text: 'text-green-300',  border: 'border-green-700' },
    medium:  { label: 'Medium Risk', icon: '⚠',   bg: 'bg-yellow-900', text: 'text-yellow-300', border: 'border-yellow-700' },
    high:    { label: 'High Risk',   icon: '🚨',  bg: 'bg-red-900',    text: 'text-red-300',    border: 'border-red-700' },
    unknown: { label: 'Unknown',     icon: '❓',  bg: 'bg-gray-800',   text: 'text-gray-400',   border: 'border-gray-700' },
  };

  var c = config[level] || config.unknown;
  var sizeClass = size === 'sm' ? 'text-xs px-1.5 py-0.5' : 'text-sm px-2 py-1';

  return React.createElement('span', {
    className: sizeClass + ' rounded border font-medium ' + c.bg + ' ' + c.text + ' ' + c.border,
    title: score != null ? 'Security score: ' + score.toFixed(1) + '/10' : ''
  },
    c.icon + ' ' + c.label + (score != null ? ' (' + score.toFixed(1) + ')' : '')
  );
}

/**
 * SecuritySummaryCard — Full security overview card for the results page.
 */
function SecuritySummaryCard({ securityData }) {
  if (!securityData) return null;

  var overall = securityData.overall_score || 0;
  var highRisk = (securityData.high_risk_repos || []).length;
  var mediumRisk = (securityData.medium_risk_repos || []).length;
  var total = securityData.total_repos_audited || 0;
  var lowRisk = total - highRisk - mediumRisk;
  var aiAnalysis = securityData.ai_analysis || {};
  var assessment = aiAnalysis.overall_risk_assessment || {};

  return React.createElement('div', { className: 'rounded-xl border border-gray-800 bg-gray-900 p-5' },
    // Header
    React.createElement('div', { className: 'flex items-center justify-between mb-4' },
      React.createElement('h3', { className: 'text-base font-semibold text-gray-100' }, '🔒 Security Audit'),
      React.createElement(SecurityBadge, { score: overall })
    ),

    // Score bar
    React.createElement('div', { className: 'mb-4' },
      React.createElement('div', { className: 'flex justify-between text-xs text-gray-500 mb-1' },
        React.createElement('span', null, 'Overall Security Score'),
        React.createElement('span', { className: 'font-mono text-gray-300' }, overall.toFixed(1) + '/10')
      ),
      React.createElement('div', { className: 'w-full h-2 rounded-full bg-gray-800' },
        React.createElement('div', {
          className: 'h-2 rounded-full transition-all',
          style: {
            width: (overall * 10) + '%',
            background: overall >= 7 ? '#10b981' : overall >= 4 ? '#f59e0b' : '#ef4444'
          }
        })
      )
    ),

    // Risk breakdown
    React.createElement('div', { className: 'grid grid-cols-3 gap-3 mb-4' },
      React.createElement('div', { className: 'text-center p-2 rounded bg-green-950 border border-green-800' },
        React.createElement('div', { className: 'text-xl font-bold text-green-400' }, lowRisk),
        React.createElement('div', { className: 'text-xs text-gray-500' }, 'Low Risk')
      ),
      React.createElement('div', { className: 'text-center p-2 rounded bg-yellow-950 border border-yellow-800' },
        React.createElement('div', { className: 'text-xl font-bold text-yellow-400' }, mediumRisk),
        React.createElement('div', { className: 'text-xs text-gray-500' }, 'Medium Risk')
      ),
      React.createElement('div', { className: 'text-center p-2 rounded bg-red-950 border border-red-800' },
        React.createElement('div', { className: 'text-xl font-bold text-red-400' }, highRisk),
        React.createElement('div', { className: 'text-xs text-gray-500' }, 'High Risk')
      )
    ),

    // Top concerns
    assessment.top_concerns && assessment.top_concerns.length > 0 && React.createElement('div', { className: 'mb-3' },
      React.createElement('div', { className: 'text-xs font-medium text-gray-400 mb-2' }, 'Top Concerns'),
      React.createElement('ul', { className: 'space-y-1' },
        assessment.top_concerns.map(function(concern, i) {
          return React.createElement('li', { key: i, className: 'text-xs text-gray-400 flex items-start gap-1.5' },
            React.createElement('span', { className: 'text-yellow-500 mt-0.5' }, '•'),
            concern
          );
        })
      )
    ),

    // Recommendations
    assessment.recommendations && assessment.recommendations.length > 0 && React.createElement('div', null,
      React.createElement('div', { className: 'text-xs font-medium text-gray-400 mb-2' }, 'Recommendations'),
      React.createElement('ul', { className: 'space-y-1' },
        assessment.recommendations.map(function(rec, i) {
          return React.createElement('li', { key: i, className: 'text-xs text-green-400 flex items-start gap-1.5' },
            React.createElement('span', { className: 'mt-0.5' }, '✓'),
            rec
          );
        })
      )
    )
  );
}

window.SecurityBadge = SecurityBadge;
window.SecuritySummaryCard = SecuritySummaryCard;
