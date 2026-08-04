# Data Onboarding Assistant — Keyrus Technical Challenge

Drop a client CSV, get an honest first read: what's in it, what looks wrong, and what
to ask the client at kickoff — written for someone who shouldn't need to know what a
null is.

![App screenshot](docs/screenshot.png)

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

## Quick start

```bash
git clone <this-repo>
cd <repo>
npm install
npm run dev        # → http://localhost:5173
```

Drop `data/lakeside_orders_sample.csv` (or any CSV) onto the page.

## Model credentials

Two ways, pick one — **nothing is ever committed**:

- **In the app (primary):** paste your Anthropic API key into the AI-briefing panel.
  It lives in `sessionStorage` (dies with the tab) and is sent only to
  `api.anthropic.com`.
- **For local dev:** `cp .env.example .env.local` and set `VITE_ANTHROPIC_API_KEY`
  (`.env.local` is gitignored).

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

## Project tour

```
PLAN.md                     decisions & rejected alternatives, written before any code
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
