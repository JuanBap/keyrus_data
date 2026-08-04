# Notes - Keyrus Technical Challenge - The Data Onboarding Assistant

## By: Juan Pablo Cañón Contreras

> This notes will somehow represent my thought process during the solution of the challenge.
> Before I sit down to write the first line of code, I always begin with a written
> design, brainstorm and plan. For this challenge, that usual first ritual became
> these [handmade digital notes](docs/handwritten-notes.pdf).
> If you do read this completely, I hope you do get as much fun as I had solving this.


1. I start by writing down a plan, since its my way to properly tell the AI whats going on my head and to have a mix between my criteria and knowledge, since I'm the one with proper understanding of the situation.

2. Now I've just done a exploration of the dataset using tools and knowledge I have from data science and analysis [Check the notebook here - cool things were found !](notebooks/01_exploration.ipynb) you really meant when you said its messy, I can confirm you did a great job making it look as real world data, it never comes clean.

3.Claude Code as my pair for the whole build (you'll see it as co-author in the commits), and `claude-sonnet-5` through the API inside the app itself. But the workflow matters more than the tool: I wrote the plan FIRST (PLAN.md, commit 1, before any code), explored the data myself in a notebook, and turned what I found into a `ground_truth.json` that the app's tests must satisfy. So the AI never decided what the product should find but my exploration, and the tests enforce it. Prompts are versioned code in `src/lib/ai/prompts.ts`, not chat improvisation. Even though multiple .csv would be used, this process should work to be applied in them.

4. Things that worked well: Two things. The ground-truth loop: notebook finds 17 issues by hand → tests assert the engine finds every one of them independently → any gap is a failing test, not an opinion. And writing the skill BEFORE the dashboard: `skill/grounded-dashboard-builder` encodes the rules (the model picks cards, the renderer recomputes every number), and then the dashboard was built under those rules. The live result: I audited every figure in the first real AI briefing against the computed payload. Not because the model behaved: because the design gave it no field where a made-up number could live.

5.  AI got it wrong, and how I noticed. All of them are in the skill's "hard-won corrections" section, but my favorites: (a) the notebook's prose said "56 orders ship before they're placed" while the executed cell printed 60 — the text had been written from an earlier, weaker date parser; caught by grepping the executed notebook for every number quoted in prose. (b) The first parsing rule turned ONE ragged row with an extra field into a phantom `column_4` for the whole table a smoke test caught it before commit. (c) The category detector called free-text support notes a "category" because synthetic notes repeat a lot cardinality ratio alone lies. (d) European numbers: `12.500,00` was being read as twelve and a half; the foreign-file test suite caught it, which is exactly why that suite exists.

6. What I cut, and why. MCP server (infrastructure this product doesn't need, the skill requirement is better served by an actual skill), data cleaning of any kind (an assessment tool that silently rewrites client data is a trust violation — findings recommend, they never mutate), backend/deploy/auth (the brief rules them out), and full locale detection (a lone `12.500` stays US, the honest fix is a kickoff question about the export locale, not a guess). Choosing what to leave out was half the design.

7. Time spent. Around 9-10 focused hours across one evening and the following morning, roughly matching the phases in PLAN.md.

8. With two more days I would add: click-through from every finding to the exact offending rows (the evidence is already computed, it just needs a drill-down UI), an exportable PDF of the kickoff brief for the actual meeting, a human-confirmed mapping flow for the semantic duplicates (`US` = `U.S.` = `United States`  the app counts them, a consultant should approve the merge), name-aware masking beyond emails/phones before anything reaches the API, and a locale toggle that re-reads the ambiguous dd/mm dates the other way to show how much the analysis shifts.

9. What did I learn this challenge: AI can sometimes be the showman, but in this scenario what truly helped me was understanding the data itself and the requirements. Once you truly understand the problem and what you must achieve, you can cut right through and get great results.

*(No API keys were ever committed — `.gitignore` from commit 1, keys live in sessionStorage or an ignored `.env.local`.)*
