# Data Onboarding Assistant — Keyrus Technical Challenge

Drop a client CSV, get an honest first read: what's in it, what looks wrong, and what
to ask the client at kickoff — written for someone who shouldn't need to know what a
null is.

![App screenshot](docs/shot-hero.png)

## What it does

1. **Takes any reasonable CSV** — comma/semicolon/tab/pipe sniffing, header detection
   (generates names when row 1 is data), BOM stripping, quoted newlines, ragged rows,
   US and European number/date formats, 50k-row cap with a warning.
2. **Analyzes it in code, in the browser** — a deterministic profiling engine computes
   types, missing values (including disguised ones like `"n/a"`), duplicates
   (identical vs *conflicting* copies), mixed date/number formats, outliers, spelling
   variants, and **generic cross-field checks** that discover relationships without
   knowing any column names: date pairs that violate their dominant order
   (ship-before-order), amounts that stop matching `A × B`, percent columns that are
   recorded but never applied.
3. **Uses Claude where it genuinely adds something** — one consolidated structured
   call turns the computed profile into a kickoff briefing: a column glossary with
   honest confidence, an executive summary, and 5–8 questions for the client. A second
   call picks the dashboard from a fixed card catalog. The model never computes and
   never sees the file — only the profile plus 15 masked sample rows — and a runtime
   guard drops anything referencing columns that don't exist.
4. **Presents an assessment, not a table dump** — a transparent quality score across
   four dimensions (the formula is printed in the UI, and *accuracy* is explicitly not
   scored — it becomes kickoff questions instead), plain-language findings that cite
   their evidence, and a dashboard where every chart discloses its quiet decisions
   ("11 spellings normalized to 5 values", "excludes 28 empty values").

Everything deterministic works **without any API key** — the AI sections simply stay
locked until you bring one.

## Requirements

Works the same on **macOS, Linux and Windows** — it's a plain Vite + React app with
no OS-specific dependencies. You need:

| What | Version | How to get it |
|---|---|---|
| **Node.js** | 20.19+ or 22+ (LTS recommended) | macOS: `brew install node` · Windows: [nodejs.org](https://nodejs.org) installer or `winget install OpenJS.NodeJS.LTS` · Linux: [nvm](https://github.com/nvm-sh/nvm) or your package manager |
| **npm** | ships with Node | verify with `node -v && npm -v` |
| A modern browser | Chrome / Edge / Firefox / Safari | — |
| **Anthropic API key** | only for the AI sections | [platform.claude.com](https://platform.claude.com) → API keys. Everything deterministic works without one. |

Optional extras: Python 3.10+ only if you want to re-run the exploration notebook;
Google Chrome only for the screenshot script.

## Quick start

```bash
git clone https://github.com/JuanBap/keyrus_data.git
cd keyrus_data
npm install
npm run dev        # → http://localhost:5173
```

Then drop `data/lakeside_orders_sample.csv` (or any CSV you like) onto the page.

> ⚠️ **Don't forget the API key** if you want the AI briefing and the Claude-picked
> dashboard. Before `npm run dev`:
>
> ```bash
> cp .env.example .env.local        # Windows (cmd): copy .env.example .env.local
> ```
>
> …then open `.env.local` and set `VITE_ANTHROPIC_API_KEY=sk-ant-…`. If the dev
> server was already running, restart it so Vite picks up the file.
>
> **No terminal needed alternative:** skip the file entirely and paste the key
> directly into the app's AI-briefing panel (kept in `sessionStorage`, dies with
> the tab). Either way, keys are sent only to `api.anthropic.com` and **never
> committed** — `.env.local` is gitignored.

Model: `claude-sonnet-5`. A full analysis is two calls, ~13k tokens in / ~4k out —
a few cents with your own key.

## Tests

```bash
npm test                        # 59 tests
npx tsx scripts/ai_smoke.mts    # live AI briefing in the terminal (needs a key)
```

The interesting part: [`tests/profiler.groundtruth.test.ts`](tests/profiler.groundtruth.test.ts)
asserts the app independently detects **every issue catalogued by hand** in the
exploration notebook ([`notebooks/01_exploration.ipynb`](notebooks/01_exploration.ipynb)
→ `ground_truth.json`), and [`tests/foreign.test.ts`](tests/foreign.test.ts) replays
the reviewer-with-a-different-file scenario: a clean HR dataset that must score clean,
a European marketing file, and seven hostile CSVs.

## A tour in screenshots

**The dashboard** — cards picked by Claude, every number recomputed locally, every
quiet decision disclosed on the card:

![Dashboard](docs/shot-dashboard.png)

**The AI briefing** — written to the client about their own data; kickoff questions
tucked behind a "For the Keyrus team" fold:

![AI briefing](docs/shot-briefing.png)

**"How it works"** — the architecture as a doodle, plus scope & honest limitations,
one click away for any curious reader:

![How it works](docs/shot-how-it-works.png)

The [full-page capture](docs/screenshot.png) shows the whole assessment in one image.

## Project tour

Before I sit down to write the first line of code, I always grab a pen and turn the
problem into a written design, a brainstorm, and a plan. It is how I get what is in
my head into something I can question before asking the computer to do anything.
For this challenge, that first step became these
[`handwritten notes`](docs/handwritten-notes.pdf).

```
PLAN.md                     decisions & rejected alternatives, written before any code
docs/handwritten-notes.pdf  the doodle I made before writing the first line of code
notebooks/                  exploration notebook + the ground-truth issue catalogue
src/lib/csv.ts              parsing: delimiter sniffing, header heuristics
src/lib/profiler/           the deterministic engine (columns + generic cross-checks)
src/lib/findings.ts         facts → plain-language findings + transparent score
src/lib/dashboard/          card spec, guard, and renderer-side aggregation
src/lib/ai/                 prompts (the grounding contract), masking, two API calls
skill/                      the reusable Claude Skill distilled from this build
```

The skill deserves a look: [`skill/grounded-dashboard-builder/SKILL.md`](skill/grounded-dashboard-builder/SKILL.md)
was committed **before** the dashboard phase and governed it; its "hard-won
corrections" section is the honest changelog of what the AI and I got wrong along the
way.

## Known limitations

- A lone `12.500` is read as 12.5 (US), not 12500 (EU) — locale-ambiguous values keep
  the default locale unless a comma decimal or second dot group proves otherwise.
- Ambiguous `dd/mm` vs `mm/dd` dates are read day-first and **flagged** (the app tells
  you how many); the real answer is a kickoff question.
- Semantic category merging (`US` = `U.S.` = `United States`) is detected and counted,
  but the canonical mapping is deliberately left to the client conversation.
- Analysis caps at the first 50,000 rows (disclosed in the UI).
- Accuracy — whether values reflect reality — is not scored; it can't be, from the
  file alone.
