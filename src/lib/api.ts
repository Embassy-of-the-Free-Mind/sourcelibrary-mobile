/**
 * Source Library API client.
 *
 * The app is a pure client of sourcelibrary.org's public endpoints — no
 * mobile-specific backend. Text is only ever consumed through endpoints that
 * strip editorial wrappers server-side (/text); never render raw page OCR
 * from other sources.
 */

export const BASE_URL = 'https://sourcelibrary.org';

const CLIENT_HEADERS = {
  'X-Client': 'SourceLibraryApp/0.1',
  Accept: 'application/json',
};

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, { headers: CLIENT_HEADERS });
  if (!res.ok) {
    throw new Error(`API ${res.status} on ${path}`);
  }
  return res.json() as Promise<T>;
}

// ---------- Types (fields the app actually uses) ----------

export interface LibraryBook {
  id: string;
  title: string;
  display_title?: string;
  author?: string;
  language?: string;
  published?: string;
  pages_count: number;
  pages_ocr?: number;
  pages_translated?: number;
  is_first_translation?: boolean;
  slug?: string;
  translation_percent?: number;
  thumbnail?: string;
  image_thumb?: string;
  thumbnail_blob?: string;
}

export interface BookPage {
  id: string;
  page_number: number;
  photo?: string;
  display_photo?: string;
  archived_photo?: string;
  thumbnail?: string;
  thumbnail_blob?: string;
}

export interface BookDetail extends LibraryBook {
  publisher?: string;
  place_published?: string;
  description?: string;
  summary?: string;
  reading_summary?: string;
  collections?: string[];
  image_source?: {
    provider?: string;
    provider_name?: string;
    contributing_library?: string;
  };
  pages?: BookPage[];
}

export interface Collection {
  slug: string;
  title: string;
  description?: string;
  book_count?: number;
  featured_images?: { image_url?: string; extracted_url?: string; thumbnail_url?: string }[];
}

export interface GalleryItem {
  pageId: string;
  bookId: string;
  pageNumber: number;
  detectionIndex?: number;
  imageUrl?: string;
  extractedUrl?: string;
  thumbnailUrl?: string;
  bookTitle?: string;
  author?: string;
  year?: number;
  description?: string;
  museumDescription?: string;
  aspect?: number;
}

export interface PageText {
  page_number: number;
  page_id?: string;
  ocr?: string;
  translation?: string;
}

// ---------- Fetchers ----------

export function getBookThumb(b: LibraryBook): string | undefined {
  return b.image_thumb || b.thumbnail_blob || b.thumbnail;
}

export async function fetchLibrary(params: {
  page?: number; // 1-based; translated to the API's skip/limit
  limit?: number;
  search?: string;
  collection?: string;
}): Promise<{ books: LibraryBook[]; total: number }> {
  const limit = params.limit ?? 24;
  const q = new URLSearchParams();
  q.set('limit', String(limit));
  q.set('skip', String(((params.page ?? 1) - 1) * limit));
  if (params.search) q.set('search', params.search);
  if (params.collection) q.set('collection', params.collection);
  return getJson(`/api/books/library?${q}`);
}

export async function fetchBook(id: string): Promise<BookDetail> {
  return getJson(`/api/books/${id}`);
}

export async function fetchCollections(): Promise<{ collections: Collection[] }> {
  return getJson('/api/collections');
}

export async function fetchGallery(params: {
  page?: number; // 1-based; translated to the API's offset/limit
  limit?: number;
}): Promise<{ items: GalleryItem[] }> {
  const limit = params.limit ?? 30;
  const q = new URLSearchParams();
  q.set('limit', String(limit));
  q.set('offset', String(((params.page ?? 1) - 1) * limit));
  return getJson(`/api/gallery?${q}`);
}

/** Wrapper-stripped OCR + translation for a single page. */
export async function fetchPageText(
  bookId: string,
  pageNumber: number,
): Promise<PageText | null> {
  const data = await getJson<{ pages?: PageText[] }>(
    `/api/books/${bookId}/text?from=${pageNumber}&to=${pageNumber}&content=both`,
  );
  return data.pages?.find(p => p.page_number === pageNumber) ?? null;
}

/** The page image the reader should display, in priority order. */
export function getPageImage(p: BookPage): string | undefined {
  return p.display_photo || p.archived_photo || p.photo;
}

export function getBookUrl(book: { slug?: string; id: string }): string {
  return `${BASE_URL}/book/${book.slug || book.id}`;
}
