# Source Library Mobile

Native iOS/Android app for [Source Library](https://sourcelibrary.org) — historical primary sources, readable and citable. Built with Expo (React Native + TypeScript).

Plan and scope: [sourcelibrary-v2#3116](https://github.com/Embassy-of-the-Free-Mind/sourcelibrary-v2/issues/3116)

## What's here (v1)

- **Home** — downloaded books, continue reading (local history), collections, featured works
- **Library** — browse and search the full catalog, book detail pages
- **Offline downloads** — per book, choose *translation only* (~1 MB) or *full facsimile* (page images + text); downloaded books read fully offline
- **Reader** — two modes: swipeable facsimile pages with pinch-zoom + per-page text panel, or a continuous translation-text mode (site typography) for downloaded books
- **Gallery** — masonry feed of extracted illustrations with a zoomable full-screen viewer
- **Librarian** — the AI librarian chat, streaming with source cards

Design mirrors sourcelibrary.org: cream/warm-ink palette and Cormorant Garamond + Newsreader type, tokens copied from the site's `globals.css` into `src/constants/theme.ts`.

The app is a pure client of sourcelibrary.org's public APIs — there is no mobile backend and no secret configuration.

## Run it

```bash
npm install
npx expo start
```

Scan the QR code with [Expo Go](https://expo.dev/go) (same Wi-Fi), or `npx expo start --tunnel` to test from anywhere.

Type-check with `npx tsc --noEmit`.

## Architecture notes

- `src/lib/api.ts` — the only place that talks to the network. All text comes through wrapper-stripped endpoints (`/api/books/[id]/text`); never render raw page OCR from other fields.
- `src/lib/storage.ts` — local reading positions (AsyncStorage). No accounts in v1.
- `src/app/` — expo-router routes: `(tabs)/` for the four tabs, `book/[id]`, `reader/[id]`, `gallery-viewer`.
- Library/gallery pagination is `skip`/`offset`-based on the server; `api.ts` translates from 1-based pages.
- The First Translation badge requires `pages_translated > 0` (same invariant as the website).
- Pages with negative `page_number` are deliberately soft-hidden upstream — the reader filters them out.
