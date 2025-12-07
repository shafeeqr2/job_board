# Personal Job Board (React + Vite + IndexedDB + Node crawler)

A simple personal job board that crawls company career pages (Lever, Greenhouse to start), normalizes and filters for software engineering roles, and presents them in a clean React UI with local persistence via IndexedDB.

## Quick Start

Prereqs: Node 18+

1) Install deps
```bash
npm install
```

2) Run the crawler (writes `server/data/jobs.json`)
```bash
npm run crawl
```

3) Start the API
```bash
npm run server
```

4) In a second terminal, start the frontend
```bash
npm run dev
```

- Frontend: http://localhost:5174
- API: http://localhost:3001

The frontend proxies `/api` to `localhost:3001` during development.

## Configuration

Add or edit companies in `server/config/companies.json`:
```json
[
  { "type": "lever", "company": "openai" },
  { "type": "greenhouse", "company": "stripe" }
]
```

Supported sources:
- `lever`: `https://api.lever.co/v0/postings/{company}?mode=json`
- `greenhouse`: `https://boards-api.greenhouse.io/v1/boards/{company}/jobs?content=true`

You can extend with new adapters under `server/sources/`.

## Data Model

See `src/types.ts` for the `Job` interface and enums.

IndexedDB stores a `jobs` object store keyed by `id`. Local-only fields (`status`, `notes`, `isFavorite`) are preserved across server syncs.

## Frontend Structure

- `src/db/indexedDb.ts`: Minimal IndexedDB wrapper and merge logic
- `src/state/JobsContext.tsx`: Loads/syncs jobs, exposes CRUD and filters
- `src/ui/*`: App, filters, list, analytics

## Roadmap

MVP (done)
- IndexedDB persistence with merge
- Status updates, notes, favorites
- Filters/search/sorting
- Lever + Greenhouse crawling

Next
- Add Workday adapter (JSON endpoints with `wd-search` API)
- Add CSV export/import
- Better relevance: TF-IDF/keyword weight, exclude non-eng roles
- Notifications: daily digest or browser notifications for new matches
- Timeline analytics: applications over time by status
- Better UI polish: virtualized list, keyboard shortcuts, dark/light theme toggle
- Headless/cron crawling (e.g., GitHub Action nightly commit to `jobs.json`)

## Notes

- This app is single-user and stores personal annotations locally in the browser.
- Respect robots.txt and site ToS when crawling. Backoff and caching are recommended for production use.


