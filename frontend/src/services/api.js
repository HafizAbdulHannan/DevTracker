const API_BASE = import.meta.env.VITE_API_URL || '/api';
const TOKEN_STORAGE_KEY = 'devtracker_auth_token';

let unauthorizedHandler = null;

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = typeof fn === 'function' ? fn : null;
}

export function getStoredToken() {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredToken(token) {
  try {
    if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function clearStoredToken() {
  setStoredToken('');
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let message = 'Request failed';
    let code = '';
    try {
      const data = await res.json();
      if (data?.message) message = data.message;
      if (data?.code) code = data.code;
    } catch {
      // ignore parse error
    }

    const isAuthAttempt =
      path.startsWith('/auth/login') ||
      path.startsWith('/auth/signup') ||
      path.startsWith('/auth/forgot-password') ||
      path.startsWith('/auth/reset-password') ||
      path.startsWith('/auth/deactivate') ||
      path.startsWith('/auth/account');

    if (res.status === 401 && !isAuthAttempt && unauthorizedHandler) {
      unauthorizedHandler(message);
    }

    const err = new Error(message);
    err.status = res.status;
    err.code = code;
    throw err;
  }

  return res.json();
}

// Auth & Account API
export function signupUser(payload) {
  return request('/auth/signup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginUser(payload) {
  return request('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function requestPasswordResetEmail(email) {
  return request('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function resetPasswordWithCode(payload) {
  return request('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchCurrentUser() {
  return request('/auth/me');
}

export function updateUserProfile(payload) {
  return request('/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function logoutAllUserSessions() {
  return request('/auth/logout-all', {
    method: 'POST',
  });
}

export function deactivateUserAccount(password) {
  return request('/auth/deactivate', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export function deleteUserAccount(password) {
  return request('/auth/account', {
    method: 'DELETE',
    body: JSON.stringify({ password }),
  });
}

// Tasks + Reminders API
export function fetchTasks() {
  return request('/tasks');
}

export function createTask(payload) {
  return request('/tasks', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateTask(id, payload) {
  return request(`/tasks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteTask(id) {
  return request(`/tasks/${id}`, {
    method: 'DELETE',
  });
}

// Habits (Adopt / Lose) API
export function fetchHabits() {
  return request('/habits');
}

export function createHabit(payload) {
  return request('/habits', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function toggleHabitCheckin(id, date) {
  return request(`/habits/${id}/checkin`, {
    method: 'PATCH',
    ...(date ? { body: JSON.stringify({ date }) } : {}),
  });
}

export function logHabitSlip(id) {
  return request(`/habits/${id}/slip`, {
    method: 'PATCH',
  });
}

export function deleteHabit(id) {
  return request(`/habits/${id}`, {
    method: 'DELETE',
  });
}

// Calendar & Analytics API (scoped to tasks | schedule | adopt | lose)
export function fetchCalendar(month, scope = 'all') {
  const params = new URLSearchParams();
  if (month) params.set('month', month);
  if (scope) params.set('scope', scope);
  const qs = params.toString();
  return request(`/calendar${qs ? `?${qs}` : ''}`);
}

export function fetchAnalytics(scope = 'tasks') {
  const query = scope ? `?scope=${encodeURIComponent(scope)}` : '';
  return request(`/analytics${query}`);
}

// AI Companion Chat & Gemini Studio TTS API
export function sendAiChat(payload) {
  return request('/ai/chat', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchAiSpeechBlob(payload, signal) {
  const token = getStoredToken();
  const res = await fetch(`${API_BASE}/ai/speak`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) {
    throw new Error('Gemini TTS unavailable');
  }
  return res.blob();
}

export async function fetchAiSpeechStream(payload, signal) {
  const token = getStoredToken();
  const res = await fetch(`${API_BASE}/ai/speak-stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) {
    throw new Error('Gemini TTS stream unavailable');
  }
  return res;
}

export function buildGeminiLiveWsUrl({ voice = 'Puck', lang = '' } = {}) {
  const token = getStoredToken();
  const params = new URLSearchParams();
  if (token) params.set('token', token);
  if (voice) params.set('voice', voice);
  if (lang) params.set('lang', lang);

  if (API_BASE.startsWith('http://') || API_BASE.startsWith('https://')) {
    const wsBase = API_BASE.replace(/^http/i, 'ws').replace(/\/$/, '');
    return `${wsBase}/ai/live?${params.toString()}`;
  }

  // In local Vite dev, connect directly to Express WS on port 5000 (avoids Vite HMR proxy interference)
  if (import.meta.env.DEV) {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.hostname || 'localhost';
    return `${proto}//${host}:5000/api/ai/live?${params.toString()}`;
  }

  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${API_BASE}/ai/live?${params.toString()}`;
}

// Daily & Manual-Refresh Quotes & Poetry API
export function fetchDailyQuote(dateISO = '') {
  const query = dateISO ? `?date=${encodeURIComponent(dateISO)}` : '';
  return request(`/quotes/daily${query}`);
}

export function fetchRandomQuote(excludeIds = []) {
  const query =
    Array.isArray(excludeIds) && excludeIds.length > 0
      ? `?exclude=${encodeURIComponent(excludeIds.slice(-25).join(','))}`
      : '';
  return request(`/quotes/random${query}`);
}

// Background Web Push & Email Reminder API
export function fetchReminderStatus() {
  return request('/reminders/status');
}

export function subscribePushEndpoint(subscription) {
  return request('/reminders/push-subscribe', {
    method: 'POST',
    body: JSON.stringify({ subscription }),
  });
}

export function unsubscribePushEndpoint(endpoint = '') {
  return request('/reminders/push-unsubscribe', {
    method: 'POST',
    body: JSON.stringify({ endpoint }),
  });
}

export function updateReminderPreferences(payload) {
  return request('/reminders/preferences', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function sendTestReminder() {
  return request('/reminders/test', {
    method: 'POST',
  });
}

// Multi-Language Compiler & Sandbox API
export function fetchCompilerLanguages() {
  return request('/compiler/languages');
}

export function transformCompilerCode(payload) {
  return request('/compiler/transform', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function runCompilerCode(payload) {
  return request('/compiler/run', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchSnippets() {
  return request('/compiler/snippets');
}

export function createSnippet(payload) {
  return request('/compiler/snippets', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateSnippet(id, payload) {
  return request(`/compiler/snippets/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteSnippet(id) {
  return request(`/compiler/snippets/${id}`, {
    method: 'DELETE',
  });
}

// Privacy Data Export API
export function exportAccountData() {
  return request('/auth/export-data');
}

// Live Developer News API (Multi-source Tech, Programming, GPUs, Laptops, Phones & Tablets)
export function fetchDeveloperNews({ topic = 'All', source = 'All', q = '', refresh = false } = {}) {
  const params = new URLSearchParams();
  if (topic && topic !== 'All') params.set('topic', topic);
  if (source && source !== 'All') params.set('source', source);
  if (q && q.trim()) params.set('q', q.trim());
  if (refresh) params.set('refresh', '1');
  const qs = params.toString();
  return request(`/dev-news${qs ? `?${qs}` : ''}`);
}

// Live Developer Hub Discovery (Trending AI/Dev Tools + Video Tips & Articles)
export function fetchLiveDevTools({ refresh = false } = {}) {
  return request(`/dev-hub/tools${refresh ? '?refresh=1' : ''}`);
}

export function fetchLiveVideoTips({ scope = 'All', refresh = false } = {}) {
  const params = new URLSearchParams();
  if (scope && scope !== 'All') params.set('scope', scope);
  if (refresh) params.set('refresh', '1');
  const qs = params.toString();
  return request(`/dev-hub/videos${qs ? `?${qs}` : ''}`);
}

// Community & Support Submissions API (Contact, Feedback, Reviews, Questions, Suggestions, Reports)
export function fetchPublicReviews() {
  return request('/community/public-reviews');
}

export function fetchCommunitySubmissions(type) {
  return request(`/community?type=${encodeURIComponent(type)}`);
}

export function createCommunitySubmission(payload) {
  return request('/community', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function toggleSuggestionUpvote(id) {
  return request(`/community/${encodeURIComponent(id)}/upvote`, {
    method: 'POST',
  });
}

export function deleteCommunitySubmission(id) {
  return request(`/community/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// OAuth 2.0 Providers (GitHub & Google)
export function fetchOAuthProviders() {
  return request('/auth/oauth/providers');
}

export function buildOAuthStartUrl(provider) {
  if (API_BASE.startsWith('http://') || API_BASE.startsWith('https://')) {
    return `${API_BASE.replace(/\/$/, '')}/auth/oauth/${encodeURIComponent(provider)}`;
  }
  if (import.meta.env.DEV) {
    return `http://localhost:5000/api/auth/oauth/${encodeURIComponent(provider)}`;
  }
  return `${API_BASE}/auth/oauth/${encodeURIComponent(provider)}`;
}

// Daily AI & Voice Usage Quota
export function fetchAiUsage() {
  return request('/ai/usage');
}

// Owner Admin Panel API
export function fetchAdminOverview() {
  return request('/admin/overview');
}

export function fetchAdminSubmissions({ type = 'all', status = 'all' } = {}) {
  const params = new URLSearchParams();
  if (type && type !== 'all') params.set('type', type);
  if (status && status !== 'all') params.set('status', status);
  const qs = params.toString();
  return request(`/admin/submissions${qs ? `?${qs}` : ''}`);
}

export function updateAdminSubmission(id, payload) {
  return request(`/admin/submissions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteAdminSubmission(id) {
  return request(`/admin/submissions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function fetchAdminUsers() {
  return request('/admin/users');
}

export function updateAdminUser(id, payload) {
  return request(`/admin/users/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
