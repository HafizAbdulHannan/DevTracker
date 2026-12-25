import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'devtracker-db.json');

const EMPTY_STATE = {
  users: [],
  tasks: [],
  habits: [],
};

let cache = null;

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadStore() {
  if (cache) return cache;
  ensureDir();
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      cache = {
        users: Array.isArray(parsed?.users) ? parsed.users : [],
        tasks: Array.isArray(parsed?.tasks) ? parsed.tasks : [],
        habits: Array.isArray(parsed?.habits) ? parsed.habits : [],
      };
      return cache;
    }
  } catch (err) {
    console.warn('[LocalStore] Could not read data file, starting fresh:', err.message);
  }
  cache = { ...EMPTY_STATE, users: [], tasks: [], habits: [] };
  persistStore();
  return cache;
}

function persistStore() {
  ensureDir();
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(cache, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpFile, DB_FILE);
}

export function getLocalUsers() {
  return loadStore().users;
}

export function setLocalUsers(nextUsers) {
  const store = loadStore();
  store.users = nextUsers;
  persistStore();
}

export function getLocalTasks() {
  return loadStore().tasks;
}

export function setLocalTasks(nextTasks) {
  const store = loadStore();
  store.tasks = nextTasks;
  persistStore();
}

export function getLocalHabits() {
  return loadStore().habits;
}

export function setLocalHabits(nextHabits) {
  const store = loadStore();
  store.habits = nextHabits;
  persistStore();
}

export function getDataDir() {
  ensureDir();
  return DATA_DIR;
}
