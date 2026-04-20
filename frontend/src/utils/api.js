/**
 * API Client — Unified HTTP client for the My-Starzy-Github- backend.
 * Auto-detects base URL: relative when served from same origin, absolute for dev.
 */

// Smart base URL detection — works in both dev and production
const getBaseURL = () => {
  if (typeof window === 'undefined') return 'http://localhost:8080';
  const { hostname, port, protocol } = window.location;
  // If served from the backend itself (port 8080 or production), use relative URLs
  if (port === '8080' || port === '' || port === '443' || port === '80') {
    return '';
  }
  // Dev mode: frontend on 3000, backend on 8080
  return `${protocol}//${hostname}:8080`;
};

const BASE_URL = getBaseURL();

// ─── Core fetch wrapper ────────────────────────────────────────────────────

async function apiFetch(path, options = {}) {
  const url = `${BASE_URL}/api${path}`;
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  return res.json();
}

// ─── Session API ──────────────────────────────────────────────────────────

export const SessionAPI = {
  /** Start a new analysis session */
  start: (githubToken, username) =>
    apiFetch('/sessions', {
      method: 'POST',
      body: JSON.stringify({ github_token: githubToken, username }),
    }),

  /** Get session status + progress */
  get: (sessionId) => apiFetch(`/sessions/${sessionId}`),

  /** List all sessions (for resume UI) */
  list: () => apiFetch('/sessions'),

  /** Resume an interrupted session */
  resume: (sessionId) =>
    apiFetch(`/sessions/${sessionId}/resume`, { method: 'POST' }),

  /** Cancel a running session */
  cancel: (sessionId) =>
    apiFetch(`/sessions/${sessionId}/cancel`, { method: 'POST' }),

  /** Delete a session and its data */
  delete: (sessionId) =>
    apiFetch(`/sessions/${sessionId}`, { method: 'DELETE' }),

  /** Export session results as JSON */
  exportJSON: (sessionId) =>
    apiFetch(`/sessions/${sessionId}/export?format=json`),

  /** Export session results as Markdown */
  exportMarkdown: (sessionId) =>
    apiFetch(`/sessions/${sessionId}/export?format=markdown`),
};

// ─── Results API ──────────────────────────────────────────────────────────

export const ResultsAPI = {
  /** Get full analysis results */
  get: (sessionId) => apiFetch(`/sessions/${sessionId}/results`),

  /** Get repos list with filters */
  repos: (sessionId, { page = 1, limit = 50, category, language, search } = {}) => {
    const params = new URLSearchParams({ page, limit });
    if (category) params.set('category', category);
    if (language) params.set('language', language);
    if (search) params.set('search', search);
    return apiFetch(`/sessions/${sessionId}/repos?${params}`);
  },

  /** Get security audit results */
  security: (sessionId) => apiFetch(`/sessions/${sessionId}/security`),

  /** Get recommendations */
  recommendations: (sessionId) => apiFetch(`/sessions/${sessionId}/recommendations`),

  /** Get trend analysis */
  trends: (sessionId) => apiFetch(`/sessions/${sessionId}/trends`),

  /** Get generated README */
  readme: (sessionId) => apiFetch(`/sessions/${sessionId}/readme`),
};

// ─── Providers API ────────────────────────────────────────────────────────

export const ProvidersAPI = {
  /** Get status of all AI providers */
  status: () => apiFetch('/providers/status'),

  /** Update provider API keys */
  update: (keys) =>
    apiFetch('/providers/keys', {
      method: 'PUT',
      body: JSON.stringify(keys),
    }),

  /** Test a specific provider */
  test: (providerName) =>
    apiFetch(`/providers/${providerName}/test`, { method: 'POST' }),
};

// ─── SSE (Server-Sent Events) ─────────────────────────────────────────────

/**
 * Subscribe to real-time progress events for a session.
 * Returns an EventSource — call .close() to unsubscribe.
 *
 * @param {string} sessionId
 * @param {Object} handlers - { onProgress, onAgentUpdate, onComplete, onError }
 */
export function subscribeToProgress(sessionId, handlers = {}) {
  const url = `${BASE_URL}/api/sessions/${sessionId}/stream`;
  const es = new EventSource(url);

  es.addEventListener('progress', (e) => {
    try {
      const data = JSON.parse(e.data);
      handlers.onProgress?.(data);
    } catch {}
  });

  es.addEventListener('agent_update', (e) => {
    try {
      const data = JSON.parse(e.data);
      handlers.onAgentUpdate?.(data);
    } catch {}
  });

  es.addEventListener('complete', (e) => {
    try {
      const data = JSON.parse(e.data);
      handlers.onComplete?.(data);
    } catch {}
    es.close();
  });

  es.addEventListener('error', (e) => {
    handlers.onError?.(e);
  });

  es.onerror = (e) => {
    if (es.readyState === EventSource.CLOSED) return;
    handlers.onError?.(e);
  };

  return es;
}

// ─── Download helpers ─────────────────────────────────────────────────────

export function downloadJSON(data, filename = 'starzy-results.json') {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadMarkdown(text, filename = 'starred-repos.md') {
  const blob = new Blob([text], { type: 'text/markdown' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
