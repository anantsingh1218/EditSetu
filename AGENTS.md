# EditSetu: Project Rules

EditSetu is a web app. It is imported into Google AI Studio Build from GitHub and published to Cloud Run.

## App structure
- One app: React, TypeScript, Vite and Tailwind frontend, with a Node.js Express server in `server.ts`.
- The server listens on `0.0.0.0` and uses `PORT`, or `3000` if `PORT` is not set.
- `package.json` has `dev`, `build`, `start` and `lint` scripts.
- Include a `metadata.json` for AI Studio with microphone permission.

## Gemini
- Use the `@google/genai` package.
- Gemini calls run on the server only, using `GEMINI_API_KEY` from the environment.
- Never print or commit the key.

## Way of working
- Work on one task at a time.
- After each task, run lint and build, fix errors, and tell the user how to test it.
- Add short comments, and explain anything new in simple words.

## Naming and files
- Do not mention any AI coding assistant in code, comments, file names, `README.md` or commit messages.
- Never create `CLAUDE.md` or `CLAUDE.local.md`.
