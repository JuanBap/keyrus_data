# Data Onboarding Assistant — Build Plan

> Written before the first line of application code. This document has the purpose of capturing the 
> problem framing, the architecture decisions, and the validation strategy. 
> It is meant to be read alongside the commit history, which follows the phases below.

## The problem (my approach)

A consultant receives a client CSV export ahead of a kickoff meeting: no data dictionary, no column descriptions, nobody available to answer questions. The app must produce an **honest first read** of the file (what's in it, what looks wrong, and what to ask the client) understandable by a non-technical stakeholder (i think of : Lakeside's IT manager which should not need to know what a null is (why would he know tho lol)).

## Product definition (what I'd like to focus on)

This is an **assessment tool, not a data cleaner**. Guiding constraints:

1. Works on any reasonable CSV, not just the sample (since you @Keyrus will try another file).
2. Every measurable fact is computed **in code**, deterministically, in the browser.
3. The LLM is used where it genuinely adds value: **interpretation** — naming cryptic columns, turning computed stats into plain-English findings, and proposing kickoff questions. One deep use instead of three shallow ones.
4. The output reads like a consultant's brief: quality score, findings, questions never as a horribleee table dump.

## Architecture decisions (formatted using AI since this is a pain to do by hand)

*I had a brief conversation with different LLMS in order to discuss some ideas i had, and then finally build this table and plan*

| Decision | Choice | Rejected alternative — and why |
|---|---|---|
| Runtime | 100% in-browser React + TypeScript (Vite) | Python backend for data processing — the brief explicitly rules out backend services; a notebook is still used for *my own* exploration and committed as process evidence |
| CSV parsing | PapaParse (delimiter sniffing, streaming, quoted fields) | Hand-rolled parser — solved problem, edge cases are where demos die |
| Data analysis | Own profiling engine in TS (types, nulls, uniqueness, outliers, cross-field checks) | Sending data to the LLM for analysis — numbers must be reproducible and auditable |
| Role of the LLM | Interprets a computed profile + small masked sample; returns structured JSON | LLM "cleans/fixes" the data — silent mutation of client data is a trust violation in consulting, and a hallucination risk with no audit trail |
| Dashboard | LLM picks from a **fixed catalog** of card types via a JSON-schema-validated spec; code renders with Recharts | LLM-generated chart code — unbounded, unreviewable, fragile |
| AI extension | Claude Code skill, distilled from real corrections made during this build | MCP server — infrastructure this product doesn't need; cutting it is scope discipline |
| Credentials | User pastes their API key in the UI (sessionStorage only); app fully functional without a key except AI sections | `.env` file — risk of committing secrets; reviewers must supply their own key anyway |

## Data flow

```
upload → parse (PapaParse) → deterministic profiling engine → quality score + findings
      → [optional, requires API key] one consolidated LLM call:
           column glossary + plain-English findings + kickoff questions + dashboard spec
      → dashboard rendered from spec (fallback: heuristic-picked charts, no LLM)
```

## The LLM contract

- **Input:** filename, headers, the per-column computed profile (JSON), and ~15 sample rows with email/phone-like values masked. Never the full file.
- **Output:** structured output (JSON schema enforced by the API) — no free-text parsing.
- **Grounding rule:** every claim must cite a computed statistic from the profile. If the model is uncertain, it must phrase a kickoff question, never an assertion. Invented numbers are treated as bugs.

## Build phases

| Phase | Deliverable |
|---|---|
| 0 | This plan + `.gitignore` |
| 1 | Exploration notebook → catalogue of known issues in the sample (ground truth) |
| 2 | App scaffold + robust CSV upload/parsing |
| 3 | Profiling engine + cross-field consistency checks, validated against the notebook |
| 4 | Quality score (completeness, validity, consistency, uniqueness) + findings UI |
| 5 | LLM layer: key management, consolidated interpretation call, grounding + masking |
| 6 | Dashboard: card catalog, spec renderer, heuristic fallback |
| 7 | Validation with unrelated CSVs + hostile edge cases; fixes |
| 8 | Skill distilled from build corrections; README + NOTES |

## Out of scope (deliberate)

- Data cleaning or mutation of any kind — findings recommend, they never rewrite.
- Backend, database, auth, deployment.
- MCP server.
- Exhaustive statistics — the score is a communication device, not a research tool.

## Validation strategy

- **Ground truth:** the app must independently detect the issues catalogued in the exploration notebook. Anything the notebook found and the app misses is a bug.
- **Foreign files:** at least two unrelated datasets plus one hostile file (semicolons, BOM, missing headers, empty columns) before calling it done.
- **No-key mode:** the entire deterministic path must work without credentials.
- **LLM QA:** every AI output is checked against the grounding rule; corrections are logged and feed the skill.

## Risks & cut plan

- **Time** — the dynamic dashboard degrades gracefully to heuristic-only chart selection. Robust parsing, the no-key mode, and documentation are never cut: small and finished beats ambitious and half-working.
- **LLM latency/cost** — one consolidated call with a small payload instead of multiple round trips.
