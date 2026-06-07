#!/usr/bin/env node
/**
 * Self-Improving Agent CLI for OpenClaw
 * 
 * Two tools for agent self-improvement:
 *   propose  — save a proposal (diff) for human review
 *   apply    — apply an approved proposal
 */

import * as fs from "node:fs";
import { resolve } from "node:path";

const PROPOSALS_DIR = process.env.SELF_IMPROVING_AGENT_PROPOSALS_DIR || "./runs/improvements";

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function generateId() {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${ts}-${rand}`;
}

/**
 * Save a proposal to disk.
 * Expects JSON on stdin: { file, originalSnippet, proposedSnippet, reason, risk }
 */
function cmdPropose() {
  const raw = fs.readFileSync(0, "utf-8");
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    console.error("Invalid JSON input");
    process.exit(1);
  }

  const { file, originalSnippet, proposedSnippet, reason, risk } = input;
  if (!file || !originalSnippet || !proposedSnippet || !reason || !risk) {
    console.error("Missing required fields: file, originalSnippet, proposedSnippet, reason, risk");
    process.exit(1);
  }
  if (!["low", "medium", "high"].includes(risk)) {
    console.error("risk must be one of: low, medium, high");
    process.exit(1);
  }

  const proposalId = generateId();
  const proposal = {
    proposalId,
    file,
    originalSnippet,
    proposedSnippet,
    reason,
    risk,
    createdAt: new Date().toISOString(),
  };

  ensureDir(PROPOSALS_DIR);
  const path = resolve(PROPOSALS_DIR, `${proposalId}.json`);
  fs.writeFileSync(path, JSON.stringify(proposal, null, 2), "utf-8");

  console.log(JSON.stringify({
    proposalId,
    path,
    risk,
    status: "saved",
    message: `Proposal ${proposalId} saved (risk: ${risk}). Awaiting human approval.`,
  }, null, 2));
}

/**
 * List all saved proposals.
 */
function cmdList() {
  ensureDir(PROPOSALS_DIR);
  const files = fs.existsSync(PROPOSALS_DIR)
    ? fs.readdirSync(PROPOSALS_DIR).filter(f => f.endsWith(".json")).sort().reverse()
    : [];

  if (files.length === 0) {
    console.log("No proposals found.");
    return;
  }

  const proposals = files.map(f => {
    const p = JSON.parse(fs.readFileSync(resolve(PROPOSALS_DIR, f), "utf-8"));
    return {
      id: p.proposalId,
      file: p.file,
      risk: p.risk,
      reason: p.reason.slice(0, 100),
      createdAt: p.createdAt,
    };
  });

  console.log(JSON.stringify(proposals, null, 2));
}

/**
 * Show a specific proposal with diff.
 */
function cmdShow(proposalId) {
  const path = resolve(PROPOSALS_DIR, `${proposalId}.json`);
  if (!fs.existsSync(path)) {
    console.error(`Proposal not found: ${proposalId}`);
    process.exit(1);
  }
  const p = JSON.parse(fs.readFileSync(path, "utf-8"));
  console.log(JSON.stringify(p, null, 2));
  console.log("\n--- DIFF ---");
  console.log(`- ${p.originalSnippet.slice(0, 200)}...`);
  console.log(`+ ${p.proposedSnippet.slice(0, 200)}...`);
}

/**
 * Apply an approved proposal — create branch, commit, push, open PR.
 */
async function cmdApply(proposalId) {
  const path = resolve(PROPOSALS_DIR, `${proposalId}.json`);
  if (!fs.existsSync(path)) {
    console.error(`Proposal not found: ${proposalId}`);
    process.exit(1);
  }

  const proposal = JSON.parse(fs.readFileSync(path, "utf-8"));

  // Find self-improving-agent dist relative to workspace node_modules
  const workspaceRoot = resolve(import.meta.dirname || "", "..", "..");
  const siaDist = resolve(workspaceRoot, "node_modules", "self-improving-agent", "dist");

  let applyProposal, resolveConfig;
  try {
    const applyMod = await import(resolve(siaDist, "apply.js"));
    const envMod = await import(resolve(siaDist, "env.js"));
    applyProposal = applyMod.applyProposal;
    resolveConfig = envMod.resolveConfig;
  } catch (e) {
    console.error("Failed to load self-improving-agent modules:", e.message);
    console.error("SIA dist path:", siaDist);
    process.exit(1);
  }

  try {
    const cfg = resolveConfig({});
    console.log(`Applying proposal to ${cfg.repo.owner}/${cfg.repo.name}...`);

    const result = await applyProposal(proposal, {
      repo: cfg.repo,
      token: cfg.token,
      cacheDir: cfg.cacheDir,
      baseBranch: cfg.baseBranch,
    });

    console.log(JSON.stringify({
      ...result,
      proposalId,
      message: `Draft PR opened: ${result.prUrl}`,
    }, null, 2));
  } catch (e) {
    console.error("Apply failed:", e.message);
    process.exit(1);
  }
}

// -- CLI dispatch --
const cmd = process.argv[2];
const arg = process.argv[3];

switch (cmd) {
  case "propose":
    cmdPropose();
    break;
  case "list":
    cmdList();
    break;
  case "show":
    if (!arg) { console.error("Usage: sia-tools.mjs show <proposalId>"); process.exit(1); }
    cmdShow(arg);
    break;
  case "apply":
    if (!arg) { console.error("Usage: sia-tools.mjs apply <proposalId>"); process.exit(1); }
    await cmdApply(arg);
    break;
  default:
    console.log(`Self-Improving Agent CLI

Commands:
  propose    Save a proposal (reads JSON from stdin)
  list       List all saved proposals
  show <id>  Show a proposal with diff
  apply <id> Apply an approved proposal (creates PR)

Environment:
  SELF_IMPROVING_AGENT_REPO            owner/name (required for apply)
  SELF_IMPROVING_AGENT_GITHUB_TOKEN    PAT with contents:write + pull_requests:write (required)
  SELF_IMPROVING_AGENT_PROPOSALS_DIR   default: ./runs/improvements
  SELF_IMPROVING_AGENT_BASE_BRANCH     default: main
`);
    break;
}
