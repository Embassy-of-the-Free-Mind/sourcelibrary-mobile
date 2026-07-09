# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing any code.

# Source Library Mobile — working rules

This app is a pure client of https://sourcelibrary.org's public APIs. No mobile backend, no secrets. The main project's invariants apply here too (see `CLAUDE.md` in the `sourcelibrary-v2` repo); the ones that bite in this codebase:

- **Text only through wrapper-stripped endpoints.** Page text comes from `/api/books/[id]/text` (already runs `stripEditorialWrappers` server-side). Never render `pages.ocr.data`-style raw fields from other endpoints — they contain AI editorial annotation blocks that must not be shown as source text.
- **Reader deep links key on `pages.id`, not page numbers.** When linking to the website, `/book/<slug>/page/<pageId>`.
- **First Translation badge** requires `book.is_first_translation && (book.pages_translated ?? 0) > 0`.
- **Only render books that came from an API listing** (they're filtered `visible: true` server-side). Don't construct image URLs for arbitrary book ids.
- **Pagination**: `/api/books/library` takes `skip`, `/api/gallery` takes `offset`. `src/lib/api.ts` translates from 1-based pages — keep that translation in one place.
- **Negative `page_number` = deliberately soft-hidden pages.** The reader filters them; keep it that way.
- **Librarian chat** streams SSE (`data: {json}\n\n`) from `/api/embassy/chat` via `expo/fetch` (RN's built-in fetch can't stream). Event types: threadId, thinking, tool_call, chunk, sources, citation_fixes, done, error. Anonymous use is server-gated to a few questions/hour — that's policy, don't work around it.
- Run `npx tsc --noEmit` before committing. `npx expo export --platform ios` is the "does it actually bundle" check.
