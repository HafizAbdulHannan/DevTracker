const API_BASE = import.meta.env.VITE_API_URL || '/api';
const TOKEN_STORAGE_KEY = 'devtracker_auth_token';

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

export function fetchCurrentUser() {
  return request('/auth/me');
}

export function updateUserProfile(payload) {
  return request('/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deactivateUserAccount() {
  return request('/auth/deactivate', {
    method: 'POST',
  });
}

export function deleteUserAccount() {
  return request('/auth/account', {
    method: 'DELETE',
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

// Calendar & Analytics API
export function fetchCalendar(month) {
  const query = month ? `?month=${encodeURIComponent(month)}` : '';
  return request(`/calendar${query}`);
}

export function fetchAnalytics() {
  return request('/analytics');
}

// AI Coach Chat API
export function sendAiChat(payload) {
  return request('/ai/chat', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// Random Quotes & Poetry API (curated bank + live public quote APIs)
export function fetchRandomQuote(excludeIds = []) {
  const query =
    Array.isArray(excludeIds) && excludeIds.length > 0
      ? `?exclude=${encodeURIComponent(excludeIds.slice(-25).join(','))}`
      : '';
  return request(`/quotes/random${query}`);
}
