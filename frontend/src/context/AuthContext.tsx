import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { UserAccount, UserRole } from '../types';
import { SEED_ACCOUNTS } from '../data/seedData';
import { API_CONFIG } from '../services/apiConfig';

export interface SignupPayload {
  name: string;
  username: string;
  email: string;
  password: string;
  role: UserRole;
  title: string;
  githubHandle?: string;
}

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  needsReactivation?: UserAccount;
}

interface AuthContextValue {
  accounts: UserAccount[];
  currentUser: UserAccount | null;
  isAuthenticated: boolean;
  login: (identifier: string, password: string) => AuthActionResult;
  signup: (payload: SignupPayload) => AuthActionResult;
  logout: () => void;
  switchAccount: (accountId: string) => AuthActionResult;
  reactivateAccount: (accountId: string) => AuthActionResult;
  deactivateCurrentAccount: (reason?: string) => void;
  deleteCurrentAccount: (confirmUsername: string) => AuthActionResult;
  updateProfile: (
    updates: Partial<Pick<UserAccount, 'name' | 'title' | 'role' | 'githubHandle' | 'dailyGoalMinutes' | 'avatarColor'>>
  ) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const AVATAR_PALETTE = ['#38BDF8', '#10B981', '#F59E0B', '#F43F5E', '#8B5CF6', '#14B8A6'];

function loadAccounts(): UserAccount[] {
  try {
    const raw = localStorage.getItem(API_CONFIG.storageKeys.accounts);
    if (raw) {
      const parsed = JSON.parse(raw) as UserAccount[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // fallback to seed
  }
  return SEED_ACCOUNTS;
}

function loadActiveUserId(): string | null {
  try {
    const raw = localStorage.getItem(API_CONFIG.storageKeys.session);
    return raw ? raw : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [accounts, setAccounts] = useState<UserAccount[]>(() => loadAccounts());
  const [activeUserId, setActiveUserId] = useState<string | null>(() => loadActiveUserId());

  useEffect(() => {
    try {
      localStorage.setItem(API_CONFIG.storageKeys.accounts, JSON.stringify(accounts));
    } catch {
      // ignore quota errors
    }
  }, [accounts]);

  useEffect(() => {
    try {
      if (activeUserId) {
        localStorage.setItem(API_CONFIG.storageKeys.session, activeUserId);
      } else {
        localStorage.removeItem(API_CONFIG.storageKeys.session);
      }
    } catch {
      // ignore
    }
  }, [activeUserId]);

  const currentUser = useMemo(() => {
    if (!activeUserId) return null;
    const found = accounts.find((a) => a.id === activeUserId);
    if (!found || found.status === 'deactivated') return null;
    return found;
  }, [accounts, activeUserId]);

  const login = useCallback(
    (identifier: string, password: string): AuthActionResult => {
      const cleaned = identifier.trim().toLowerCase();
      if (!cleaned || !password.trim()) {
        return { ok: false, error: 'Enter both your email or username and password.' };
      }

      const match = accounts.find(
        (acc) => acc.email.toLowerCase() === cleaned || acc.username.toLowerCase() === cleaned
      );

      if (!match) {
        return { ok: false, error: 'No DevTracker account matches that email or username.' };
      }

      if (match.passwordHash !== password) {
        return { ok: false, error: 'Incorrect password. Demo accounts use "demo1234".' };
      }

      if (match.status === 'deactivated') {
        return {
          ok: false,
          error: 'This account is currently deactivated. You can reactivate it below.',
          needsReactivation: match,
        };
      }

      const now = new Date().toISOString();
      setAccounts((prev) =>
        prev.map((a) => (a.id === match.id ? { ...a, lastLoginAt: now } : a))
      );
      setActiveUserId(match.id);
      return { ok: true };
    },
    [accounts]
  );

  const signup = useCallback(
    (payload: SignupPayload): AuthActionResult => {
      const email = payload.email.trim().toLowerCase();
      const username = payload.username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');

      if (!payload.name.trim() || !email || !username || payload.password.length < 6) {
        return {
          ok: false,
          error: 'Fill all required fields. Password must be at least 6 characters.',
        };
      }

      if (accounts.some((a) => a.email.toLowerCase() === email)) {
        return { ok: false, error: 'An account with this email already exists.' };
      }

      if (accounts.some((a) => a.username.toLowerCase() === username)) {
        return { ok: false, error: 'That username is already taken.' };
      }

      const now = new Date().toISOString();
      const newAccount: UserAccount = {
        id: `usr-${Date.now()}`,
        name: payload.name.trim(),
        username,
        email,
        passwordHash: payload.password,
        role: payload.role,
        title: payload.title.trim() || (payload.role === 'developer' ? 'Software Developer' : 'Consistency Builder'),
        avatarColor: AVATAR_PALETTE[accounts.length % AVATAR_PALETTE.length],
        githubHandle: payload.githubHandle?.trim() || undefined,
        dailyGoalMinutes: 180,
        status: 'active',
        createdAt: now.slice(0, 10),
        lastLoginAt: now,
      };

      setAccounts((prev) => [...prev, newAccount]);
      setActiveUserId(newAccount.id);
      return { ok: true };
    },
    [accounts]
  );

  const logout = useCallback(() => {
    setActiveUserId(null);
  }, []);

  const switchAccount = useCallback(
    (accountId: string): AuthActionResult => {
      const target = accounts.find((a) => a.id === accountId);
      if (!target) {
        return { ok: false, error: 'Account not found.' };
      }
      if (target.status === 'deactivated') {
        return {
          ok: false,
          error: `${target.name}'s account is deactivated. Reactivate it to sign in.`,
          needsReactivation: target,
        };
      }
      const now = new Date().toISOString();
      setAccounts((prev) =>
        prev.map((a) => (a.id === target.id ? { ...a, lastLoginAt: now } : a))
      );
      setActiveUserId(target.id);
      return { ok: true };
    },
    [accounts]
  );

  const reactivateAccount = useCallback(
    (accountId: string): AuthActionResult => {
      const target = accounts.find((a) => a.id === accountId);
      if (!target) return { ok: false, error: 'Account not found.' };
      const now = new Date().toISOString();
      setAccounts((prev) =>
        prev.map((a) =>
          a.id === accountId
            ? { ...a, status: 'active', deactivatedAt: undefined, lastLoginAt: now }
            : a
        )
      );
      setActiveUserId(accountId);
      return { ok: true };
    },
    [accounts]
  );

  const deactivateCurrentAccount = useCallback(() => {
    if (!activeUserId) return;
    const now = new Date().toISOString().slice(0, 10);
    setAccounts((prev) =>
      prev.map((a) =>
        a.id === activeUserId ? { ...a, status: 'deactivated', deactivatedAt: now } : a
      )
    );
    setActiveUserId(null);
  }, [activeUserId]);

  const deleteCurrentAccount = useCallback(
    (confirmUsername: string): AuthActionResult => {
      if (!currentUser) return { ok: false, error: 'No active account.' };
      if (confirmUsername.trim().toLowerCase() !== currentUser.username.toLowerCase()) {
        return {
          ok: false,
          error: `Type "${currentUser.username}" exactly to confirm permanent deletion.`,
        };
      }

      const deletedId = currentUser.id;
      setAccounts((prev) => prev.filter((a) => a.id !== deletedId));
      setActiveUserId(null);

      // Purge user's workspace from localStorage
      try {
        const raw = localStorage.getItem(API_CONFIG.storageKeys.workspaces);
        if (raw) {
          const allWorkspaces = JSON.parse(raw) as Record<string, unknown>;
          delete allWorkspaces[deletedId];
          localStorage.setItem(API_CONFIG.storageKeys.workspaces, JSON.stringify(allWorkspaces));
        }
      } catch {
        // ignore
      }

      return { ok: true };
    },
    [currentUser]
  );

  const updateProfile = useCallback(
    (
      updates: Partial<
        Pick<
          UserAccount,
          'name' | 'title' | 'role' | 'githubHandle' | 'dailyGoalMinutes' | 'avatarColor'
        >
      >
    ) => {
      if (!activeUserId) return;
      setAccounts((prev) =>
        prev.map((a) => (a.id === activeUserId ? { ...a, ...updates } : a))
      );
    },
    [activeUserId]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      accounts,
      currentUser,
      isAuthenticated: Boolean(currentUser),
      login,
      signup,
      logout,
      switchAccount,
      reactivateAccount,
      deactivateCurrentAccount,
      deleteCurrentAccount,
      updateProfile,
    }),
    [
      accounts,
      currentUser,
      login,
      signup,
      logout,
      switchAccount,
      reactivateAccount,
      deactivateCurrentAccount,
      deleteCurrentAccount,
      updateProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
