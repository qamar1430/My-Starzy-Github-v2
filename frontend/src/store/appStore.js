/**
 * App Store — Lightweight state management using React Context + useReducer.
 * No external dependencies needed (no Redux/Zustand).
 */

// ─── Initial State ────────────────────────────────────────────────────────

export const initialState = {
  // Navigation
  currentPage: 'dashboard',   // 'dashboard' | 'analysis' | 'results' | 'settings'

  // Auth
  githubToken: localStorage.getItem('gh_token') || '',
  githubUsername: localStorage.getItem('gh_username') || '',

  // Session
  sessionId: null,
  sessionStatus: 'idle',      // 'idle' | 'running' | 'paused' | 'completed' | 'failed'
  existingSessions: [],

  // Progress
  progress: {
    overall: 0,               // 0–100
    currentAgent: null,
    currentTask: '',
    agentStats: {},           // { agentName: { status, progress, tasksCompleted, totalTasks } }
    startedAt: null,
    estimatedETA: null,
    reposProcessed: 0,
    totalRepos: 0,
  },

  // Results
  results: null,
  repos: [],
  reposMeta: { total: 0, page: 1, hasMore: false },
  repoFilters: { category: '', language: '', search: '' },

  // Providers
  providers: [],
  providerKeys: {},

  // UI
  loading: false,
  error: null,
  notification: null,         // { type: 'success'|'error'|'info', message: string }
  activeTab: 'overview',      // results tabs
};

// ─── Action Types ─────────────────────────────────────────────────────────

export const ACTIONS = {
  // Navigation
  SET_PAGE: 'SET_PAGE',

  // Auth
  SET_CREDENTIALS: 'SET_CREDENTIALS',

  // Session
  SET_SESSION: 'SET_SESSION',
  SET_SESSION_STATUS: 'SET_SESSION_STATUS',
  SET_EXISTING_SESSIONS: 'SET_EXISTING_SESSIONS',

  // Progress
  UPDATE_PROGRESS: 'UPDATE_PROGRESS',
  UPDATE_AGENT: 'UPDATE_AGENT',
  RESET_PROGRESS: 'RESET_PROGRESS',

  // Results
  SET_RESULTS: 'SET_RESULTS',
  SET_REPOS: 'SET_REPOS',
  SET_REPO_FILTERS: 'SET_REPO_FILTERS',

  // Providers
  SET_PROVIDERS: 'SET_PROVIDERS',
  SET_PROVIDER_KEYS: 'SET_PROVIDER_KEYS',

  // UI
  SET_LOADING: 'SET_LOADING',
  SET_ERROR: 'SET_ERROR',
  CLEAR_ERROR: 'CLEAR_ERROR',
  SET_NOTIFICATION: 'SET_NOTIFICATION',
  CLEAR_NOTIFICATION: 'CLEAR_NOTIFICATION',
  SET_ACTIVE_TAB: 'SET_ACTIVE_TAB',
};

// ─── Reducer ──────────────────────────────────────────────────────────────

export function appReducer(state, action) {
  switch (action.type) {
    case ACTIONS.SET_PAGE:
      return { ...state, currentPage: action.payload };

    case ACTIONS.SET_CREDENTIALS:
      localStorage.setItem('gh_token', action.payload.token || '');
      localStorage.setItem('gh_username', action.payload.username || '');
      return {
        ...state,
        githubToken: action.payload.token || '',
        githubUsername: action.payload.username || '',
      };

    case ACTIONS.SET_SESSION:
      return { ...state, sessionId: action.payload };

    case ACTIONS.SET_SESSION_STATUS:
      return { ...state, sessionStatus: action.payload };

    case ACTIONS.SET_EXISTING_SESSIONS:
      return { ...state, existingSessions: action.payload };

    case ACTIONS.UPDATE_PROGRESS:
      return {
        ...state,
        progress: { ...state.progress, ...action.payload },
      };

    case ACTIONS.UPDATE_AGENT: {
      const { name, ...agentData } = action.payload;
      return {
        ...state,
        progress: {
          ...state.progress,
          agentStats: {
            ...state.progress.agentStats,
            [name]: { ...(state.progress.agentStats[name] || {}), ...agentData },
          },
        },
      };
    }

    case ACTIONS.RESET_PROGRESS:
      return {
        ...state,
        progress: { ...initialState.progress },
        sessionStatus: 'idle',
        sessionId: null,
      };

    case ACTIONS.SET_RESULTS:
      return { ...state, results: action.payload };

    case ACTIONS.SET_REPOS:
      return {
        ...state,
        repos: action.payload.repos || [],
        reposMeta: {
          total: action.payload.total || 0,
          page: action.payload.page || 1,
          hasMore: action.payload.has_more || false,
        },
      };

    case ACTIONS.SET_REPO_FILTERS:
      return { ...state, repoFilters: { ...state.repoFilters, ...action.payload } };

    case ACTIONS.SET_PROVIDERS:
      return { ...state, providers: action.payload };

    case ACTIONS.SET_PROVIDER_KEYS:
      return { ...state, providerKeys: { ...state.providerKeys, ...action.payload } };

    case ACTIONS.SET_LOADING:
      return { ...state, loading: action.payload };

    case ACTIONS.SET_ERROR:
      return { ...state, error: action.payload, loading: false };

    case ACTIONS.CLEAR_ERROR:
      return { ...state, error: null };

    case ACTIONS.SET_NOTIFICATION:
      return { ...state, notification: action.payload };

    case ACTIONS.CLEAR_NOTIFICATION:
      return { ...state, notification: null };

    case ACTIONS.SET_ACTIVE_TAB:
      return { ...state, activeTab: action.payload };

    default:
      return state;
  }
}

// ─── Action Creators ──────────────────────────────────────────────────────

export const actions = {
  setPage: (page) => ({ type: ACTIONS.SET_PAGE, payload: page }),
  setCredentials: (token, username) => ({
    type: ACTIONS.SET_CREDENTIALS,
    payload: { token, username },
  }),
  setSession: (id) => ({ type: ACTIONS.SET_SESSION, payload: id }),
  setSessionStatus: (status) => ({ type: ACTIONS.SET_SESSION_STATUS, payload: status }),
  setExistingSessions: (sessions) => ({ type: ACTIONS.SET_EXISTING_SESSIONS, payload: sessions }),
  updateProgress: (data) => ({ type: ACTIONS.UPDATE_PROGRESS, payload: data }),
  updateAgent: (data) => ({ type: ACTIONS.UPDATE_AGENT, payload: data }),
  resetProgress: () => ({ type: ACTIONS.RESET_PROGRESS }),
  setResults: (results) => ({ type: ACTIONS.SET_RESULTS, payload: results }),
  setRepos: (data) => ({ type: ACTIONS.SET_REPOS, payload: data }),
  setRepoFilters: (filters) => ({ type: ACTIONS.SET_REPO_FILTERS, payload: filters }),
  setProviders: (providers) => ({ type: ACTIONS.SET_PROVIDERS, payload: providers }),
  setProviderKeys: (keys) => ({ type: ACTIONS.SET_PROVIDER_KEYS, payload: keys }),
  setLoading: (loading) => ({ type: ACTIONS.SET_LOADING, payload: loading }),
  setError: (error) => ({ type: ACTIONS.SET_ERROR, payload: error }),
  clearError: () => ({ type: ACTIONS.CLEAR_ERROR }),
  notify: (type, message) => ({
    type: ACTIONS.SET_NOTIFICATION,
    payload: { type, message },
  }),
  clearNotification: () => ({ type: ACTIONS.CLEAR_NOTIFICATION }),
  setActiveTab: (tab) => ({ type: ACTIONS.SET_ACTIVE_TAB, payload: tab }),
};
