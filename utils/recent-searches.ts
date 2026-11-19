import AsyncStorage from '@react-native-async-storage/async-storage';

export const RECENT_SEARCH_STORAGE_KEY = 'umtshop:recent-searches';
export const MAX_RECENT_SEARCHES = 8;

const RECENT_SEARCH_TTL_MS = 24 * 60 * 60 * 1000;

type RecentSearchRecord = {
  term: string;
  createdAt: number;
};

function normalizeStoredSearches(value: unknown): RecentSearchRecord[] {
  const now = Date.now();
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((entry) => {
      if (typeof entry === 'string') {
        return { term: entry.trim(), createdAt: now };
      }

      if (entry && typeof entry === 'object') {
        const record = entry as Record<string, unknown>;
        const term = String(record.term ?? record.query ?? record.value ?? '').trim();
        const createdAt = Number(record.createdAt ?? record.timestamp ?? now);
        return {
          term,
          createdAt: Number.isFinite(createdAt) ? createdAt : now,
        };
      }

      return { term: '', createdAt: now };
    })
    .filter((entry) => entry.term && now - entry.createdAt < RECENT_SEARCH_TTL_MS)
    .filter((entry, index, entries) => {
      const normalized = entry.term.toLowerCase();
      return entries.findIndex((candidate) => candidate.term.toLowerCase() === normalized) === index;
    })
    .sort((left, right) => right.createdAt - left.createdAt)
    .slice(0, MAX_RECENT_SEARCHES);
}

async function readRecentSearchRecords() {
  const stored = await AsyncStorage.getItem(RECENT_SEARCH_STORAGE_KEY);
  if (!stored) {
    return [];
  }

  const records = normalizeStoredSearches(JSON.parse(stored));
  await AsyncStorage.setItem(RECENT_SEARCH_STORAGE_KEY, JSON.stringify(records));
  return records;
}

export async function loadRecentSearches() {
  try {
    const records = await readRecentSearchRecords();
    return records.map((record) => record.term);
  } catch {
    await AsyncStorage.removeItem(RECENT_SEARCH_STORAGE_KEY);
    return [];
  }
}

export async function saveRecentSearch(value: string) {
  const term = value.trim();
  if (!term) {
    return loadRecentSearches();
  }

  const records = await readRecentSearchRecords();
  const next = [
    { term, createdAt: Date.now() },
    ...records.filter((entry) => entry.term.toLowerCase() !== term.toLowerCase()),
  ].slice(0, MAX_RECENT_SEARCHES);

  await AsyncStorage.setItem(RECENT_SEARCH_STORAGE_KEY, JSON.stringify(next));
  return next.map((record) => record.term);
}

export async function deleteRecentSearch(value: string) {
  const term = value.trim().toLowerCase();
  const next = (await readRecentSearchRecords()).filter((entry) => entry.term.toLowerCase() !== term);
  await AsyncStorage.setItem(RECENT_SEARCH_STORAGE_KEY, JSON.stringify(next));
  return next.map((record) => record.term);
}
