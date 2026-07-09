import AsyncStorage from '@react-native-async-storage/async-storage';

/** Locally persisted reading history — powers "Continue reading" on Home. */
export interface RecentBook {
  id: string;
  title: string;
  author?: string;
  thumb?: string;
  pageIndex: number;
  pagesCount: number;
  updatedAt: number;
}

const RECENTS_KEY = 'recents:v1';
const MAX_RECENTS = 20;

export async function getRecents(): Promise<RecentBook[]> {
  try {
    const raw = await AsyncStorage.getItem(RECENTS_KEY);
    return raw ? (JSON.parse(raw) as RecentBook[]) : [];
  } catch {
    return [];
  }
}

export async function saveRecent(entry: RecentBook): Promise<void> {
  try {
    const recents = await getRecents();
    const rest = recents.filter(r => r.id !== entry.id);
    const next = [entry, ...rest].slice(0, MAX_RECENTS);
    await AsyncStorage.setItem(RECENTS_KEY, JSON.stringify(next));
  } catch {
    // Reading position is a convenience — never let persistence break reading.
  }
}

export async function getRecent(bookId: string): Promise<RecentBook | undefined> {
  const recents = await getRecents();
  return recents.find(r => r.id === bookId);
}
