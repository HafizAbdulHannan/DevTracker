export const API_CONFIG = {
  mode: (import.meta.env.VITE_API_MODE as 'local' | 'remote' | undefined) ?? 'local',
  baseUrl: (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:5000/api/v1',
  storageKeys: {
    accounts: 'devtracker_accounts_v1',
    session: 'devtracker_active_user_id_v1',
    workspaces: 'devtracker_workspaces_v1',
    feedback: 'devtracker_feedback_v1',
    theme: 'devtracker_theme_v2',
  },
} as const;
