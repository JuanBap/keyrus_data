# Skill: grounded-dashboard-builder

A reusable [Claude Skill](https://docs.claude.com/en/docs/agents-and-tools/agent-skills/overview)
that encodes what I had to get right (and correct) while building the Data Onboarding
Assistant: how to use an LLM on top of a data pipeline **without letting it touch a
single number** — structured-output contracts, grounding rules, chart-selection and
color rules, and a QA checklist.

It is not "you are a helpful data analyst". Every rule traces back to a concrete
mistake made during this build; the "Hard-won corrections" section lists them.

## How it was used here (evidence in the commit history)

- v1 was written **before** the dashboard phase and governed it: the dashboard spec
  schema, the renderer-recomputes-everything design, the slice caps and the palette in
  `src/components/dashboard/` follow this file.
- The grounding rules are the same ones enforced in `src/lib/ai/prompts.ts`, and the
  QA checklist is the audit run against the first live briefing (zero invented
  figures — see the commit that recorded it).

## Install (Claude Code)

```bash
# project-scoped
mkdir -p .claude/skills && cp -r skill/grounded-dashboard-builder .claude/skills/

# or user-scoped (all projects)
mkdir -p ~/.claude/skills && cp -r skill/grounded-dashboard-builder ~/.claude/skills/
```

Claude Code picks it up automatically; it triggers when you work on LLM-assisted
dashboards, data narratives or chart specs — or ask it to review one for hallucinations.

## Use outside Claude Code

The SKILL.md body works as a system-prompt block for any API integration that
generates dashboard specs or data narratives (that is exactly how its rules are
wired into this app's prompts).
