---
name: grounded-dashboard-builder
description: Rules for building LLM-assisted data dashboards, briefings and chart specs where every number is computed in code and the model only selects and narrates. Use when generating dashboard specs, data narratives, column glossaries or kickoff questions from a computed dataset profile — or when reviewing such output for hallucinations.
---

# Grounded Dashboard Builder

Distilled from building a data-onboarding assistant: every rule here exists because
its absence produced a real mistake during that build (see "Hard-won corrections").

## The core law: division of labor

**Code computes. The model selects and narrates. Nothing else.**

- Every number shown to a user is produced by deterministic code over the actual data.
- The model receives a computed profile (stats, findings, small masked sample) — never the dataset.
- The model returns a **spec** (which cards, which columns, which aggregation, what title,
  what one-line insight) — never chart code, never data arrays, never computed values.
- The renderer takes the spec and recomputes everything it displays from the real data.
  If the model claims "top category: X", the renderer's own group-by decides what's shown.

This makes hallucination structurally impossible in charts: the model has no channel
through which to output a number.

## Structured output contract

1. Always use schema-enforced output (`output_config.format` json_schema on the API;
   `additionalProperties: false` everywhere, every property in `required`).
2. Every column reference in the response must be validated against the real header list.
   Unknown columns are dropped AND surfaced to the user ("2 entries referencing
   non-existent columns were discarded") — silent repair hides model failure.
3. Hypotheses are questions, never statements. A cryptic column gets confidence "low"
   and a kickoff question, not a confident guess.
4. If the response fails schema or JSON parsing: retry once, then degrade to the
   deterministic fallback. Never show malformed output.

## Grounding rules for narrative text

1. **Never invent a number.** Every figure in generated text must appear verbatim in
   the input payload. A sentence that wants an absent number gets rewritten without one.
2. Every claim cites its evidence ("60 of 1,118 comparable rows") — the citation is
   part of the product, not decoration.
3. Audience is non-technical. Banned vocabulary: null, NaN, cardinality, IQR, outlier,
   parse, schema, string, dtype. Say: "empty values", "different values", "far outside
   the usual range", "couldn't be read".
4. Calm and factual — no alarmism, no praise padding.

## Chart selection rules

First: is it even a chart? A single value → stat tile. A handful of headline numbers →
KPI row. More than ~7 meaningful classes → table (or fold the tail).

| The reader must… | Use | Never |
|---|---|---|
| Compare magnitudes across categories | horizontal bar (long labels) / column | pie with >5 slices |
| See a trend over time | line (needs a parseable date column ≥60% of rows) | line over unparsed date strings |
| See part-to-whole | stacked bar or pie ≤5 slices + "Other" | donut of 12 slices |
| Read one headline number | stat tile with context line | a one-bar bar chart |
| See distribution / concentration | histogram-style column | 3D anything |

- **Series/slice ladder:** 1–3 comfortable; fold the tail into "Other" from 6 on;
  never generate extra hues past the palette.
- **One axis.** Never dual-axis. Two measures → two cards.
- **Mixed-format columns must not be charted raw.** A column mixing "5%" and 0.05, or
  six date formats, gets charted only after deterministic normalization — and the card
  says so ("dates normalized from 6 formats").
- **Missing values are excluded and disclosed** in the card ("excludes 161 empty rows"),
  never silently dropped.
- Aggregations the spec may request: count by category, sum/mean of a numeric by
  category, count by time bucket (month), histogram of a numeric, single stat.
  Anything else → the renderer refuses the card.

## Color and marks

- Fixed-slot categorical palette, assigned in order, never cycled or generated. The
  validated default (light surface): `#2a78d6` `#eb6834` `#1baf7a` `#eda100` `#e87ba4`
  `#008300` `#4a3aa7` `#e34948`. Color follows the entity, never its rank — filtering
  must not repaint survivors.
- Sequential = one hue light→dark. Status colors (good `#0ca30c` / warning `#fab219` /
  serious `#ec835a` / critical `#d03b3b`) are reserved for state, never for series.
- Thin marks, rounded data-ends, hairline grid, direct labels only where they inform.
- Text wears text colors; a colored mark beside it carries identity.
- Numbers: thousands separators, never more precision than the source data.

## QA checklist (run on every generated briefing/spec)

- [ ] Every figure in the text exists verbatim in the payload sent to the model.
- [ ] Every referenced column exists in the dataset (guard executed, drops surfaced).
- [ ] No banned vocabulary in user-facing text.
- [ ] Confidence labels are honest (cryptic codes are "low", not "medium").
- [ ] Chart cards: aggregation recomputed by the renderer, missing values disclosed,
      normalization disclosed, slice/series caps respected.
- [ ] Prose and rendered output agree (see correction #1).

## Hard-won corrections (why this skill exists)

1. **Numbers in prose drift from numbers in output.** A narrative said "56 rows" while
   the executed analysis printed 60 — the prose was written from an earlier, weaker
   computation. *Rule: never hand-write a figure; re-check every number in prose
   against the final executed output that sits next to it.*
2. **Don't let one loud row invent schema.** A single ragged row with an extra field
   made the parser create a phantom column for the whole table. *Rule: the header is
   authoritative unless the MAJORITY of rows disagree; minority noise is trimmed and
   warned about, not promoted to structure.*
3. **Overlapping safeguards can make each other dead code.** A header-uniqueness
   heuristic silently made the duplicate-header deduplication unreachable. *Rule: when
   two defenses interact, write the test that exercises their intersection.*
4. **Low cardinality alone doesn't make a categorical.** Repeated free-text templates
   (support notes) fooled a ratio-only rule into treating prose as categories. *Rule:
   combine cardinality with value length — labels are short, prose is not.*
5. **The model has nowhere to hallucinate if you never ask it for facts.** The live QA
   of a full briefing found zero invented figures — not because the model was careful,
   but because every number it could ever need was already in its input and the schema
   gave it no field in which to compute. *Rule: design the task so the failure mode is
   structurally impossible, then audit anyway.*
6. **Locale-ambiguous numbers need a second signal.** "12.500,00" is twelve thousand
   five hundred; a lone "12.500" might be twelve and a half. Parsing European formats
   greedily corrupted US decimals by a factor of 1000. *Rule: only read a value as
   European when a comma decimal or a second dot group confirms it; a single ambiguous
   token keeps the default locale.*
7. **Ratio-only thresholds break on small files.** "distinct/rows ≤ 10%" correctly
   finds categories in 1,200 rows and misses 5 legitimate channels in 36 rows (14%).
   *Rule: pair every ratio threshold with an absolute bound, and test detectors on a
   small file, not just the big one.*
