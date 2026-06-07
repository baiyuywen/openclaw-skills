# Self-Improving Agent Skill

This skill gives you the ability to **self-improve** — propose code changes to your own agent config/prompts/tools, get human approval, and open a GitHub PR.

## How it works

1. You notice an issue with your own behavior (prompts, tools, skills, decision-making)
2. You propose a minimal diff via `write_improvement_proposal`
3. Human reviews and approves
4. You apply the proposal → branch, commit, push, draft PR on GitHub

## Prerequisites

Before using, the human must configure:
- `SELF_IMPROVING_AGENT_REPO` — e.g. `"my-org/my-agent-repo"` (the GitHub repo to PR against)
- `SELF_IMPROVING_AGENT_GITHUB_TOKEN` — fine-grained PAT with `contents:write` + `pull_requests:write`

## When to use

Use these tools when the user is critiquing **you** — your prompts, your tools, your skills, your decision-making. Examples:

- "you keep skipping the setup step"
- "your repro plan is too vague"
- "rewrite your prompt to also handle X"
- "feedback: your tool descriptions are confusing"

Do **NOT** use for normal product work, code questions, or bug reports about anything other than your own configuration.

## Workflow

### Step 1: Read the file
Read the file you intend to change first. Use `read` or `exec cat/grep`. Do not propose blind.

### Step 2: Propose diff
Use the `write_improvement_proposal` tool with:
- `file` — repo-relative path
- `originalSnippet` — exact substring, must appear exactly once, keep it minimal
- `proposedSnippet` — replacement
- `reason` — 1–3 sentences explaining the fix
- `risk` — `"low"` (wording/docs), `"medium"` (behavior), `"high"` (infra/auth/data)

### Step 3: Wait for approval
After proposing, summarize and ask for approval. Do NOT call `apply_proposal` until the user explicitly approves.

### Step 4: Apply
Once approved, call `apply_proposal` with `proposalId` and `userConfirmedInThisMessage: true`.

## Tool Usage

This skill ships with a CLI tool at `skills/self-improving-agent/sia-tools.mjs`:

```bash
# Propose a change (reads JSON from stdin)
echo '{"file":"path/to/file","originalSnippet":"...","proposedSnippet":"...","reason":"...","risk":"low|medium|high"}' | node skills/self-improving-agent/sia-tools.mjs propose

# List proposals
node skills/self-improving-agent/sia-tools.mjs list

# Show proposal details
node skills/self-improving-agent/sia-tools.mjs show <proposalId>

# Apply approved proposal (requires SELF_IMPROVING_AGENT_REPO + GITHUB_TOKEN)
node skills/self-improving-agent/sia-tools.mjs apply <proposalId>
```

## Tool Usage

This skill ships with a CLI tool at `skills/self-improving-agent/sia-tools.mjs`:

```bash
# Propose a change (reads JSON from stdin)
echo '{"file":"path/to/file","originalSnippet":"...","proposedSnippet":"...","reason":"...","risk":"low|medium|high"}' | node skills/self-improving-agent/sia-tools.mjs propose

# List proposals
node skills/self-improving-agent/sia-tools.mjs list

# Show proposal details
node skills/self-improving-agent/sia-tools.mjs show <proposalId>

# Apply approved proposal (requires SELF_IMPROVING_AGENT_REPO + GITHUB_TOKEN)
node skills/self-improving-agent/sia-tools.mjs apply <proposalId>
```

## Hard rules

- One file per proposal. Multi-file fixes → propose sequentially
- Never call `apply_proposal` without explicit approval in the most recent user message
- If the snippet appears more than once, expand `originalSnippet` until unique
- If unsure whether feedback is in-scope, ask before proposing
