export type UserRole = 'developer' | 'student' | 'creator' | 'founder' | 'general';

export type AccountStatus = 'active' | 'deactivated';

export interface UserAccount {
  id: string;
  name: string;
  username: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  title: string;
  avatarColor: string;
  githubHandle?: string;
  dailyGoalMinutes: number;
  status: AccountStatus;
  deactivatedAt?: string;
  createdAt: string;
  lastLoginAt: string;
}

export type TaskCategory =
  | 'Coding'
  | 'DSA & Prep'
  | 'System Design'
  | 'Learning'
  | 'Health'
  | 'Deep Work'
  | 'Personal';

export type PriorityLevel = 'low' | 'medium' | 'high' | 'critical';

export interface DailyTask {
  id: string;
  title: string;
  category: TaskCategory;
  priority: PriorityLevel;
  targetMinutes: number;
  spentMinutes: number;
  completed: boolean;
  isRoutine: boolean;
  scheduledSlot?: string; // e.g., "09:00"
  streakDays: number;
  lastUpdated: string;
  notes?: string;
}

export interface HabitItem {
  id: string;
  name: string;
  type: 'make' | 'remove';
  cue: string;
  replacement?: string; // for habit remover
  reward: string;
  frequency: 'daily' | 'weekdays' | 'weekends';
  streakDays: number;
  bestStreak: number;
  targetDays: number; // e.g., 21 or 66
  completedDates: string[]; // YYYY-MM-DD
  slips: { date: string; note: string }[]; // for habit remover
  createdAt: string;
}

export interface ScheduleBlock {
  id: string;
  title: string;
  day: string; // Mon, Tue, Wed, Thu, Fri, Sat, Sun
  startTime: string; // "09:00"
  endTime: string; // "10:30"
  category: TaskCategory;
  completed: boolean;
  color: 'sky' | 'emerald' | 'amber' | 'rose' | 'violet';
  linkedTaskId?: string;
}

export interface ReminderItem {
  id: string;
  title: string;
  time: string; // "HH:mm"
  date: string; // "YYYY-MM-DD"
  recurring: 'none' | 'daily' | 'weekdays' | 'weekly';
  channel: 'sound' | 'browser' | 'both';
  category: 'task' | 'habit' | 'health' | 'deploy' | 'custom';
  enabled: boolean;
  triggeredToday?: boolean;
  snoozedUntil?: string;
}

export type RoastPersona = 'senior-dev' | 'desi-uncle' | 'tech-lead' | 'tough-coach';
export type RoastIntensity = 'mild' | 'savage' | 'nuclear';

export interface RoastEntry {
  id: string;
  text: string;
  persona: RoastPersona;
  intensity: RoastIntensity;
  consistencyScoreAtTime: number;
  lowestTaskName?: string;
  createdAt: string;
}

export interface QuoteItem {
  id: string;
  text: string;
  urduText?: string;
  englishTranslation?: string;
  author: string;
  language: 'en' | 'ur' | 'bilingual';
  category: 'Discipline' | 'Coding' | 'Urdu Poetry' | 'Stoicism' | 'Consistency' | 'Motivation';
  source: 'verified-archive' | 'live-internet';
  verifiedNote?: string;
}

export interface CodeJournalEntry {
  id: string;
  title: string;
  language: string;
  tag: 'bug-fix' | 'snippet' | 'architecture' | 'til';
  code: string;
  rootCause: string;
  createdAt: string;
}

export interface DailyHistoryPoint {
  date: string; // YYYY-MM-DD
  consistencyScore: number;
  minutesLogged: number;
  tasksCompleted: number;
  habitsDone: number;
}

export interface FeedbackSubmission {
  id: string;
  authorName: string;
  category: 'feature' | 'bug' | 'praise' | 'ux';
  rating: number;
  title: string;
  message: string;
  votes: number;
  createdAt: string;
}

export interface UserWorkspaceData {
  tasks: DailyTask[];
  habits: HabitItem[];
  schedule: ScheduleBlock[];
  reminders: ReminderItem[];
  roastHistory: RoastEntry[];
  savedQuoteIds: string[];
  customQuotes: QuoteItem[];
  codeJournal: CodeJournalEntry[];
  history: DailyHistoryPoint[];
  pomodoroSessionsCompleted: number;
  burnoutSignals: {
    lateNightSessions: number;
    breaksTakenToday: number;
    contextSwitchesToday: number;
  };
}

export interface ConsistencyMetrics {
  overallScore: number; // 0-100
  grade: 'S' | 'A+' | 'A' | 'B' | 'C' | 'D' | 'F';
  taskCompletionRate: number;
  timeHonestyRate: number;
  habitMakerRate: number;
  habitRemoverRate: number;
  totalMinutesSpent: number;
  totalMinutesTarget: number;
  underInvestedTasks: DailyTask[];
  topTask: DailyTask | null;
  lowestTask: DailyTask | null;
  currentStreakDays: number;
}
