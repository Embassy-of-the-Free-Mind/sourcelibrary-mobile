import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

import {
  BASE_URL,
  fetchBook,
  getBookThumb,
  getPageImage,
  type BookDetail,
  type PageText,
} from '@/lib/api';

/**
 * Offline books. Two download modes:
 *  - 'text'  — just the translation/original text (small, a few hundred KB)
 *  - 'full'  — facsimile page images + text (hundreds of KB per page)
 *
 * Layout on disk (documentDirectory):
 *   books/<id>/meta.json          — DownloadedBook manifest entry (duplicated for recovery)
 *   books/<id>/text.json          — { pages: [{ n, id, t, o }] }
 *   books/<id>/cover.jpg
 *   books/<id>/pages/<n>.jpg      — full mode only
 *
 * The index of all downloads lives in AsyncStorage under downloads:v1.
 *
 * Text comes from /api/books/[id]/text (wrapper-stripped server-side). The
 * anonymous API budget allows ~500 text pages/day — if the server clamps a
 * chunk we mark the download `truncated` and tell the reader, rather than
 * silently storing a partial book.
 */

export type DownloadMode = 'text' | 'full';

export interface DownloadedBook {
  id: string;
  title: string;
  author?: string;
  mode: DownloadMode;
  pagesCount: number; // readable pages in the book
  textPages: number; // pages of text actually stored
  imagesDownloaded: number; // page images actually stored (full mode)
  truncated: boolean; // text download hit the daily budget
  sizeBytes: number;
  downloadedAt: number;
}

export interface StoredPageText {
  n: number; // page_number
  id?: string; // pages.id — needed for website deep links
  t?: string; // translation
  o?: string; // original (OCR)
}

export interface DownloadProgress {
  phase: 'text' | 'images' | 'finalizing';
  done: number;
  total: number;
}

const INDEX_KEY = 'downloads:v1';
const booksDir = `${FileSystem.documentDirectory}books/`;
const bookDir = (id: string) => `${booksDir}${id}/`;

// ---------- index ----------

export async function getDownloads(): Promise<DownloadedBook[]> {
  try {
    const raw = await AsyncStorage.getItem(INDEX_KEY);
    return raw ? (JSON.parse(raw) as DownloadedBook[]) : [];
  } catch {
    return [];
  }
}

export async function getDownload(id: string): Promise<DownloadedBook | undefined> {
  return (await getDownloads()).find(d => d.id === id);
}

async function saveIndexEntry(entry: DownloadedBook): Promise<void> {
  const all = (await getDownloads()).filter(d => d.id !== entry.id);
  await AsyncStorage.setItem(INDEX_KEY, JSON.stringify([entry, ...all]));
}

export async function removeDownload(id: string): Promise<void> {
  const all = (await getDownloads()).filter(d => d.id !== id);
  await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(all));
  await FileSystem.deleteAsync(bookDir(id), { idempotent: true });
}

// ---------- local reads (used by the reader when offline) ----------

export async function getLocalText(id: string): Promise<StoredPageText[] | null> {
  try {
    const raw = await FileSystem.readAsStringAsync(`${bookDir(id)}text.json`);
    return (JSON.parse(raw) as { pages: StoredPageText[] }).pages;
  } catch {
    return null;
  }
}

export function getLocalPageImageUri(id: string, pageNumber: number): string {
  return `${bookDir(id)}pages/${pageNumber}.jpg`;
}

export function getLocalCoverUri(id: string): string {
  return `${bookDir(id)}cover.jpg`;
}

// ---------- download ----------

const TEXT_CHUNK = 100;
const IMAGE_CONCURRENCY = 4;

/** ~KB per facsimile page, for the size estimate shown before downloading. */
export const IMAGE_KB_ESTIMATE = 250;

export async function downloadBook(
  book: BookDetail,
  mode: DownloadMode,
  onProgress: (p: DownloadProgress) => void,
): Promise<DownloadedBook> {
  const dir = bookDir(book.id);
  await FileSystem.makeDirectoryAsync(`${dir}pages/`, { intermediates: true });

  const readablePages = (book.pages ?? []).filter(
    p => p.page_number > 0 && getPageImage(p),
  );
  const pageIdByNumber = new Map(readablePages.map(p => [p.page_number, p.id]));
  let sizeBytes = 0;

  // 1) Text, in chunks so progress is visible and budget clamps are detectable.
  const maxPage = readablePages.reduce((m, p) => Math.max(m, p.page_number), 0);
  const stored: StoredPageText[] = [];
  let truncated = false;
  onProgress({ phase: 'text', done: 0, total: maxPage });

  for (let from = 1; from <= maxPage && !truncated; from += TEXT_CHUNK) {
    const to = Math.min(from + TEXT_CHUNK - 1, maxPage);
    const res = await fetch(
      `${BASE_URL}/api/books/${book.id}/text?from=${from}&to=${to}&content=both`,
      { headers: { 'X-Client': 'SourceLibraryApp/0.1' } },
    );
    if (res.status === 429) {
      truncated = true;
      break;
    }
    if (!res.ok) throw new Error(`Text download failed (HTTP ${res.status})`);
    const data = (await res.json()) as {
      pages?: PageText[];
      budget?: unknown;
    };
    for (const p of data.pages ?? []) {
      if (p.page_number < from || p.page_number > to) continue; // endpoint over-returns
      stored.push({
        n: p.page_number,
        id: pageIdByNumber.get(p.page_number),
        t: p.translation || undefined,
        o: p.ocr || undefined,
      });
    }
    // A budget block means the server clamped this request — stop cleanly.
    if (data.budget) truncated = true;
    onProgress({ phase: 'text', done: to, total: maxPage });
  }

  stored.sort((a, b) => a.n - b.n);
  const textJson = JSON.stringify({ pages: stored });
  await FileSystem.writeAsStringAsync(`${dir}text.json`, textJson);
  sizeBytes += textJson.length;

  // 2) Cover (both modes — powers offline lists).
  const thumb = getBookThumb(book);
  if (thumb) {
    try {
      const r = await FileSystem.downloadAsync(thumb, `${dir}cover.jpg`);
      sizeBytes += Number(r.headers['content-length'] ?? 0);
    } catch {
      // cover is cosmetic
    }
  }

  // 3) Page images (full mode).
  let imagesDownloaded = 0;
  if (mode === 'full') {
    onProgress({ phase: 'images', done: 0, total: readablePages.length });
    const queue = [...readablePages];
    const workers = Array.from({ length: IMAGE_CONCURRENCY }, async () => {
      for (;;) {
        const page = queue.shift();
        if (!page) return;
        try {
          const r = await FileSystem.downloadAsync(
            getPageImage(page)!,
            `${dir}pages/${page.page_number}.jpg`,
          );
          const info = await FileSystem.getInfoAsync(r.uri);
          if (info.exists && 'size' in info) sizeBytes += info.size ?? 0;
          imagesDownloaded++;
        } catch {
          // Skip a failed page rather than aborting a 300-page download.
        }
        onProgress({ phase: 'images', done: imagesDownloaded, total: readablePages.length });
      }
    });
    await Promise.all(workers);
  }

  onProgress({ phase: 'finalizing', done: 1, total: 1 });
  const entry: DownloadedBook = {
    id: book.id,
    title: book.display_title || book.title,
    author: book.author,
    mode,
    pagesCount: readablePages.length,
    textPages: stored.filter(p => p.t || p.o).length,
    imagesDownloaded,
    truncated,
    sizeBytes,
    downloadedAt: Date.now(),
  };
  await FileSystem.writeAsStringAsync(`${dir}meta.json`, JSON.stringify(entry));
  await saveIndexEntry(entry);
  return entry;
}

/** Book detail that works offline: local meta+text when downloaded, else network. */
export async function fetchBookOfflineFirst(id: string): Promise<{
  book: BookDetail | null;
  download: DownloadedBook | undefined;
  localText: StoredPageText[] | null;
}> {
  const download = await getDownload(id);
  const localText = download ? await getLocalText(id) : null;
  try {
    const book = await fetchBook(id);
    return { book, download, localText };
  } catch {
    return { book: null, download, localText };
  }
}
