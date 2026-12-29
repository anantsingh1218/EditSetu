# EditSetu

**Find, pitch, review, and pay video editors in India — starting from real reels, in your own language.**

EditSetu is a reel-first marketplace for Indian creators and video editors. Creators discover editors by scrolling vertical reels of their real work, describe a job by voice or text (in Hindi, Telugu, English, or a mix), chat and send AI-drafted structured briefs translated into the receiver's language, review draft cuts with frame-accurate timestamps, and unlock final downloads only after payment is settled.

---

## Core Features

### 1. Reel-First Discovery & Multimodal AI Matching
- Browse a vertical feed of real editor reels with style chips and filters for language, editing software, budget, and availability.
- Gemini analyses uploaded reels for niche, editing styles, pacing, caption style, and mood, and generates multimodal embeddings (`gemini-embedding-2`) for semantic ranking.
- Describe a job by voice or text in Hindi, Telugu, English, or Hinglish/Tenglish to get ranked editor matches with plain-English match reasons.

### 2. Chat-First AI Pitching & Open Job Board
- Start a direct Creator ↔ Editor chat from any reel or profile.
- Use the **`+` menu** inside chat to attach reference files or open the **AI Pitch Builder**, which turns a quick voice or text prompt into a structured 9-section editing brief (goal, platform & length, opening hook, pace & cuts, captions, music & mood, must-have, must-avoid, deadline) with offer price, revision cap, and payment method — delivered as an interactive pitch card in the thread.
- Creators can also post open requirements to the **Editor Job Board**, where editors submit tailored pitches with sample reels and proposed turnaround times.

### 3. Receiver-Side Translation
- Structured briefs and direct chat messages can be translated on demand into the receiver's preferred language (including Hindi, Telugu, Tamil, Marathi, Kannada, Malayalam, Bengali, Gujarati, Punjabi, and English) using Gemini.
- The sender's original message is preserved while each side reads in the language they are most comfortable with.

### 4. Video-Length Pricing, Add-ons & Monthly Bundles
- Editor profiles display transparent **Rate Cards** tiered by video length:
  - **Short-form** (up to 60s — Reels / Shorts)
  - **Medium video** (1–5 min — YouTube / Promos)
  - **Long-form** (5–15 min+ — Full YouTube / Podcasts)
- Editors can also list optional **Add-ons** (e.g., express 12h delivery, bilingual captions, custom thumbnails, project files) and **Monthly Retainer Bundles**.

### 5. Active Order Lifecycle (Wallet Escrow / UPI & Payment-Gated Download)
- Accepted pitches move into a visual 4-step **Order Tracker**: `Funded` → `Editing` → `Review` → `Paid & Unlocked`.
- Supports **Wallet Escrow** (top up balance, hold funds in escrow, release automatically on final approval, or refund automatically on creator cancellation) as well as **Direct UPI** (editor UPI ID + UTR reference submission and confirmation).
- Includes deadline extension requests (editor proposes a new date, creator approves or declines) and verified post-order ratings & reviews.
- **Payment-Gated Download:** Creators can stream and review draft deliveries in-browser, while the final clean MP4 download unlocks only after payment reaches `paid`.

### 6. Frame.io-Style Timestamped Video Review
- Editors upload versioned MP4 drafts (`v1`, `v2`, …) with server-enforced revision limits matching the agreed brief.
- Creators pause playback at any frame to pin **timestamped review notes** (`mm:ss`), click any note to jump directly to that timecode, mark comments resolved, request revisions, or approve the final cut.

### 7. Raw-Clip & Timeline Authenticity Verification
- To prevent stolen portfolios, editors can privately upload a **raw unedited source clip** or an **editing timeline screen recording** for any reel.
- Gemini compares the finished reel against the private proof clip to verify authenticity and award a **Verified** badge, then immediately deletes both temporary uploads from Gemini Files.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 4, Framer Motion, Lucide Icons
- **Server:** Node.js (`>= 20.19`) + Express 5 (`server.ts`)
- **AI:** `@google/genai` (server-side only, using `GEMINI_API_KEY` — primary model configurable via `GEMINI_MAIN_MODEL`, automatic fallback chain, plus `gemini-embedding-2`)
- **Storage:** Local JSON file store (`data/local-db.json`) by default, or **Google Cloud Firestore** (`USE_FIRESTORE=true`) for Cloud Run persistence
- **Hosting:** Google Cloud Run (Buildpacks — no `Dockerfile` required) & Google AI Studio Build

---

## Quick Start

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   Add your `GEMINI_API_KEY` inside `.env`. Never commit `.env` or print your API key.
3. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts Express + Vite middleware dev server on `http://localhost:3000` |
| `npm run lint` | Runs TypeScript type-checking (`tsc --noEmit`) and `oxlint --deny-warnings` |
| `npm test` | Runs offline unit & API tests (`tests/*.test.ts` — never calls external APIs) |
| `npm run test:e2e` | Runs Playwright desktop + mobile smoke tests (`e2e/smoke.spec.ts`) |
| `npm run build` | Builds the production frontend bundle into `dist/` |
| `npm start` | Starts the production Express server (`NODE_ENV=production tsx server.ts`) serving `dist/` and `/api` |
| `npm run analyze` | Analyses sample reels in `public/reels/` and saves results + embeddings to `data/` |

---

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes (for live AI) | Server-side Gemini API key for job understanding, matching, brief drafting, translation, reel analysis, and raw-clip verification. |
| `GEMINI_MAIN_MODEL` | No | Primary Gemini model name (defaults to `gemini-helium`, with automatic fallbacks). |
| `PORT` | No | HTTP listen port (defaults to `3000`; server always binds `0.0.0.0`). |
| `AUTH_SECRET` | Recommended in prod | Long random string enabling encrypted `HttpOnly` session cookies (`/api/auth/*`) and disabling demo role-switching headers. |
| `USE_FIRESTORE` | Recommended in prod | Set to `true` to persist users, editors, reels, chats, jobs, briefs, deliveries, and wallets in Google Cloud Firestore. |
| `FIRESTORE_PROJECT_ID` | No | GCP project ID for Firestore (auto-detected on Cloud Run via Application Default Credentials). |

---

## Cloud Run Deployment (Buildpacks)

EditSetu deploys directly from source to Google Cloud Run using Buildpacks — no `Dockerfile` is needed. `server.ts` binds `0.0.0.0` on `process.env.PORT || 3000`, `npm run build` compiles `dist/`, and `npm start` serves both `/api` and the static frontend.

1. **Authenticate & select your GCP project:**
   ```bash
   gcloud auth login
   gcloud config set project YOUR_PROJECT_ID
   ```
2. **Deploy from source:**
   ```bash
   gcloud run deploy editsetu \
     --source . \
     --region asia-south1 \
     --allow-unauthenticated \
     --set-env-vars "GEMINI_API_KEY=YOUR_KEY,USE_FIRESTORE=true"
   ```
   *(For production auth without the demo role switcher, also pass `AUTH_SECRET=<long-random-string>`. Leave `AUTH_SECRET` unset if you want judges to switch between Creator and Editor demo roles in one click.)*
3. **Verify health:**
   ```bash
   curl https://YOUR_SERVICE_URL/api/health
   ```
   Expected response:
   ```json
   { "status": "ok", "authMode": "demo", "storage": "firestore", "geminiConfigured": true }
   ```

---

## App Navigation & Judge Testing Guide

### Pre-Seeded Demo Accounts (When Auth Mode Is Enabled)
If `AUTH_SECRET` is set on the server, sign in with any of these pre-seeded public demo accounts (no signup needed):

| Role | Name | Email | Password |
| --- | --- | --- | --- |
| **Creator** | Arjun Mehta | `arjun@editsetu.demo` | `EditSetu2026!` |
| **Creator** | Priya Sharma | `priya@editsetu.demo` | `EditSetu2026!` |
| **Editor** | Sravani Reddy *(Hyderabad · Telugu/Hindi/English)* | `sravani@editsetu.demo` | `EditSetu2026!` |
| **Editor** | Kabir Rathore *(Jaipur · Hindi/English)* | `kabir@editsetu.demo` | `EditSetu2026!` |

*(If `AUTH_SECRET` is not set, EditSetu runs in **Demo Mode**: use the top-right **Creator | Editor** toggle and the **Acting as** editor picker to switch roles in one click without logging in.)*

### How to Navigate the App

**Creator screens (top nav):**
- **Explore:** Browse vertical edits on hover, click any **Category card** (*Food & Cafes, Travel & Vlogs, Fitness & Gym, Tech & SaaS, Cinematic*), filter by style, language, software, or **Budget slider** inside **Filters**, tap **♥** to shortlist editors (**Saved**), switch to full-screen **Swipe view**, open an editor's profile (with **Pricing by video length**, **Quick add-ons**, **Monthly bundles**, and **Share** link), or click **Message** to start chatting.
- **Messages:** Search conversations, chat in real time, tap **`+`** to attach reference files (downloadable by both sides) or open **Create AI Pitch** (speak or type in Hindi/Telugu/English → Gemini structures a 9-section English brief you can edit before sending), and pick any language in **Translate to** for receiver-side translation.
- **Postings:**
  - **Job postings** tab: click **`+ Post a job`** to publish an open requirement to the Editor Jobs board, or close existing postings.
  - **Requests** tab: review incoming editor applications (with sample edits), click **Accept & hire** or **Decline**, and open active orders (**Order Tracker**, **Brief & Pay**, **Deliveries** with timestamped video review, and **Messages**).
- **Bell icon & Profile circle (`AN`):** Bell shows request and wallet payment notifications with direct deep-link redirection. Clicking your initials opens **Account**, **Wallet**, and **Appearance** (Light / Dark / System mode).

**Editor screens (top nav):**
- **Jobs:** Browse and filter live creator job postings by platform, language, or minimum budget slider, and submit pitches with an attached sample edit.
- **Edits:** Click **`+ Add edit`** to upload vertical MP4 portfolio pieces (background Gemini analysis + embeddings) and verify authenticity using a private raw clip or timeline recording.
- **Requests:** View incoming work requests, accept/decline, request deadline extensions, upload versioned MP4 drafts (`v1`, `v2`, …), and resolve creator timestamped review notes.
- **Messages:** Live direct chats with creators, downloadable attachments, on-demand message & pitch translation into your preferred language, and 1-click **Accept pitch**.
- **Profile circle (`AN`):** Manage **Editor profile** (bio, 3-tier video-length pricing, add-ons, monthly bundles, `Intl` language picker, software chips, UPI ID, shareable link), **Account**, **Wallet**, and **Appearance**.

### 5-Step Judge Walkthrough (< 2 Minutes)

1. **Discover & Shortlist (Creator → Explore):**
   - Click a category card or **Filters** (test the **Budget slider** and full **Language** list), tap **♥** on an editor, and click **Sravani Reddy** to inspect her **Pricing by video length**, **Quick add-ons**, **Monthly bundles**, and **Share** link.
2. **Chat-First AI Pitch & Receiver Translation (Creator → Editor):**
   - Click **Message** on **Sravani Reddy**, tap **`+` → Create AI Pitch**, speak or type a raw idea in Hindi, Telugu, English, or Hinglish (e.g., *"45 second street food reel, fast cuts, bold yellow captions"*), review/edit the generated 9-section English brief, set an offer (e.g. ₹1,500, 3 revisions), and send it into the chat.
   - Sign in as **Sravani Reddy** (`sravani@editsetu.demo`), open **Messages**, choose **Telugu** or **Hindi** in **Translate to**, click **Translate** on the pitch card, and click **Accept pitch**.
3. **Fund Order, Timestamped Review & Payment-Gated Download:**
   - As **Creator**, open the accepted order under **Postings → Requests**, fund it from **Wallet** (starter ₹10,000 demo credits) or **Direct UPI**, and watch the 4-step **Order Tracker** move to `Funded`.
   - As **Editor**, open **Requests → Deliveries** and upload a short MP4 draft (`v1`).
   - As **Creator**, play the draft, click the note box at any second (auto-pauses the video), and click **`Pin @ 0:03`** to drop a Frame.io-style timestamped marker. Confirm final download stays locked until approved **and** paid; click **Approve final video** to pay the editor and unlock **Download final video** + **Verified review**.
4. **Open Job Board (Creator → Editor):**
   - As **Creator**, open **Postings** and click **`+ Post a job`**. Switch to **Editor → Jobs** to see it live and pitch on it.
5. **Raw-Clip Authenticity Verification (Editor):**
   - As **Editor**, open **Edits**, expand **Verify this edit with a raw clip**, and upload a short MP4 proof clip to see Gemini verify originality and award the **Verified work** badge.

---

## Project Layout

- `server.ts` — Express 5 entry point (`0.0.0.0`, `PORT || 3000`, Vite middleware in dev, `dist/` in prod, graceful `SIGTERM` shutdown)
- `server/` — REST API (`api.ts`), Gemini helpers (`gemini.ts`, `describeJob.ts`, `matchJob.ts`, `brief.ts`, `translate.ts`, `verifyReel.ts`, `embeddings.ts`), storage (`store.ts`, `fileStore.ts`, `firestoreStore.ts`), auth & rate limiting
- `src/` — React UI (`components/`, `components/hire/`, `components/job/`), audio WAV recorder (`wav.ts`, `useRecorder.ts`), URL navigation, and shared types (`types.ts`)
- `public/reels/` — Sample vertical reels (`.mp4`) and poster thumbnails (`.jpg`)
- `data/` — Pre-computed sample reel analysis (`reel-analysis.json`) and embeddings (`reel-embeddings.json`); local runtime DB (`local-db.json`) and `uploads/` are gitignored
- `tests/` & `e2e/` — Offline unit/API tests and Playwright smoke tests
- `metadata.json` — Google AI Studio metadata (`microphone` permission)
