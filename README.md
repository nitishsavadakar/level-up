# Level Up

A personal app for my learning path and AI projects, used on both my laptop and my phone with the same data.
It is a Progressive Web App (a website that can be installed on the phone's home screen and works offline).

**Modules:** Learn (built) · Plans · Job Applications · Gym & Nutrition (planned)

## Tech stack, and why
| Part | Choice | Why |
|---|---|---|
| Frontend | React + TypeScript + Vite | Most common UI library; types catch mistakes early; Vite starts and builds in seconds |
| Install + offline | vite-plugin-pwa (Workbox) | Generates the manifest and a service worker that caches the app and content |
| Login + database | Supabase (Postgres) | Built-in auth; row-level security so each row is readable only by its owner |
| Hosting | Vercel | Deploys automatically on every push to `main` |
| Content | Markdown files in `content/` | Adding a topic means adding a file; no database editing |

## How it works
```
Browser / installed app
 ├─ App code + Markdown content   bundled at build time, cached by the service worker → readable offline
 └─ Progress + notes              saved on the device first (localStorage + an "outbox")
                                  → sent to Supabase when online → pulled on the other device
Supabase
 ├─ auth.users                    my one account (no sign-up form in the app)
 ├─ progress (user_id, item_id, done)
 └─ notes    (user_id, item_id, body)   row-level security: user_id must equal the logged-in user
```

## Run it on the laptop
```bash
npm install
cp .env.example .env.local   # then paste the Supabase URL and publishable key
npm run dev                  # opens on http://localhost:5173
```
`npm run build` makes the production version in `dist/`; `npm run preview` serves it locally.

## Add learning content
- **New topic:** add `content/tracks/A/<id>.md` with the frontmatter fields `id, track, order, title, minutes,
  resources, check, answer`, then the sections *What it is*, *Why it matters*, *Hands-on*.
- **New track:** add it to `content/tracks.yaml` and create the folder `content/tracks/<id>/`.
- **Private content** (anything personal, e.g. QuoteDesk and interview answers) is not kept in this repo: it lives in the
  login-only Supabase table `content_items` and is merged in by `src/lib/library.tsx`. Edits made in the app (✏️ Edit) are saved there too.
- **New project:** add `content/projects/<id>.md`. Each `## Step title {#step-id}` heading is one step;
  keep the `{#step-id}` fixed so progress stays attached when you rename a step.

## File guide
| File | What it does |
|---|---|
| `src/main.tsx` | Starts React and loads the styles |
| `src/App.tsx` | Login gate, navigation and the page for each address (routing) |
| `src/lib/supabase.ts` | One shared Supabase connection, configured from environment variables |
| `src/lib/auth.tsx` | Tracks who is logged in and shares it with all pages |
| `src/lib/data.tsx` | Progress and notes: local copy, outbox, upload to and download from Supabase |
| `src/lib/content.ts` | Reads the Markdown files and builds tracks, topics and projects |
| `src/lib/next.ts` | Finds the current topic and the next project step for the dashboard |
| `src/pages/Home.tsx` | Dashboard: today, current topic, next step, job pipeline |
| `src/pages/Learn.tsx` | Tracks and projects with progress bars |
| `src/pages/TopicPage.tsx` | One topic: explanation, resources, hands-on, self-check, notes, Done |
| `src/pages/ProjectPage.tsx` | One project as an expandable step checklist |
| `src/pages/Login.tsx` | Email and password login |
| `src/pages/ComingSoon.tsx` | Placeholder for the modules not built yet |
| `src/components/*` | Navigation, progress bar, Markdown renderer with copy buttons, notes box, sync label |
| `src/index.css` | All styles; mobile first, sidebar layout from 900 px wide |
| `supabase/schema.sql` | The two tables and their row-level security rules |
| `vite.config.ts` | Build settings and the PWA manifest and offline cache |
| `vercel.json` | Sends every address to `index.html`, so links like `/learn` work after a refresh |

## Security
- No secret keys in this repo. `.env.local` is git-ignored; on Vercel the values are set as environment variables.
- The Supabase *publishable* key is designed to be visible in the browser. What protects the data is
  row-level security in `supabase/schema.sql`, plus sign-ups being turned off.
