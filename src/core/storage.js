const STORAGE_KEY = 'scratchQuiz.v1';
const MAX_HISTORY_ENTRIES = 20;

const DEFAULT_STATE = {
  profile: {
    username: '',
    avatar: '🦊',
  },
  history: [],
};

function getStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function normalizeState(raw) {
  const profileObj = raw && typeof raw.profile === 'object' && raw.profile !== null
    ? raw.profile
    : {};

  return {
    profile: {
      username: typeof profileObj.username === 'string' ? profileObj.username : '',
      avatar: typeof profileObj.avatar === 'string' && profileObj.avatar.length > 0
        ? profileObj.avatar
        : DEFAULT_STATE.profile.avatar,
    },
    history: Array.isArray(raw?.history) ? raw.history.slice(0, MAX_HISTORY_ENTRIES) : [],
  };
}

function writeState(state) {
  const storage = getStorage();
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function loadState() {
  const storage = getStorage();
  if (!storage) {
    return normalizeState(DEFAULT_STATE);
  }
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      return normalizeState(DEFAULT_STATE);
    }
    return normalizeState(JSON.parse(raw));
  } catch {
    return normalizeState(DEFAULT_STATE);
  }
}

export function saveProfile(username, avatar) {
  const current = loadState();
  const next = {
    ...current,
    profile: {
      username: typeof username === 'string' ? username.trim() : '',
      avatar: typeof avatar === 'string' && avatar.length > 0 ? avatar : current.profile.avatar,
    },
  };
  writeState(next);
  return next;
}

export function appendHistory(entry) {
  const current = loadState();
  const next = {
    ...current,
    history: [entry, ...current.history].slice(0, MAX_HISTORY_ENTRIES),
  };
  writeState(next);
  return next;
}

export function clearHistory() {
  const current = loadState();
  const next = {
    ...current,
    history: [],
  };
  writeState(next);
  return next;
}
