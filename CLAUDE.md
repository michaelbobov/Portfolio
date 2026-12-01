# Case studies

These rules apply to any task that changes case-study content or presentation: `app/work/**`, `app/components/case/**`, case-study Markdown such as `versum-case-study.md`, and shared components, styles or assets when the change reaches a case study. Homepage-only changes are exempt.

## Writing

- **Ground every claim.** Use the author's own sources: `versum-case-study.md`, earlier page versions in git, the screenshots and recordings in `public/` (look at them). Before describing an interaction, motion or timing, run `node scripts/interaction-facts.mjs <files>` on the components involved and describe only what it lists: trigger, state, durations, easings and springs, reduced-motion behavior. Anything unsupported becomes a question for the author, never invented copy.
- **No AI filler.** `scripts/case-study-check.mjs` flags banned filler words (errors) and passive deflection, intensifiers and long paragraphs (warnings). A PostToolUse hook in `.claude/settings.json` runs it, plus a TypeScript check, after every edit to `app/work/*/page.tsx`, `app/components/case/**` or a root `*case-study*.md`. Fix every error before continuing.
- **Skills.** For a prose pass use `humanizer` and `copy-editing` (skip its marketing sweeps; case studies stay factual). Use `web-typography` for type decisions. For larger drafting, when the user asks for delegation, the `case-study-specialist` subagent (`.claude/agents/case-study-specialist.md`) follows these same rules.

## Before finishing

1. Run `node scripts/case-study-check.mjs --build`. It builds in a temporary copy, so a running `next dev` keeps its `.next` folder.
2. Get an independent review (below).
3. Report the check, build and review results as they came out.

## Review

Reviews follow `CASE_STUDY_REVIEW.md`. The reviewer reads the final files, not only the diff, stays read-only and reports findings. Claude owns the edits.

- **Automatic (default).** The Stop hook `scripts/codex-auto-review.mjs` runs a Codex review whenever a turn ends with case-study files changed since the last review (state in `agent-handoff/.auto-review.json`), up to three reviews per turn. Don't also run one by hand unless the user asks. When findings arrive: fix what's in scope, list author-input items for the user, and state the verdict.
- **By hand.** Write `agent-handoff/request.md` (unique request ID, round, user task, exact files, prior finding IDs, fixes made; no secrets), run `python3 scripts/codex-review.py`, and read `agent-handoff/response.md`, checking the request ID matches. Don't edit reviewed files while it runs. If the command fails, report the error; never reuse an older response as a fresh PASS.
- **Fallback.** Only if Codex is unavailable, use the `case-study-reviewer` subagent (`.claude/agents/case-study-reviewer.md`) and say so. If no reviewer is available, review against the rubric yourself and disclose that no independent agent ran.

**The loop.** On PASS, finish and summarize the verdict and verification limits. On REVISE, fix actionable findings within the task, without unrelated redesigns or invented facts, and review again with the previous finding IDs and the fixes made. Stop after two fix rounds (three reviews), or earlier if only author-input questions remain or a round makes no progress. Report what's unresolved and why; never claim PASS when the reviewer said REVISE. Run the loop once per task, not once per file write.

No MCP servers are needed for this workflow; add one only with the user's approval.
