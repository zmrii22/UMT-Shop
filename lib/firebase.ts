type FirebaseRecord = Record<string, unknown>;

const databaseUrl = process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL?.replace(/\/+$/, '') ?? '';

export const isFirebaseConfigured = Boolean(databaseUrl);

function buildUrl(path: string) {
  return `${databaseUrl}/${path.replace(/^\/+/, '')}.json`;
}

function normalizeCollection<T extends FirebaseRecord>(data: unknown): T[] {
  if (!data) return [];
  if (Array.isArray(data)) return data.filter(Boolean) as T[];
  if (typeof data === 'object') {
    return Object.entries(data as Record<string, T>).map(([key, value]) => ({
      ...value,
      firebase_key: key,
    }));
  }
  return [];
}

export async function getCollection<T extends FirebaseRecord>(path: string): Promise<T[]> {
  if (!isFirebaseConfigured) return [];
  const response = await fetch(buildUrl(path));
  if (!response.ok) throw new Error(`Unable to load ${path} from Firebase.`);
  return normalizeCollection<T>(await response.json());
}

export async function setDocument<T extends FirebaseRecord>(path: string, id: string | number, value: T) {
  if (!isFirebaseConfigured) return;
  const response = await fetch(buildUrl(`${path}/${id}`), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  });
  if (!response.ok) throw new Error(`Unable to save ${path}/${id} to Firebase.`);
}

export async function pushDocument<T extends FirebaseRecord>(path: string, value: T) {
  if (!isFirebaseConfigured) return '';
  const response = await fetch(buildUrl(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  });
  if (!response.ok) throw new Error(`Unable to push document to ${path} in Firebase.`);
  const data = (await response.json()) as { name?: string };
  return data.name ?? '';
}

export async function updateDocument<T extends FirebaseRecord>(path: string, id: string | number, value: Partial<T>) {
  if (!isFirebaseConfigured) {
    return;
  }

  const response = await fetch(buildUrl(`${path}/${id}`), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  });

  if (!response.ok) {
    throw new Error(`Unable to update ${path}/${id} in Firebase.`);
  }
}

export async function deleteDocument(path: string, id: string | number) {
  if (!isFirebaseConfigured) {
    return;
  }

  const response = await fetch(buildUrl(`${path}/${id}`), {
    method: 'DELETE',
  });

  if (!response.ok) {
    throw new Error(`Unable to delete ${path}/${id} from Firebase.`);
  }
}

export async function getNextNumericId(path: string, field: string, fallbackStart: number) {
  const items = await getCollection<Record<string, unknown>>(path);
  const maxId = items.reduce((max, item) => {
    const rawValue = Number(item[field]);
    return Number.isFinite(rawValue) ? Math.max(max, rawValue) : max;
  }, fallbackStart);
  return maxId + 1;
}
