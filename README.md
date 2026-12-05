# Pune Metro Saathi — PathAudit

AI-assisted last-mile pedestrian accessibility observation and bilingual civic complaint-draft platform around Pune Metro stations.

> **Hackathon Prototype Notice:** This is an anonymous public hackathon prototype with no user accounts, moderation, or self-service deletion. Published non-identifying report metadata and approximate locations (~100 m rounded grid or station area) are publicly visible on the map and API until the project owner clears event/test data after judging. Complaint drafts remain in browser memory only and are **not submitted** automatically.

## Problem & Evidence Context
Commuters walking the last 500 metres to and from Pune Metro stations frequently encounter broken footpaths, blocked curb ramps, obstructive vehicle parking, construction debris, and waterlogging.

In an analysis published on 04 June 2026, Parisar examined **302 footpath complaints across five Pune wards** submitted during February–March 2026 and reported that **129 (43%)** were awaiting initial processing, rejected, or stuck, while only **23** were resolved within 15 days. That finding reflects the examined five-ward sample (not a citywide failure rate). PathAudit focuses on turning commuter photographs into clearer, structured observations and editable bilingual complaint drafts.

- Primary evidence source: [Parisar — Gaps in Grievance Redress for Footpath Issues in Pune (04 June 2026)](https://parisarpune.org/what-we-do/urban-transport/analysis-reports/gaps-in-grievance-redress-for-footpath-issue-in-pune)

## Core P0 Workflow
1. **Capture / Upload (`Take Photo` & `Upload Photo`)**: Mobile-first capture supporting rear camera and gallery upload (JPEG, PNG, WebP). Browser Canvas compression strips EXIF metadata before upload.
2. **Optional Location**: Users can share GPS transiently (rounded server-side to 3 decimal places, ~100 m grid), place a map pin (rounded server-side), choose a verified Pune Metro station, or leave location unspecified. Free-text browser notes stay in browser memory only.
3. **Server-Side Gemini Analysis (`POST /api/analyze-image`)**: Separates visibly observed facts, reasonable inferences, uncertainties, accessibility impacts, and a prototype triage priority suggestion. Unclear or clean-path photos default to local **Needs Review** (never published).
4. **Human Review & Affirmative Consent (`POST /api/reports`)**: Users review/edit findings, check explicit public-publication consent, and publish a sanitized `user_confirmed` record.
5. **Bilingual Complaint Draft (`POST /api/reports/:id/complaint`)**: Enabled only after report persistence succeeds. Generates editable English or Marathi (Devanagari) drafts in browser memory only (`CIVIC COMPLAINT DRAFT — NOT SUBMITTED`).
6. **Approximate Issue Map & Summary**: Leaflet + OpenStreetMap view with verified station markers, generalized approximate report markers, list-view tile fallback, and clearly separated **DEMO DATA** records.

## Architecture
- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS v4 + Leaflet (`src/`)
- **Backend**: Node.js + Express (`server.ts`, `server/`) with `@google/genai`, `multer` (8 MB limit + magic-byte validation), and `zod`
- **AI**: Server-side `@google/genai` configured via `GEMINI_MODEL` (default `gemini-4-hydrogen`)
- **Storage**: Repository abstraction (`server/storage/`) supporting Cloud Firestore REST (`FIRESTORE_ENABLED=true`) with automatic, transparently disclosed in-memory fallback (`storage_mode: "memory"`)
- **Static Verified Data**: `data/stations.json`, `data/authority_rules.json`, `data/demo_reports.json`

## Local Setup & Scripts
1. Install dependencies: `npm install`
2. Configure environment variables in `.env` (see `.env.example`; never commit secrets):
   - `GEMINI_API_KEY` (required server-side secret)
   - `GEMINI_MODEL` (defaults to `gemini-4-hydrogen`)
   - `FIRESTORE_ENABLED` (`false` by default; `true` when Cloud Firestore + IAM is configured)
3. Run development server (port 3000): `npm run dev`
4. Type-check and build production bundle: `npm run lint && npm run build`
5. Run production server: `npm start`

## Cloud Run Deployment Notes
- Deploy via Google AI Studio Publish to Cloud Run as a dedicated service named `pune-metro-saathi-pathaudit` (keeping `pune-metro-saathi-demo-88722` untouched).
- Keep `GEMINI_API_KEY` exclusively in server-side Secrets / Cloud Run Secret Manager.
- Clear event/test reports after judging when Firestore persistence is enabled.

## Honest Limitations
See [docs/LIMITATIONS.md](docs/LIMITATIONS.md), [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md), and [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) for full details.
