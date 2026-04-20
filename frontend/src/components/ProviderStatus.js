/**
 * ProviderStatus Component — Shows all 11 AI providers with live status.
 * Pure JS (no JSX) — compatible with Babel standalone in index.html.
 */

const PROVIDER_META = {
  cerebras:    { label: 'Cerebras',      icon: '⚡', color: '#f97316', tier: 'Unlimited free',    model: 'Llama-3.3-70B' },
  groq:        { label: 'Groq',          icon: '🚀', color: '#10b981', tier: '60 RPM free',        model: 'Llama-3.3-70B' },
  sambanova:   { label: 'SambaNova',     icon: '🧠', color: '#8b5cf6', tier: 'Unlimited free',    model: 'Llama-3.3-70B' },
  openrouter:  { label: 'OpenRouter',    icon: '🌐', color: '#3b82f6', tier: '50+ free models',   model: 'Llama-3.3-70B' },
  together:    { label: 'Together AI',   icon: '🤝', color: '#06b6d4', tier: 'Free :free models', model: 'Llama-3.3-70B' },
  mistral:     { label: 'Mistral AI',    icon: '🌊', color: '#f59e0b', tier: '1M tokens/month',   model: 'mistral-small' },
  gemini:      { label: 'Google Gemini', icon: '✨', color: '#4285f4', tier: '1500 req/day',       model: 'gemini-1.5-flash' },
  fireworks:   { label: 'Fireworks AI',  icon: '🎆', color: '#ef4444', tier: '600 req/day',        model: 'Llama-3.1-70B' },
  cohere:      { label: 'Cohere',        icon: '🔮', color: '#a855f7', tier: '1000 req/month',    model: 'command-r-plus' },
  huggingface: { label: 'HuggingFace',   icon: '🤗', color: '#fbbf24', tier: '300 req/hr',         model: 'Mistral-7B' },
  ollama:      { label: 'Ollama',        icon: '🦙', color: '#84cc16', tier: 'Local unlimited',   model: 'llama3.2' },
};

function ProviderCard({ provider }) {
  const meta = PROVIDER_META[provider.name] || { label: provider.name, icon: '🤖', color: '#6b7280', tier: '', model: '' };
  const isAvailable = provider.available;
  const hasActivity = provider.requests_made > 0;

  return React.createElement('div', {
    className: 'rounded-lg p-3 border transition-all ' + (
      isAvailable
        ? 'border-green-800 bg-green-950 hover:border-green-700'
        : 'border-gray-800 bg-gray-900 opacity-60'
    )
  },
    React.createElement('div', { className: 'flex items-center justify-between mb-2' },
      React.createElement('div', { className: 'flex items-center gap-2' },
        React.createElement('span', { className: 'text-lg' }, meta.icon),
        React.createElement('div', null,
          React.createElement('div', { className: 'text-sm font-semibold text-gray-100' }, meta.label),
          React.createElement('div', { className: 'text-xs text-gray-500' }, meta.model)
        )
      ),
      React.createElement('div', {
        className: 'w-2 h-2 rounded-full ' + (isAvailable ? 'bg-green-400' : 'bg-gray-600'),
        title: isAvailable ? 'Available' : 'Not configured'
      })
    ),
    React.createElement('div', {
      className: 'text-xs mb-2 px-1 py-0.5 rounded',
      style: { background: meta.color + '20', color: meta.color }
    }, meta.tier),
    hasActivity && React.createElement('div', { className: 'grid grid-cols-2 gap-1 text-xs text-gray-500' },
      React.createElement('div', null, 'Requests: ', React.createElement('span', { className: 'text-gray-300' }, provider.requests_made)),
      React.createElement('div', null, 'Latency: ', React.createElement('span', { className: 'text-gray-300' }, (provider.avg_latency_ms || 0).toFixed(0) + 'ms')),
      provider.requests_failed > 0 && React.createElement('div', { className: 'col-span-2 text-red-400' }, 'Failed: ' + provider.requests_failed)
    ),
    !isAvailable && React.createElement('div', { className: 'text-xs text-gray-600 mt-1' }, 'No API key configured')
  );
}

function ProviderStatus({ providers, compact }) {
  providers = providers || [];
  compact = compact || false;
  var available = providers.filter(function(p) { return p.available; }).length;
  var total = providers.length;
  var totalRequests = providers.reduce(function(s, p) { return s + (p.requests_made || 0); }, 0);
  var totalTokens = providers.reduce(function(s, p) { return s + (p.total_tokens || 0); }, 0);

  if (compact) {
    return React.createElement('div', { className: 'flex items-center gap-3 text-sm' },
      React.createElement('div', { className: 'flex items-center gap-1.5' },
        React.createElement('div', { className: 'w-2 h-2 rounded-full ' + (available > 0 ? 'bg-green-400' : 'bg-red-400') }),
        React.createElement('span', { className: 'text-gray-300' }, available + '/' + total + ' providers')
      ),
      totalRequests > 0 && React.createElement('span', { className: 'text-gray-500' }, totalRequests.toLocaleString() + ' requests')
    );
  }

  return React.createElement('div', { className: 'provider-status' },
    React.createElement('div', { className: 'flex items-center justify-between mb-4' },
      React.createElement('div', null,
        React.createElement('h3', { className: 'text-base font-semibold text-gray-100' }, 'AI Providers'),
        React.createElement('p', { className: 'text-xs text-gray-500 mt-0.5' },
          available + ' of ' + total + ' configured · ' + totalRequests.toLocaleString() + ' total requests' +
          (totalTokens > 0 ? ' · ' + (totalTokens / 1000).toFixed(1) + 'K tokens' : '')
        )
      ),
      React.createElement('div', {
        className: 'px-2 py-1 rounded text-xs font-medium ' + (
          available >= 3 ? 'bg-green-900 text-green-400' :
          available >= 1 ? 'bg-yellow-900 text-yellow-400' :
          'bg-red-900 text-red-400'
        )
      }, available >= 3 ? '✓ Ready' : available >= 1 ? '⚠ Limited' : '✗ No providers')
    ),
    providers.length === 0
      ? React.createElement('div', { className: 'text-center py-8 text-gray-600' },
          React.createElement('div', { className: 'text-2xl mb-2' }, '🤖'),
          React.createElement('div', null, 'Loading providers...')
        )
      : React.createElement('div', { className: 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2' },
          providers.map(function(p) { return React.createElement(ProviderCard, { key: p.name, provider: p }); })
        ),
    available === 0 && React.createElement('div', {
      className: 'mt-4 p-3 rounded-lg bg-yellow-950 border border-yellow-800 text-sm text-yellow-300'
    },
      React.createElement('strong', null, '⚠ No providers configured. '),
      'Add at least one API key in Settings to start analysis. All providers have free tiers — no credit card needed.'
    )
  );
}

window.ProviderStatus = ProviderStatus;
window.ProviderCard = ProviderCard;
