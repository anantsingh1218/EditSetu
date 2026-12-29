# EditSetu — End-to-End Development Plan

> **How to use this plan:**
> Work on **one task at a time** (per `AGENTS.md`). After each task:
> 1. Run `npm run lint`, `npm test`, and `npm run build`.
> 2. Fix any errors.
> 3. Explain how to test the change.
> 4. Keep comments short and avoid mentioning any AI coding assistant in code, comments, docs, or commit messages.

---

## Completed Foundation (`v0` & `v1` Built)

- [x] **Project setup & Cloud Run compatibility** (`8f57113`, `49ab760`) — React 19, TypeScript, Vite 8, Tailwind CSS v4, Express 5 in `server.ts` listening on `0.0.0.0:${PORT || 3000}`, `metadata.json` with microphone permission, `.env.example`, and `AGENTS.md` rules.
- [x] **Sample editors, reels & offline Gemini analysis** (`49ab760`) — 4 sample editors/reels (`public/reels/`), `scripts/analyze.ts` (`npm run analyze`), strict schema validation, saved `data/reel-analysis.json` and 768-dim multimodal `data/reel-embeddings.json`.
- [x] **Voice & text job description flow** (`695a133`) — In-browser audio recording/upload to 16 kHz mono WAV (`src/speech.ts`, `src/wav.ts`), silence detection, multilingual parsing (`server/describeJob.ts`), platform anti-guess guard, localized follow-up questions, and manual form fallback.
- [x] **Matching & ranking** (`695a133`) — Cosine similarity over video + text embeddings (`server/ranking.ts`), keyword fallback, availability and language grouping, grounded match reasons (`server/matchJob.ts`).
- [x] **Brief drafting, hiring & translation** (`695a133`) — 9-section brief drafting with `Suggested` markers (`server/brief.ts`), double-tap/idempotent send, Indian digit & script checks for translations (`server/translate.ts`), and editor accept/decline once (`server/store.ts`, `server/api.ts`).
- [x] **Automated server/domain test suite** (`49ab760`, `695a133`) — 7 test files under `tests/` with network guard (`tests/no-network.ts`).
- [x] **`v1` UI shell redesign** *(currently uncommitted in working tree)* — `Shell.tsx` (desktop header + mobile 3-tab bottom bar), `CreatorHome.tsx` (hero, examples, style filter chips, editor cards), `JobBar.tsx`, `Icon.tsx`, `src/browse.ts`, `tests/browse.test.ts`, and history-based back navigation.

---

## Phase 0 — Stabilise `v1` & Tooling

- [ ] **0.1 Commit the `v1` UI checkpoint**
  - Review `git status` / `git diff`, run full `npm test` in your normal terminal, and commit the `v1` changes cleanly.
  - **How to test:** Confirm `git status` is clean and all 7 test suites pass.
- [x] **0.2 Audit & fix high-impact `v1` UI guidelines**
  - Ran `web-design-guidelines` review across all UI components and fixed safe-area insets, `touch-action: manipulation`, skip link, `translate="no"`, `role="status"` placement, `hover:`/`active:` feedback, pending `Accepting…`/`Declining…` labels, `tabular-nums`, `min-w-0 break-words`, explicit field text colors, `name`/`autoComplete="off"`, inline error focus (`offer`/`revisions`), and `beforeunload` warning in `HireFlow`.
  - **How to test:** Tab for "Skip to content", test hover states, press `Space` on Reels, submit invalid offer/revisions in Hire, and check `390×844` mobile layout.
- [ ] **0.3 Install approved `skills.sh` packages *(needs user confirmation)***
  - Candidates documented in `Research.md`: `gemini-api-dev`, `vercel-react-best-practices`, and optionally `webapp-testing`.
  - **How to test:** Run `npx skills list` after approving and installing.
- [x] **0.4 Add `README.md`**
  - Documented local setup, env vars (`.env.example`), scripts, project layout, and Cloud Run/AI Studio notes without secrets or assistant mentions.
  - **How to test:** Verify every command listed in `README.md` works as written.

---

## Phase 1 — Reliability & UX Quick Wins

- [x] **1.1 Add fallback models to `askOnce()`**
  - Let match reasons, brief drafting, and translation try `gemini-helium` → `gemini-4-hydrogen` → `gemini-3.5-flash-lite` once each within one shared 20s time budget before falling back to plain/null.
  - **Files:** `server/gemini.ts`, `tests/analysis.test.ts`.
  - **How to test:** Run `npx tsx --test tests/analysis.test.ts` and confirm fallback ordering passes; in real usage, watch server logs when the main model returns 429/timeout.
- [x] **1.2 Bound brief `drafts` cache & validate `editorId`**
  - Cap `drafts` Map size at 200 (evicting oldest entries via `setBounded()`), drop failed/plain drafts, and verify `editorId` exists and is available before calling Gemini in `POST /api/my/jobs/:id/brief`.
  - **Files:** `server/api.ts`, `tests/hire.test.ts`.
  - **How to test:** Call the brief endpoint with a fake or missing `editorId` (expect `404`), an unavailable editor (expect `409`), and run `npm test`.
- [x] **1.3 Small code & edge-case cleanup**
  - Fixed `feedReels` `useMemo` dependency (`[reels, screen.style]`) in `src/components/CreatorView.tsx` (with memoized `reels`).
  - Guarded `known.length === 0` explicitly in `normalise()` (`server/ranking.ts`).
  - Added production SPA fallback in `server.ts` so non-file GET/HEAD routes serve `dist/index.html` when built.
  - **How to test:** Run `npm run build && npm start`, visit `http://localhost:3000/reels` directly, and confirm the app loads instead of 404.
- [x] **1.4 Bundle Telugu font & reel poster images**
  - Installed `@fontsource/noto-sans-telugu` (loaded only `telugu-400.css` and `telugu-600.css`) and wired it into `--font-sans` and `--font-display`.
  - Generated 4 `405×720` JPEG posters in `public/reels/*.jpg` (247 KB total vs 17.9 MB MP4s) and added `getPosterUrl()` in `src/browse.ts`, used by `EditorCard` (`<img>`), `ReelCard`, `EditorProfile`, and `EditorTabs`.
  - **How to test:** Check DevTools Network tab on Home with cache disabled; confirm `.jpg` posters load instead of MP4 frame seeks and Telugu text renders in the bundled font.
- [x] **1.5 Retry action for failed translations**
  - Added `getBriefForCaller()` in `server/store.ts`, `POST /api/my/requests/:id/translate` in `server/api.ts` (owner or chosen editor only, deduplicates concurrent retries), a `"Try translating again"` button in `EditorRequest.tsx`, and tests in `tests/hire.test.ts`.
  - **How to test:** Simulate a failed translation (or run `tests/hire.test.ts`), tap `"Try translating again"` on an editor's request, and confirm it updates to the translated brief.
- [x] **1.6 URL-synced navigation & `Clear job` undo**
  - Added `src/navigation.ts` to sync creator screens/style filters (`/?screen=...`) and editor tabs (`/?tab=...`) with URL query params and `popstate`, plus an instant **Undo** banner on Home and Reels after clicking **Clear job**.
  - **Files:** `src/navigation.ts`, `src/App.tsx`, `src/components/CreatorView.tsx`, `src/components/CreatorHome.tsx`, `src/components/JobBar.tsx`, `src/components/EditorView.tsx`, `tests/browse.test.ts`.
  - **How to test:** Filter by a style, refresh the browser, and confirm the same style filter stays active; click **Clear job** and tap **Undo** to restore your matched feed immediately.

---

## Phase 2 — Quality Gates & Automated Browser Testing

- [x] **2.1 Add linter alongside `tsc --noEmit`**
  - Added `oxlint` (`.oxlintrc.json`) with TypeScript, React hooks, and `jsx-a11y` rules (`npm run lint` runs `tsc --noEmit && oxlint --deny-warnings`), and fixed ref/hook issues in `CreatorView.tsx`, `HireFlow.tsx`, and `ReelFeed.tsx`.
  - **How to test:** Run `npm run lint` and verify 0 warnings and 0 errors.
- [x] **2.2 Playwright end-to-end smoke tests**
  - Added `@playwright/test`, `playwright.config.ts` (desktop `1280×800` + mobile `390×844`), and `e2e/smoke.spec.ts` covering style filters + reload, mocked job description + follow-up questions, Clear job + Undo, editor profile back navigation, hiring, and editor acceptance.
  - **How to test:** Run `npx playwright install chromium` once (if not installed) and then `npm run test:e2e`.

---

## Phase 3 — Real Auth, Persistent Storage & Abuse Protection

- [x] **3.1 Per-user rate limiting on Gemini routes**
  - Added `server/rateLimit.ts` (per-caller window limiter with bounded buckets and `Retry-After` headers), wired onto all 5 Gemini routes in `server/api.ts`, with unit tests in `tests/rateLimit.test.ts`.
  - **How to test:** Run `npx tsx --test tests/rateLimit.test.ts` (or `npm test`).
- [x] **3.2 Real authentication & role separation**
  - Added `server/auth.ts` (scrypt password hashing + HMAC-SHA256 `HttpOnly` session cookies), `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me` routes, strict header rejection in `server/roles.ts` when `AUTH_SECRET` is set, and tests in `tests/auth.test.ts`.
  - **How to test:** Run `npx tsx --test tests/auth.test.ts`; set `AUTH_SECRET` in `.env` and confirm unauthenticated requests return `401`.
- [x] **3.3 Persistent Firestore `Store`**
  - Added `@google-cloud/firestore` and `server/firestoreStore.ts` implementing the full async `Store` interface with atomic transactions for `addBrief`, `answerBrief`, and `addUser`, auto-seeding sample data on empty DBs, wired in `server.ts` via `USE_FIRESTORE=true`.
  - **How to test:** Set `USE_FIRESTORE=true` (with GCP credentials or Firestore emulator), create a job/brief, restart the server, and verify data persists.

---

## Phase 4 — Editor Onboarding & Real Reel Uploads

- [x] **4.1 Editor profile editing & availability toggle**
  - Added `server/editorProfile.ts` validation, `updateEditor()` in both memory and Firestore stores, `POST /api/my/profile`, an inline **Edit profile** form (including **Available for new work**) in `EditorTabs.tsx`, and unit tests in `tests/editor.test.ts`.
  - **How to test:** Open **Editor → Profile**, click **Edit profile**, toggle availability off, save, and switch to **Creator** to confirm the Hire button is disabled and the editor sorts last.
- [x] **4.2 Real reel upload & async analysis pipeline**
  - Added `server/uploads.ts` (MP4 `ftyp` validation, 25 MB limit, local `/uploads/reels/` storage), `addReel()` and `saveReelAnalysis()` in both memory and Firestore stores, `POST /api/my/reels` (responds `201` immediately and runs Gemini analysis + embeddings in the background), `POST /api/my/reels/:id/analyze` retry endpoint, and an **Add a reel** form in `EditorTabs.tsx`.
  - **How to test:** Open **Editor → My reels**, upload a short vertical `.mp4` reel, confirm it appears immediately as `"Not analysed yet"`, and tap **Refresh** to see its tags once background analysis finishes.

---

## Phase 5 — Production Readiness & Cloud Run Launch

- [x] **5.1 Structured Cloud Run logging, health readiness & graceful shutdown**
  - Added `server/logger.ts` (JSON request logs with Cloud Logging `severity` levels and API-key redaction), expanded `GET /api/health` (`status`, `authMode`, `storage`, `geminiConfigured`), added iframe-safe security headers and `SIGTERM`/`SIGINT` graceful shutdown in `server.ts`, added a Cloud Run checklist in `README.md`, and verified with `tests/logger.test.ts`.
  - Docker skipped intentionally because Google AI Studio Build / Cloud Run Buildpacks deploy directly from `package.json`.
  - **How to test:** Start the app, visit `http://localhost:3000/api/health`, and check the terminal for structured JSON request log lines.

---

## Phase 6 — Post-Launch Marketplace Features (Product Roadmap)

- [x] **6.1 Creator ↔ Editor messaging**
  - Added per-request chat (`GET/POST /api/my/requests/:id/messages`) scoped strictly to the owning creator and chosen editor once a brief is accepted, stored in memory and Firestore (`briefs/{id}/messages`), with `RequestChat.tsx` shown on both `MyRequests` and `EditorRequest`.
  - **How to test:** Accept a request as an editor, send a message from Editor → Requests, then view and reply from Creator → Requests.
- [x] **6.1b Reel authenticity verification (raw clip / timeline proof)**
  - Added `server/verifyReel.ts` (Gemini multimodal comparison between finished reel + private raw clip/timeline recording), `POST /api/my/reels/:id/verify` (rejects identical re-uploads via SHA-256, deletes proof clips immediately after checking), `saveReelVerification()` in both stores, **Verify this reel** UI in `EditorTabs.tsx`, **"Verified work"** badges on `ReelCard.tsx` and `EditorProfile.tsx`, and tests in `tests/verifyReel.test.ts`.
  - **How to test:** Open **Editor → My reels**, expand **Verify this reel with a raw clip**, upload a different MP4 clip (or try uploading the same reel to see the instant duplicate rejection), and confirm verified reels display the **Verified work** badge on the creator feed and editor profile.
- [x] **6.2 Video delivery, preview & revision tracking**
  - Added `Delivery` type, `listDeliveries` / `addDelivery` / `reviewDelivery` in memory and Firestore stores (with atomic version increments and strict revision-limit enforcement), `GET/POST /api/my/requests/:id/deliveries` and `POST /api/my/requests/:id/deliveries/:deliveryId/review`, `RequestDeliveries.tsx` UI on both Creator and Editor request cards, and tests in `tests/delivery.test.ts`.
  - **How to test:** On an accepted request, upload a draft MP4 as the editor, preview it as the creator, request a revision with notes (watch the revision counter update), upload Draft v2, and click **Approve final video**.
- [x] **6.3 Payments without a gateway (Wallet Escrow + Direct UPI) & Saved Pitch Drafts**
  - Added saved pitch drafts (`GET/POST/DELETE /api/my/drafts`) with **Save as draft** in `HireFlow.tsx` and **Saved drafts** resume/discard in `MyRequests.tsx`.
  - Added hybrid gateway-free payments: in-app **Wallet Escrow** (`GET /api/my/wallet`, `POST /api/my/wallet/topup`, `POST /api/my/requests/:id/escrow`, auto-released to editor when final video is approved) + **Direct UPI** (editor UPI ID on profile, one-tap `upi://pay?...` link, UTR reference submission, and editor confirmation), in both memory and Firestore stores, tested in `tests/payments.test.ts`.
  - **How to test:** Save a pitch as draft in **Hire**, resume it from **Requests → Saved drafts**, send it, accept as editor, and test either **Lock in Escrow** (then approve final draft to watch wallet balance transfer) or **Direct UPI** (submit UTR → confirm as editor).
- [x] **6.4 Ratings, reviews & trust signals**
  - Added `Review` / `EditorReviews` types, `listReviewsByEditor` / `findReviewByBrief` / `addReview` in memory and Firestore stores (one review per brief enforced atomically), `GET/POST /api/my/requests/:id/review` (requires an approved delivery), `GET /api/editors/:id/reviews`, `RequestReview.tsx`, verified reviews section on `EditorProfile.tsx`, and tests in `tests/reviews.test.ts`.
  - **How to test:** Approve a final draft video as a creator, submit a 1–5 star rating + review, and open that editor's profile to see their average rating and verified review.
- [ ] **6.5 Notifications**
  - Email, push, and optional WhatsApp/SMS alerts for new requests, accept/decline decisions, messages, and delivery deadlines.
- [x] **6.6 Admin moderation & safety**
  - Added `ContentReport`, `addReport` / `listReports` in memory and Firestore stores, rate-limited `POST /api/reports`, a **"Report stolen work or issue"** form on `EditorProfile.tsx`, and `tests/reports.test.ts`.
- [x] **6.7 Legal, privacy & compliance**
  - Added `LegalFooter.tsx` on Home with accessible **Privacy Policy** (voice/raw-clip deletion and encrypted session disclosures) and **Terms of Service** panels.

---

## Phase 7 — Two-Sided Marketplace: Open Creator Requirements & Editor Pitches

*Why:* Right now discovery is 1-way (creators find editors). Adding an open requirements board lets new editors browse live creator needs and pitch their best edit directly.

- [x] **7.1 Creator: Post an Open Requirement**
  - Added optional **Budget (₹)** and **"Post to the Editor Job Board"** toggle in `SummaryStep.tsx`, plus `isOpen`, `budget`, `status`, `listOpenJobs()`, and `closeJob()` across Memory, File, and Firestore stores (never exposing `creatorId`).
- [x] **7.2 Editor: Browse Open Requirements & Pitch**
  - Added **Jobs** as the 1st tab on `EditorView.tsx` (`EditorJobs.tsx`) with search, pace filter, and an inline pitch form (proposed price, turnaround, pitch note, and attached sample edit from **My edits**), enforcing one pitch per editor per job.
- [x] **7.3 Creator: Review Editor Pitches & Hire in One Click**
  - Added **Editor pitches** section in Creator's `MyRequests.tsx` with inline video preview of the attached edit and **Accept & hire** / **Decline** buttons (hiring converts the pitch straight into an accepted request and closes the open job), verified in `tests/pitches.test.ts`.
