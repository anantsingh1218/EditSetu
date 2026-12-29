# EditSetu — Project Research

> **Status:** Research snapshot of branch `v1` (with uncommitted UI shell redesign on top of commit `695a133`).
> **Scope:** Full review of frontend, backend, Gemini integration, data layer, tests, `AGENTS.md` compliance, and recommended `skills.sh` packages.

---

## 1. Executive Summary

EditSetu is a mobile-first web app that helps video creators in India find and hire video editors by watching short vertical reels of their real work, describing jobs by voice or text (in Hindi, Telugu, English, or a mix), and sending translated editing briefs.

The codebase is clean, small (~5,245 lines across `src/`, `server/`, `scripts/`, and `tests/`), well-commented, and strongly typed with TypeScript strict mode (`tsc --noEmit` currently passes with zero errors). Core business logic is already well-tested offline with a network guard (`tests/no-network.ts`).

The app is currently a **working demo prototype** (`v0` on `main`, with a `v1` UI shell redesign currently uncommitted in the working tree). It is ready for UX polish and testing, and has clear, predictable gaps before handling real users on Cloud Run (authentication, persistent database, rate limiting, and real reel uploads).

### Tech Stack

| Layer | Technology | Notes |
| --- | --- | --- |
| Frontend | React 19, TypeScript 7, Vite 8, Tailwind CSS v4 | `@fontsource/baloo-2` + `@fontsource/mukta` bundled locally |
| Server | Node.js >= 20.19, Express 5 (`server.ts`, `tsx`) | Single-app architecture; serves API + Vite (dev) or `dist/` (prod) |
| AI / ML | `@google/genai` `^3.12.0` | `interactions.create` + `gemini-embedding-2` (768-dim multimodal) |
| Storage | In-memory (`server/store.ts`) + static JSON (`data/`) | Async `Store` interface ready for Firestore swap |
| Testing | Node built-in test runner (`tsx --test`) | 7 test files; real network blocked by `tests/no-network.ts` |
| Hosting | Google AI Studio Build → Cloud Run | Listens on `0.0.0.0:${PORT || 3000}`; `metadata.json` requests `microphone` |

---

## 2. Architecture & Data Flow

```mermaid
flowchart LR
  subgraph Browser["Browser (React + Vite)"]
    Creator["Creator view<br/>(Home, Reels, Describe, Hire, Requests)"]
    Editor["Editor view<br/>(Profile, My reels, Requests)"]
    Audio["Audio converter<br/>(src/speech.ts + src/wav.ts)"]
  end

  subgraph Server["Express 5 Server (server.ts)"]
    API["/api routes<br/>(server/api.ts)"]
    Roles["Header identity check<br/>(server/roles.ts)"]
    Store["Store interface<br/>(server/store.ts - memory)"]
    Rank["Ranking logic<br/>(server/ranking.ts)"]
    Gemini["Gemini helpers<br/>(server/gemini.ts, describeJob.ts,<br/>matchJob.ts, brief.ts, translate.ts)"]
  end

  subgraph Data["Local Files & External API"]
    Static["public/reels/*.mp4<br/>(4 sample videos, 17.9 MB)"]
    SavedJSON["data/reel-analysis.json<br/>data/reel-embeddings.json"]
    GAPI["Google Gemini API<br/>(server-only GEMINI_API_KEY)"]
  end

  Creator --> Audio --> API
  Creator --> API
  Editor --> API
  API --> Roles --> Store
  API --> Rank
  API --> Gemini --> GAPI
  Store --> SavedJSON
  Browser --> Static
```

### Key Directories

- `src/` — Shared client/server types (`types.ts`, `brief.ts`, `dates.ts`, `wav.ts`), browser helpers (`browse.ts`, `identity.ts`, `sendApi.ts`, `speech.ts`, `useApi.ts`, `useRecorder.ts`, `useReducedMotion.ts`), and React components.
- `server/` — Express API (`api.ts`), role/header middleware (`roles.ts`), storage abstraction (`store.ts`), sample seed data (`samples.ts`), model config (`config.ts`), ranking (`ranking.ts`), and Gemini task modules (`gemini.ts`, `analysis.ts`, `embeddings.ts`, `describeJob.ts`, `matchJob.ts`, `brief.ts`, `translate.ts`, `jobs.ts`).
- `scripts/analyze.ts` — One-shot CLI (`npm run analyze`) that analyses sample reels and generates both video and text embeddings.
- `data/` — Saved offline analysis (`reel-analysis.json`, 2.1 KB) and embeddings (`reel-embeddings.json`, 75 KB).
- `public/reels/` — 4 demo MP4 videos (`food.mp4` 5.2 MB, `gym.mp4` 3.8 MB, `tech.mp4` 2.8 MB, `travel.mp4` 6.1 MB).
- `tests/` — Unit and API integration tests (`analysis`, `browse`, `hire`, `jobs`, `ranking`, `roles`).

---

## 3. Current Feature Inventory

### Creator Experience
- **Home (`src/components/CreatorHome.tsx`):** Hero CTA, current job card, latest request status, 3 clickable example prompts, style filter chips derived from saved reel analysis (`src/browse.ts`), and one preview card per editor.
- **Reel Feed (`src/components/ReelFeed.tsx`, `src/components/ReelCard.tsx`):** Vertical snap-scroll feed with keyboard navigation (Arrow/Page/Home/End/Space), `prefers-reduced-motion` support, muted autoplay fallback (`NotAllowedError`), `visibilitychange` handling, match badges/reasons, style chips, and profile/hire actions.
- **Job Description (`src/components/job/`):** Voice recording up to 60s (`useRecorder.ts`), audio file upload (up to 25 MB, converted client-side to 16 kHz mono 16-bit WAV via `OfflineAudioContext`), silence detection, typing fallback, localized follow-up questions (`length`, `platform`, `deadline`), manual form fallback if Gemini fails, and summary confirmation.
- **Hire & Brief (`src/components/hire/HireFlow.tsx`):** Drafts a 9-section structured brief (with `Suggested` markers for AI-added ideas), validates offer price (₹) and revisions, prevents double-submit with both a ref lock and server-side idempotency, and translates into the editor's first language when not English.
- **My Requests (`src/components/hire/MyRequests.tsx`):** Lists sent requests newest-first with status badges and expandable brief details.

### Editor Experience
- **Role & Editor Switcher (`src/components/EditorView.tsx`):** Demo "Acting as" dropdown fed by `/api/acting-editors` (returns IDs and names only).
- **Tabs (`src/components/EditorTabs.tsx`, `src/components/hire/EditorRequest.tsx`):** View own profile, view own reels + analysis metadata, read incoming requests in translated language (with toggle to original English), and accept or decline once.

### Navigation & Design System
- `Shell.tsx` provides a fixed `h-dvh` frame with header nav on desktop and bottom 3-tab nav on mobile (`grid-cols-3`), plus an explicit Creator/Editor toggle.
- Screen navigation uses `history.pushState` / `replaceState` (`src/components/CreatorView.tsx`) so mobile back buttons/swipes return to the previous screen without changing URL paths.
- Visual tokens live in `src/index.css` (`@theme`: `#201c38` indigo-night, `#ece9f6` indigo-soft, `#fbf7ef` cream, `#f4a926` marigold).

---

## 4. Gemini Integration Deep Dive

Every Gemini call lives on the server and follows strict safety and grounding checks:

| Feature | File | API / Model | Safeguards |
| --- | --- | --- | --- |
| Reel analysis (offline) | `server/gemini.ts` | `files.upload` + `interactions.create` (`fps: 4`, `static`) with `tryModels` | Strict JSON schema, rejects vague 1-word styles, deletes uploaded video afterward, redacts API key from errors |
| Reel & job embeddings | `server/embeddings.ts` | `gemini-embedding-2` (768 dims) | Uses documented `task: search result \| query:` and `title: ... \| text:` formats; falls back to keyword ranking on failure |
| Voice/text job parsing | `server/describeJob.ts` | `interactions.create` with `tryModels`, `store: false` | Audio format/duration/silence validation, 15-day India calendar in prompt, anti-guess `checkPlatform()` so "reel" is not forced to "Instagram" |
| Match reasons | `server/matchJob.ts` | `askOnce` (tries model list once each, 20s shared budget) | Rejects scores/`%`, enforces <= 20 words, requires at least one word grounded in the reel's saved analysis |
| Brief drafting | `server/brief.ts` | `askOnce` (tries model list once each, 20s shared budget) | Server fills `platformAndLength` and `deadline` itself; drops hallucinated prices, dates, or new app names; verifies `quote` + `added` proof |
| Brief translation | `server/translate.ts` | `askOnce` (tries model list once each, 20s shared budget) | Normalises Indian digits to verify numbers match; verifies fixed dates/app names stay intact; checks Unicode script matches target language |

**Notable observation from `data/reel-analysis.json`:**
All 4 saved sample reels were analysed with `gemini-3.5-flash-lite` (the last model in the fallback chain defined in `server/config.ts`: `gemini-helium` → `gemini-4-hydrogen` → `gemini-3.5-flash-lite`).

---

## 5. Findings: Gaps, Risks & Technical Debt

### High Priority (required before public launch)
1. **No real authentication (`server/roles.ts:14-33`).** The server trusts `X-Role` and `X-User-Id` headers directly. Anyone who knows a sample editor ID (e.g., from `/api/acting-editors`) can view or answer their requests.
2. **In-memory data store (`server/store.ts:46-122`).** All jobs, matches, and briefs vanish when the server restarts or Cloud Run scales/replaces an instance. The `Store` interface is already async and ready for Firestore.
3. **No rate limiting on Gemini routes (`server/api.ts:75-206`).** `POST /jobs/describe`, `POST /my/jobs`, `POST /my/jobs/:id/brief`, and `POST /my/requests` can be called repeatedly without per-user throttling, risking quota exhaustion or high billing.
4. **No editor onboarding or reel upload flow (`server/samples.ts`).** Only 4 hardcoded demo profiles and 4 sample reels exist. Editors cannot edit profiles, toggle availability, or upload reels.

### Medium Priority (reliability, UX, performance)
5. **~~`askOnce()` skips fallback models~~ *(fixed)* (`server/gemini.ts`).** Now tries `gemini-helium` → `gemini-4-hydrogen` → `gemini-3.5-flash-lite` once each within a shared 20s time budget before degrading to plain/null.
6. **~~Unbounded `drafts` cache in memory~~ *(fixed)* (`server/api.ts`).** Now capped at 200 entries via `setBounded()` (oldest evicted first) and clears rejected/plain drafts.
7. **Synchronous Gemini calls inside HTTP requests (`server/api.ts:136,204`).** `POST /my/jobs` waits for embedding + reasons before replying; `POST /my/requests` waits for translation before replying (up to ~20–40s on slow calls). *(Retry endpoint `POST /my/requests/:id/translate` is now added for failed translations.)*
8. **~~Missing SPA catch-all in production~~ *(fixed)* (`server.ts`).** Non-file `GET`/`HEAD` requests now serve `dist/index.html` (or `503` if unbuilt).
9. **~~Heavy demo videos & `#t=1` thumbnails~~ *(partially fixed)* (`public/reels/`, `src/components/CreatorHome.tsx`).** Added 4 JPEG poster images (247 KB total) and switched `EditorCard` to `<img>` plus `poster=` on video players; the 4 full MP4s (17.9 MB total) are still served locally until Phase 4 Cloud Storage.
10. **~~No Telugu webfont bundled~~ *(fixed)* (`src/main.tsx`, `src/index.css`).** Added `@fontsource/noto-sans-telugu` (`telugu-400.css` and `telugu-600.css`) as the Telugu fallback after `Mukta`.
11. **~~`POST /my/jobs/:id/brief` doesn't verify `editorId`~~ *(fixed)* (`server/api.ts`).** Now returns `404` for missing/unknown editors and `409` for unavailable editors before calling Gemini.

### Low Priority (polish & maintainability)
12. **Uncommitted `v1` changes in git.** `git status` shows staged deletions/renames (`Header.tsx`, `parts.tsx`), 20 modified files, and 8 untracked files (`.agents/`, `skills-lock.json`, `src/browse.ts`, `CreatorHome.tsx`, `Icon.tsx`, `JobBar.tsx`, `Shell.tsx`, `tests/browse.test.ts`).
13. **~~`useMemo` dependency~~ *(fixed)* (`src/components/CreatorView.tsx`).** `reels` is memoized from `feed`, and `feedReels` depends on `[reels, screen.style]`.
14. **`lint` runs TypeScript type-checking only (`package.json:10`).** No ESLint/formatter rules yet to enforce React hook deps, accessibility lints, or code style automatically.
15. **No frontend component or browser E2E tests.** `tests/` covers server/domain logic well, but UI flows (mic UI, reel snap-scroll, brief editing, mobile bottom nav) are verified manually only.
16. **Missing `README.md` and `Dockerfile`.** Useful for setup docs and explicit Cloud Run packaging if moving outside AI Studio's default build setup.
17. **~~Minor edge case in `normalise()`~~ *(fixed)* (`server/ranking.ts`).** Returns all zeros immediately when `known.length === 0`.

---

## 6. `AGENTS.md` Compliance Check

| Rule | Status | Notes |
| --- | --- | --- |
| Single app (React, TS, Vite, Tailwind, Express in `server.ts`) | Pass | Verified in `package.json` and `server.ts` |
| Listens on `0.0.0.0` using `PORT \|\| 3000` | Pass | `server.ts:11,31` |
| `package.json` has `dev`, `build`, `start`, `lint` | Pass | `package.json:6-13` |
| `metadata.json` with microphone permission | Pass | `metadata.json:4` |
| `@google/genai` server-only with `GEMINI_API_KEY` | Pass | Verified no browser imports |
| Never print/commit API key | Pass | `.env` ignored; `describeError` redacts key |
| No AI coding assistant names in repo files | Pass | Keep docs and commits clean too |
| Never create disallowed instruction files (per `AGENTS.md`) | Pass | Not present |

### Current Verification Snapshot
- `npm run lint` (`tsc --noEmit`): **Passed** (0 errors).
- `npm test`: Non-network unit tests passed; HTTP tests using `127.0.0.1` could not connect inside the restricted command sandbox (`connect EPERM 127.0.0.1`). Run `npm test` in your normal terminal to verify all 7 suites.
- `npm run build` (`vite build`): **Passed** (266 ms; `dist/assets/index-*.js` 272.47 kB / 83.98 kB gzip, `dist/assets/index-*.css` 37.21 kB / 7.88 kB gzip).

---

## 7. Recommended `skills.sh` Skills

> **Security note (from `find-skills`):** Always inspect a skill's `SKILL.md` and source repository before installing. None of the recommended skills below have been installed yet — confirm which ones you want first.

### Already Installed
| Skill | Source | Purpose |
| --- | --- | --- |
| `web-design-guidelines` | `vercel-labs/agent-skills` (locked in `skills-lock.json`) | UI/UX and accessibility compliance audits against Web Interface Guidelines (ready to run on the new `v1` UI files). |

### Recommended Additions (High Value for EditSetu)

1. **`gemini-api-dev`** (`google-gemini/gemini-skills`)
   - **Why EditSetu needs it:** Keeps `@google/genai` SDK usage up to date (including `interactions.create`, structured JSON output, multimodal video/audio input, and `gemini-embedding-2`) and avoids legacy SDK patterns.
   - **Install command:**
     ```bash
     npx skills add google-gemini/gemini-skills --skill gemini-api-dev
     ```
   - **More info:** https://skills.sh/google-gemini/gemini-skills/gemini-api-dev

2. **`vercel-react-best-practices`** (`vercel-labs/agent-skills`)
   - **Why EditSetu needs it:** React performance and architecture rules (eliminating async waterfalls, avoiding unnecessary re-renders, clean effects/memoization — directly relevant to `CreatorView`, `ReelFeed`, and `useApi`). High-trust official source (100K+ installs).
   - **Install command:**
     ```bash
     npx skills add vercel-labs/agent-skills --skill vercel-react-best-practices
     ```
   - **More info:** https://skills.sh/vercel-labs/agent-skills/vercel-react-best-practices

3. **`webapp-testing`** (`anthropics/skills`)
   - **Why EditSetu needs it:** Playwright-based local browser verification workflow — useful for checking mobile snap-scroll reels, keyboard navigation, voice-describe fallback, and hire flows with screenshots.
   - **Install command:**
     ```bash
     npx skills add anthropics/skills --skill webapp-testing
     ```
   - **More info:** https://skills.sh/anthropics/skills/webapp-testing

### Optional / Phase-Specific (Install When Needed)

4. **`frontend-design`** (`anthropics/skills`, 1M+ installs) — Useful if doing another visual redesign pass, though EditSetu already has a strong custom palette, typography, and layout system in `v1`.
   - Command: `npx skills add anthropics/skills --skill frontend-design`
5. **Firebase / Firestore skills** (`firebase/agent-skills`) — Wait until Phase 3 (when replacing `server/store.ts` memory store with Firestore and adding real auth).
6. **Cloud Run deployment skill** — Wait until Phase 5 (if deploying outside AI Studio Build's managed Cloud Run pipeline).

### Not Needed Right Now
- Next.js / SSR-specific skills (EditSetu is Vite + React SPA + Express 5).
- Docker/Kubernetes/microservices skills (single-container Express app).

---

## 8. Open Questions

1. Your message ended with `"...and the "` — was there another file, feature, or check you wanted included?
2. Which of the recommended `skills.sh` packages would you like to install (and at project scope or global scope)?
3. For persistence & auth (Phase 3), do you want to use **Firebase Auth + Firestore** (fits Cloud Run + Google ecosystem) or another backend?
4. Do you want to keep the 4 demo MP4s local for now, or plan for Cloud Storage uploads in the next milestone?
